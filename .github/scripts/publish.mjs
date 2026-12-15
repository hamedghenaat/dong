import { readFileSync } from "node:fs";
import { setTimeout as sleep } from "node:timers/promises";
import { pathToFileURL } from "node:url";

const api = "https://chromewebstore.googleapis.com";

async function request(url, options, operation) {
  const response = await fetch(url, {
    ...options,
    redirect: "error",
    signal: AbortSignal.timeout(60000),
  });
  // Never log tokens, request bodies, or unfiltered Google responses.
  if (!response.ok)
    throw new Error(
      `${operation} failed (HTTP ${response.status}). Check the Chrome Web Store dashboard and production credentials.`,
    );
  return response.json();
}

export async function publish(env, zip, version, wait = sleep) {
  const required = [
    "CHROME_PUBLISHER_ID",
    "CHROME_EXTENSION_ID",
    "CHROME_CLIENT_ID",
    "CHROME_CLIENT_SECRET",
    "CHROME_REFRESH_TOKEN",
  ];
  const missing = required.filter((key) => !env[key]?.trim());
  if (missing.length) throw new Error("Missing GitHub production settings: " + missing.join(", "));
  const id = env.CHROME_EXTENSION_ID;
  if (!/^[a-p]{32}$/.test(id)) throw new Error("Invalid Chrome extension ID");
  const resource = `publishers/${encodeURIComponent(env.CHROME_PUBLISHER_ID)}/items/${id}`;
  const token = await request(
    "https://oauth2.googleapis.com/token",
    {
      method: "POST",
      body: new URLSearchParams({
        client_id: env.CHROME_CLIENT_ID,
        client_secret: env.CHROME_CLIENT_SECRET,
        refresh_token: env.CHROME_REFRESH_TOKEN,
        grant_type: "refresh_token",
      }),
    },
    "Google OAuth",
  );
  if (!token.access_token) throw new Error("No OAuth access token returned");
  const headers = { Authorization: `Bearer ${token.access_token}` };
  const upload = await request(
    `${api}/upload/v2/${resource}:upload`,
    {
      method: "POST",
      headers: { ...headers, "Content-Type": "application/zip" },
      body: zip,
    },
    "Package upload",
  );
  if (upload.itemId !== id || (upload.crxVersion && upload.crxVersion !== version))
    throw new Error("Upload did not match the requested extension and version");
  let state = upload.uploadState;
  for (let i = 0; state === "IN_PROGRESS" && i < 48; i++) {
    await wait(5000);
    const status = await request(`${api}/v2/${resource}:fetchStatus`, { headers }, "Upload status");
    state = status.lastAsyncUploadState;
  }
  if (state !== "SUCCEEDED")
    throw new Error(`Upload did not succeed (${state}). No publish request sent.`);
  const result = await request(
    `${api}/v2/${resource}:publish`,
    {
      method: "POST",
      headers: { ...headers, "Content-Type": "application/json" },
      body: JSON.stringify({ publishType: "DEFAULT_PUBLISH", skipReview: false }),
    },
    "Submission",
  );
  if (
    result.itemId !== id ||
    !["PENDING_REVIEW", "PUBLISHED", "PUBLISHED_TO_TESTERS"].includes(result.state)
  )
    throw new Error(`Unexpected submission state: ${result.state}. Check the dashboard.`);
  return result.state;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const { version } = JSON.parse(readFileSync("apps/extension/package.json", "utf8"));
  const state = await publish(process.env, readFileSync("dong.zip"), version);
  console.log(`Dong ${version} — Chrome Web Store status: ${state}`);
}
