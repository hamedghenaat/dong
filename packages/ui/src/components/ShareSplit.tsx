import { useEffect, useMemo, useState } from "react";
import type { ComputedInvoice, LineSplit, Person, SplitResult } from "@snappdong/core-application";
import { fa } from "../farsi/strings.js";
import { formatQty, formatToman } from "../formatters/money.js";

const filename = "dong-split.png";

async function createImage(lines: string[]): Promise<File> {
  const canvas = document.createElement("canvas");
  canvas.width = 900;
  canvas.height = 170 + lines.length * 52;
  const context = canvas.getContext("2d");
  if (!context) throw new Error("Canvas is unavailable");

  const font = 'Vazirmatn, "Segoe UI", Tahoma, sans-serif';
  await document.fonts.load(`700 36px ${font}`, lines.join(" "));
  context.fillStyle = "#f8f8f3";
  context.fillRect(0, 0, canvas.width, canvas.height);
  context.fillStyle = "#126148";
  context.fillRect(0, 0, canvas.width, 10);
  context.direction = "rtl";
  context.textAlign = "right";
  context.fillStyle = "#18372f";
  context.font = `700 36px ${font}`;
  context.fillText(fa.split.calculationTitle, 840, 78);
  context.fillStyle = "#dce5df";
  context.fillRect(60, 110, 780, 2);

  lines.forEach((line, index) => {
    const isTotal = line.startsWith(fa.split.orderTotal);
    context.fillStyle = isTotal ? "#126148" : "#18372f";
    context.font = `${isTotal ? 700 : 500} 30px ${font}`;
    context.fillText(line, 840, 160 + index * 52);
  });

  const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, "image/png"));
  if (!blob) throw new Error("Could not encode PNG");
  return new File([blob], filename, { type: "image/png" });
}

export function ShareSplit({
  computed,
  lineSplits,
  people,
  result,
}: {
  computed: ComputedInvoice;
  lineSplits: LineSplit[];
  people: Person[];
  result: SplitResult;
}) {
  const [feedback, setFeedback] = useState("");
  const [image, setImage] = useState<{ file: File; url: string }>();
  const lines = useMemo(
    () => [
      fa.split.items,
      ...computed.lines.flatMap((line) => {
        const split = lineSplits.find((item) => item.lineId === line.lineId);
        const assigned = split?.shares
          .filter((share) => share.qty > 0 && people.some((person) => person.id === share.personId))
          .map((share) => {
            const person = people.find((candidate) => candidate.id === share.personId);
            return `${person?.name ?? ""} (${formatQty(share.qty)})`;
          })
          .join("، ");
        const title = line.title ?? `${fa.summary.product} #${line.productId}`;
        return [
          `${title}: ${assigned || fa.split.unassigned}`,
          `  ${fa.summary.lineTotal}: ${formatToman(line.payable)}`,
        ];
      }),
      "",
      ...result.people.flatMap((person) => [
        `${person.name}: ${formatToman(person.total)}`,
        `  ${fa.split.items}: ${formatToman(person.itemsPayable)}${
          person.sharedPayable !== 0
            ? ` · ${fa.summary.shared}: ${formatToman(person.sharedPayable)}`
            : ""
        }`,
      ]),
      `${fa.split.orderTotal}: ${formatToman(result.grandTotal)}`,
    ],
    [computed.lines, lineSplits, people, result],
  );
  const text = [fa.split.calculationTitle, ...lines].join("\n");

  useEffect(() => {
    let cancelled = false;
    let url: string | undefined;
    void createImage(lines)
      .then((file) => {
        if (cancelled) return;
        url = URL.createObjectURL(file);
        setImage({ file, url });
      })
      .catch(() => {
        if (!cancelled) setFeedback(fa.split.shareImageFailed);
      });
    return () => {
      cancelled = true;
      if (url) URL.revokeObjectURL(url);
    };
  }, [lines]);

  async function copyText() {
    try {
      await navigator.clipboard.writeText(text);
      setFeedback(fa.split.calculationSaved);
    } catch {
      setFeedback(fa.split.shareCopyFailed);
    }
  }

  return (
    <section className="sd-split-save" aria-labelledby="sd-split-save-title">
      <div className="sd-split-save-heading">
        <strong id="sd-split-save-title">{fa.split.saveCalculation}</strong>
        <span>{fa.split.calculationSaved}</span>
      </div>
      <div className="sd-split-save-actions">
        <button type="button" className="sd-btn secondary small" onClick={() => void copyText()}>
          {fa.split.calculationCopy}
        </button>
        {image && (
          <a className="sd-btn ghost small" download={filename} href={image.url}>
            {fa.split.calculationDownload}
          </a>
        )}
      </div>
      <div role="status">{feedback}</div>
    </section>
  );
}
