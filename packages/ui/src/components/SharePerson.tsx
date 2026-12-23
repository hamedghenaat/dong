import { useEffect, useMemo, useRef, useState } from "react";
import type { ComputedInvoice, LineSplit, SplitResult } from "@snappdong/core-application";
import { fa } from "../farsi/strings.js";
import { formatQty, formatToman } from "../formatters/money.js";
import { detectCardBrand, drawCardSkin, loadExtensionIcon } from "./card-brand.js";
import type { getInvoiceStatus } from "./invoice-status.js";

const filename = "dong-share.png";

async function createImage(lines: string[], cardNumber?: string): Promise<File> {
  const card = cardNumber ? detectCardBrand(cardNumber) : undefined;
  const visibleLines = lines.filter((line) => !line.startsWith(fa.split.cardNumber));
  const canvas = document.createElement("canvas");
  canvas.width = 900;
  canvas.height = 190 + visibleLines.length * 52 + (card ? 250 : 0);
  const context = canvas.getContext("2d");
  if (!context) throw new Error("Canvas is unavailable");

  const font = 'Vazirmatn, "Segoe UI", Tahoma, sans-serif';
  const icon = await loadExtensionIcon();
  await document.fonts.load(`700 34px ${font}`, visibleLines.join(" "));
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
  context.fillStyle = "#18372f";
  context.textAlign = "right";
  context.direction = "rtl";
  context.font = `700 36px ${font}`;
  context.fillText(fa.split.shareTitle, 840, 78);
  context.fillStyle = "#dce5df";
  context.fillRect(60, 110, 780, 2);

  visibleLines.forEach((line, index) => {
    const isTotal = line.startsWith(fa.split.shareTotal);
    context.fillStyle = isTotal ? "#126148" : "#18372f";
    context.font = `${isTotal ? 700 : 500} 28px ${font}`;
    context.fillText(line, 840, 160 + index * 52);
  });

  if (card && cardNumber) {
    drawCardSkin(context, card, cardNumber, 60, 170 + visibleLines.length * 52, 780, 210, font);
  }

  const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, "image/png"));
  if (!blob) throw new Error("Could not encode PNG");
  return new File([blob], filename, { type: "image/png" });
}

export function SharePerson({
  id,
  person,
  computed,
  lineSplits,
  invoiceStatus,
  cardNumber,
}: {
  id: string;
  person: SplitResult["people"][number];
  computed: ComputedInvoice;
  lineSplits: LineSplit[];
  invoiceStatus: ReturnType<typeof getInvoiceStatus>["kind"];
  cardNumber?: string;
}) {
  const field = useRef<HTMLTextAreaElement>(null);
  const [feedback, setFeedback] = useState("");
  const [mode, setMode] = useState<"short" | "long">("short");
  const [image, setImage] = useState<{ lines: string[]; file: File; url: string }>();
  const [failedLines, setFailedLines] = useState<string[]>();
  const { name, itemsPayable, sharedPayable, total } = person;
  const itemLines = useMemo(() => {
    const sharesByLine = new Map(lineSplits.map((split) => [split.lineId, split]));
    return computed.lines.flatMap((line) => {
      const share = sharesByLine
        .get(line.lineId)
        ?.shares.find((candidate) => candidate.personId === person.personId && candidate.qty > 0);
      if (!share) return [];
      const title = line.title ?? `${fa.summary.product} #${line.productId}`;
      return `${title} × ${formatQty(share.qty)} · ${formatToman(Math.round(line.payable * (share.qty / line.count)))}`;
    });
  }, [computed.lines, lineSplits, person.personId]);
  const shortLines = useMemo(() => {
    const receipt = [`${fa.split.shareTotal}: ${formatToman(total)}`];
    if (cardNumber) receipt.push(`${fa.split.cardNumber}: \u200e${cardNumber}\u200e`);
    return receipt;
  }, [total, cardNumber]);
  const longLines = useMemo(() => {
    const receipt = [
      ...itemLines.map((line) => `• ${line}`),
      `${fa.split.items}: ${formatToman(itemsPayable)}`,
    ];
    if (sharedPayable !== 0) receipt.push(`${fa.summary.shared}: ${formatToman(sharedPayable)}`);
    receipt.push(`${fa.split.shareTotal}: ${formatToman(total)}`);
    if (invoiceStatus === "estimated") receipt.push(fa.split.estimateNote);
    if (invoiceStatus === "mismatch") receipt.push(fa.summary.reconciledOff);
    if (cardNumber) receipt.push(`${fa.split.cardNumber}: \u200e${cardNumber}\u200e`);
    return receipt;
  }, [itemLines, itemsPayable, sharedPayable, total, invoiceStatus, cardNumber]);
  const textLines = mode === "short" ? shortLines : longLines;
  const text = [fa.split.shareTitle, ...textLines].join("\n");
  const currentImage = image?.lines === longLines ? image : undefined;

  useEffect(() => {
    let cancelled = false;
    let url: string | undefined;
    void createImage(longLines, cardNumber)
      .then((file) => {
        if (cancelled) return;
        url = URL.createObjectURL(file);
        setImage({ lines: longLines, file, url });
      })
      .catch(() => {
        if (!cancelled) setFailedLines(longLines);
      });
    return () => {
      cancelled = true;
      if (url) URL.revokeObjectURL(url);
    };
  }, [longLines, cardNumber]);

  async function copyText() {
    try {
      await navigator.clipboard.writeText(text);
      setFeedback(fa.split.shareCopied);
    } catch {
      field.current?.focus();
      field.current?.select();
      const copied = document.execCommand("copy");
      setFeedback(copied ? fa.split.shareCopied : fa.split.shareCopyFailed);
    }
  }

  async function share(data: ShareData) {
    setFeedback("");
    try {
      await navigator.share(data);
    } catch (error) {
      if (!(error instanceof DOMException && error.name === "AbortError")) {
        setFeedback(fa.split.shareFailed);
      }
    }
  }

  const textShare = { text };
  const imageShare = currentImage ? { files: [currentImage.file] } : undefined;

  return (
    <div className="sd-split-share" id={id}>
      <div className="sd-share-mode-switch" role="group" aria-label={fa.split.shareTitle}>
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
      <textarea
        className="sd-input"
        aria-label={fa.split.sharePerson(name)}
        readOnly
        rows={Math.min(11, textLines.length + 1)}
        value={text}
        ref={field}
      />
      <div className="sd-split-share-actions">
        <button type="button" className="sd-btn secondary small" onClick={() => void copyText()}>
          {fa.split.shareCopy}
        </button>
        {currentImage && (
          <a className="sd-btn secondary small" download={filename} href={currentImage.url}>
            {fa.split.shareDownload}
          </a>
        )}
        {navigator.canShare?.(textShare) && (
          <button
            type="button"
            className="sd-btn ghost small"
            onClick={() => void share(textShare)}
          >
            {fa.split.shareText}
          </button>
        )}
        {imageShare && navigator.canShare?.(imageShare) && (
          <button
            type="button"
            className="sd-btn ghost small"
            onClick={() => void share(imageShare)}
          >
            {fa.split.shareImage}
          </button>
        )}
      </div>
      <div role="status">
        {feedback || (failedLines === longLines && fa.split.shareImageFailed)}
      </div>
    </div>
  );
}
