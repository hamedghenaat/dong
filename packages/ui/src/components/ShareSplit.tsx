import { useEffect, useMemo, useState } from "react";
import type { ComputedInvoice, LineSplit, Person, SplitResult } from "@snappdong/core-application";
import { fa } from "../farsi/strings.js";
import { formatQty, formatToman } from "../formatters/money.js";
import { detectCardBrand, drawCardSkin, loadExtensionIcon } from "./card-brand.js";

const filename = "dong-split.png";

async function createImage(lines: string[], cardNumber?: string): Promise<File> {
  const card = cardNumber ? detectCardBrand(cardNumber) : undefined;
  const visibleLines = lines.filter((line) => !line.startsWith(fa.split.cardNumber));
  const canvas = document.createElement("canvas");
  canvas.width = 900;
  canvas.height = 170 + visibleLines.length * 52 + (card ? 250 : 0);
  const context = canvas.getContext("2d");
  if (!context) throw new Error("Canvas is unavailable");

  const font = 'Vazirmatn, "Segoe UI", Tahoma, sans-serif';
  const icon = await loadExtensionIcon();
  await document.fonts.load(`700 36px ${font}`, visibleLines.join(" "));
  context.fillStyle = "#f8f8f3";
  context.fillRect(0, 0, canvas.width, canvas.height);
  context.fillStyle = "#b52b48";
  context.fillRect(0, 0, canvas.width, 10);
  if (icon) {
    context.drawImage(icon, 60, 34, 48, 48);
  } else {
    context.fillStyle = "#b52b48";
    context.beginPath();
    context.arc(84, 58, 22, 0, Math.PI * 2);
    context.fill();
  }
  context.direction = "rtl";
  context.textAlign = "right";
  context.fillStyle = "#18372f";
  context.font = `700 36px ${font}`;
  context.fillText(fa.split.calculationTitle, 840, 78);
  context.fillStyle = "#dce5df";
  context.fillRect(60, 110, 780, 2);

  visibleLines.forEach((line, index) => {
    const isTotal = line.startsWith(fa.split.orderTotal);
    context.fillStyle = isTotal ? "#126148" : "#18372f";
    context.font = `${isTotal ? 700 : 500} 30px ${font}`;
    context.fillText(line, 840, 160 + index * 52);
  });

  if (card && cardNumber) {
    drawCardSkin(context, card, cardNumber, 60, 170 + visibleLines.length * 52, 780, 210, font);
  }

  const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, "image/png"));
  if (!blob) throw new Error("Could not encode PNG");
  return new File([blob], filename, { type: "image/png" });
}

export function ShareSplit({
  computed,
  lineSplits,
  people,
  result,
  cardNumber,
}: {
  computed: ComputedInvoice;
  lineSplits: LineSplit[];
  people: Person[];
  result: SplitResult;
  cardNumber?: string;
}) {
  const [feedback, setFeedback] = useState("");
  const [mode, setMode] = useState<"short" | "long">("short");
  const [image, setImage] = useState<{ file: File; url: string }>();
  const longLines = useMemo(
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
      ...(cardNumber ? [`${fa.split.cardNumber}: \u200e${cardNumber}\u200e`] : []),
    ],
    [computed.lines, lineSplits, people, result, cardNumber],
  );
  const shortLines = useMemo(
    () => [
      ...result.people.map((person) => `${person.name}: ${formatToman(person.total)}`),
      `${fa.split.orderTotal}: ${formatToman(result.grandTotal)}`,
      ...(cardNumber ? [`${fa.split.cardNumber}: \u200e${cardNumber}\u200e`] : []),
    ],
    [result.people, result.grandTotal, cardNumber],
  );
  const lines = mode === "short" ? shortLines : longLines;
  const text = [fa.split.calculationTitle, ...lines].join("\n");

  useEffect(() => {
    let cancelled = false;
    let url: string | undefined;
    void createImage(longLines, cardNumber)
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
  }, [longLines, cardNumber]);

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
      <div className="sd-share-mode-switch" role="group" aria-label={fa.split.calculationTitle}>
        <button type="button" aria-pressed={mode === "short"} onClick={() => setMode("short")}>
          {fa.split.shortText}
        </button>
        <button type="button" aria-pressed={mode === "long"} onClick={() => setMode("long")}>
          {fa.split.longText}
        </button>
      </div>
      <p className="sd-share-mode-hint">
        {mode === "long" ? fa.split.longTextHint : fa.split.shareHint}
      </p>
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
