import { useEffect, useMemo, useRef, useState } from "react";
import type { SplitResult } from "@snappdong/core-application";
import { fa } from "../farsi/strings.js";
import { formatToman } from "../formatters/money.js";
import type { getInvoiceStatus } from "./invoice-status.js";

const filename = "dong-share.png";

async function createImage(lines: string[]): Promise<File> {
  const canvas = document.createElement("canvas");
  canvas.width = 800;
  canvas.height = 150 + lines.length * 56;
  const context = canvas.getContext("2d");
  if (!context) throw new Error("Canvas is unavailable");

  const font = 'Vazirmatn, "Segoe UI", Tahoma, sans-serif';
  await document.fonts.load(`700 34px ${font}`, lines.join(" "));
  context.fillStyle = "#f8f8f3";
  context.fillRect(0, 0, canvas.width, canvas.height);
  context.fillStyle = "#126148";
  context.fillRect(0, 0, canvas.width, 8);
  context.fillStyle = "#18372f";
  context.textAlign = "right";
  context.direction = "rtl";
  context.font = `700 34px ${font}`;
  context.fillText(fa.split.shareTitle, 748, 75);
  context.fillStyle = "#dce5df";
  context.fillRect(52, 102, 696, 2);

  lines.forEach((line, index) => {
    const isTotal = line.startsWith(fa.split.shareTotal);
    context.fillStyle = isTotal ? "#126148" : "#18372f";
    context.font = `${isTotal ? 700 : 500} 30px ${font}`;
    context.fillText(line, 748, 153 + index * 56, 696);
  });

  const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, "image/png"));
  if (!blob) throw new Error("Could not encode PNG");
  return new File([blob], filename, { type: "image/png" });
}

export function SharePerson({
  id,
  person,
  invoiceStatus,
}: {
  id: string;
  person: SplitResult["people"][number];
  invoiceStatus: ReturnType<typeof getInvoiceStatus>["kind"];
}) {
  const field = useRef<HTMLTextAreaElement>(null);
  const [feedback, setFeedback] = useState("");
  const [image, setImage] = useState<{ lines: string[]; file: File; url: string }>();
  const [failedLines, setFailedLines] = useState<string[]>();
  const { name, itemsPayable, sharedPayable, total } = person;
  const lines = useMemo(() => {
    const receipt = [
      `${fa.split.shareName}: ${name.replace(/\s+/g, " ").trim()}`,
      `${fa.split.items}: ${formatToman(itemsPayable)}`,
    ];
    if (sharedPayable !== 0) receipt.push(`${fa.summary.shared}: ${formatToman(sharedPayable)}`);
    receipt.push(`${fa.split.shareTotal}: ${formatToman(total)}`);
    if (invoiceStatus === "estimated") receipt.push(fa.split.estimateNote);
    if (invoiceStatus === "mismatch") receipt.push(fa.summary.reconciledOff);
    return receipt;
  }, [name, itemsPayable, sharedPayable, total, invoiceStatus]);
  const text = [fa.split.shareTitle, ...lines].join("\n");
  const currentImage = image?.lines === lines ? image : undefined;

  useEffect(() => {
    let cancelled = false;
    let url: string | undefined;
    void createImage(lines)
      .then((file) => {
        if (cancelled) return;
        url = URL.createObjectURL(file);
        setImage({ lines, file, url });
      })
      .catch(() => {
        if (!cancelled) setFailedLines(lines);
      });
    return () => {
      cancelled = true;
      if (url) URL.revokeObjectURL(url);
    };
  }, [lines]);

  async function copyText() {
    try {
      await navigator.clipboard.writeText(text);
      setFeedback(fa.split.shareCopied);
    } catch {
      field.current?.focus();
      field.current?.select();
      // Some extension popups block the asynchronous clipboard API even when
      // a user has explicitly clicked Copy.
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
      <textarea
        className="sd-input"
        aria-label={fa.split.sharePerson(name)}
        readOnly
        rows={lines.length + 1}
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
      <p>{fa.split.shareHint}</p>
      <div role="status">{feedback || (failedLines === lines && fa.split.shareImageFailed)}</div>
    </div>
  );
}
