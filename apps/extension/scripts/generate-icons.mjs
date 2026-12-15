import { spawnSync } from "node:child_process";
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const sizes = [16, 32, 48, 128];
const outDir = fileURLToPath(new URL("../src/assets", import.meta.url));
const artwork = readFileSync(
  new URL("../../../packages/ui/src/assets/watermelon.svg", import.meta.url),
  "utf8",
);
const browsers = process.env.ICON_BROWSER
  ? [process.env.ICON_BROWSER]
  : ["google-chrome", "brave-browser", "chromium", "chromium-browser"];
const tempDir = mkdtempSync(join(tmpdir(), "dangi-dong-icons-"));
const page = join(tempDir, "render.html");

try {
  writeFileSync(
    page,
    `<!doctype html>
<meta charset="utf-8">
${artwork}
<script>
  const svg = document.querySelector("svg");
  const { x, y, width, height } = svg.getBBox();
  const side = Math.max(width, height);
  svg.setAttribute("viewBox", [x + (width - side) / 2, y + (height - side) / 2, side, side].join(" "));
  const image = new Image();
  image.onload = () => {
    for (const size of ${JSON.stringify(sizes)}) {
      const canvas = document.createElement("canvas");
      canvas.width = canvas.height = size;
      canvas.getContext("2d").drawImage(image, 0, 0, size, size);
      const output = document.createElement("pre");
      output.id = "icon-" + size;
      output.textContent = canvas.toDataURL("image/png").split(",")[1];
      document.body.append(output);
    }
  };
  image.src = "data:image/svg+xml," + encodeURIComponent(new XMLSerializer().serializeToString(svg));
</script>`,
  );

  let rendered;
  for (const browser of browsers) {
    rendered = spawnSync(
      browser,
      [
        "--headless",
        "--disable-gpu",
        "--disable-background-networking",
        `--user-data-dir=${join(tempDir, "profile")}`,
        "--virtual-time-budget=2000",
        "--dump-dom",
        pathToFileURL(page).href,
      ],
      { encoding: "utf8", timeout: 30_000 },
    );
    if (rendered.error?.code !== "ENOENT") break;
  }

  if (rendered?.error?.code === "ENOENT") {
    throw new Error("Install Brave, Chrome or Chromium, or set ICON_BROWSER to its executable.");
  }
  if (rendered?.status !== 0) {
    throw new Error(
      rendered?.error?.message || rendered?.stderr || "The browser failed to render.",
    );
  }

  const icons = sizes.map((size) => {
    const data = rendered.stdout.match(
      new RegExp(`<pre id="icon-${size}">([A-Za-z0-9+/=]+)</pre>`),
    );
    if (!data) throw new Error(`The browser did not render the ${size}px icon.`);
    return [size, Buffer.from(data[1], "base64")];
  });

  mkdirSync(outDir, { recursive: true });
  for (const [size, png] of icons) {
    writeFileSync(join(outDir, `icon-${size}.png`), png);
  }
  console.log("Generated watermelon icons in", outDir);
} finally {
  rmSync(tempDir, { recursive: true, force: true });
}
