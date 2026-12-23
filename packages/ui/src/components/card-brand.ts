export interface CardBrand {
  name: string;
  ink: string;
  surface: string;
  accent: string;
}

const DEFAULT_BRAND: CardBrand = {
  name: "کارت بانکی",
  ink: "#18372f",
  surface: "#f2f6f3",
  accent: "#126148",
};

// Iranian bank BINs are public six-digit prefixes. Detection stays local and
// is intentionally limited to a small, high-confidence set.
const BRANDS: Record<string, CardBrand> = {
  "603799": { name: "بانک ملی ایران", ink: "#173d75", surface: "#eaf1fb", accent: "#173d75" },
  "589210": { name: "بانک سپه", ink: "#4e3b2b", surface: "#f4eee8", accent: "#9b6b32" },
  "603770": { name: "بانک کشاورزی", ink: "#1c633e", surface: "#eaf5ee", accent: "#1c633e" },
  "628023": { name: "بانک مسکن", ink: "#8b3d2e", surface: "#fbefec", accent: "#b85c44" },
  "627760": { name: "پست بانک ایران", ink: "#1a5b84", surface: "#eaf4fb", accent: "#1a5b84" },
  "502229": { name: "بانک پاسارگاد", ink: "#273a78", surface: "#eceffc", accent: "#273a78" },
  "610433": { name: "بانک ملت", ink: "#8f202d", surface: "#fbecee", accent: "#c53c4b" },
  "603769": { name: "بانک صادرات ایران", ink: "#1d5e9d", surface: "#eaf2fc", accent: "#1d5e9d" },
  "627353": { name: "بانک تجارت", ink: "#14645a", surface: "#e9f5f2", accent: "#14645a" },
  "589463": { name: "بانک رفاه کارگران", ink: "#2d4d7b", surface: "#edf1f8", accent: "#2d4d7b" },
  "502908": { name: "بانک توسعه تعاون", ink: "#1b6a58", surface: "#eaf6f1", accent: "#1b6a58" },
  "622106": { name: "بانک پارسیان", ink: "#7b5420", surface: "#faf3e6", accent: "#b5812d" },
  "639194": { name: "بانک پارسیان", ink: "#7b5420", surface: "#faf3e6", accent: "#b5812d" },
  "639347": { name: "بانک پاسارگاد", ink: "#273a78", surface: "#eceffc", accent: "#273a78" },
  "627412": { name: "بانک اقتصاد نوین", ink: "#2b5b8a", surface: "#edf4fb", accent: "#2b5b8a" },
  "621986": { name: "بانک سامان", ink: "#14736d", surface: "#e8f6f4", accent: "#14736d" },
  "62198618": { name: "بلوبانک سامان", ink: "#18372f", surface: "#e6f4f0", accent: "#10a982" },
  "62198619": { name: "بلوبانک سامان", ink: "#18372f", surface: "#e6f4f0", accent: "#10a982" },
  "639346": { name: "بانک سینا", ink: "#8d3c31", surface: "#fbefed", accent: "#b75d4e" },
  "639607": { name: "بانک سرمایه", ink: "#4f3d87", surface: "#f0eef9", accent: "#4f3d87" },
  "502806": { name: "بانک شهر", ink: "#1d6b8c", surface: "#eaf5fa", accent: "#1d6b8c" },
  "504706": { name: "بانک شهر", ink: "#1d6b8c", surface: "#eaf5fa", accent: "#1d6b8c" },
  "505416": { name: "بانک گردشگری", ink: "#8a4d2b", surface: "#fbf0e9", accent: "#b66a3e" },
  "505785": { name: "بانک ایران‌زمین", ink: "#286a76", surface: "#eaf5f6", accent: "#286a76" },
  "603370": {
    name: "بانک قرض‌الحسنه مهر ایران",
    ink: "#2e6e52",
    surface: "#edf7f0",
    accent: "#2e6e52",
  },
};

export function normalizeCardDigits(value: string): string {
  return value.replace(/[^0-9۰-۹]/g, "");
}

export function formatCardNumber(value: string): string {
  const digits = normalizeCardDigits(value).slice(0, 16);
  return digits.match(/.{1,4}/g)?.join(" ") ?? "";
}

export async function loadExtensionIcon(): Promise<HTMLImageElement | undefined> {
  const runtime = (
    globalThis as typeof globalThis & {
      chrome?: { runtime?: { getURL?: (path: string) => string } };
    }
  ).chrome?.runtime;
  if (!runtime?.getURL || typeof document === "undefined") return undefined;
  const image = document.createElement("img");
  image.src = runtime.getURL("src/assets/icon-128.png");
  await new Promise<void>((resolve) => {
    image.onload = () => resolve();
    image.onerror = () => resolve();
  });
  return image.complete && image.naturalWidth > 0 ? image : undefined;
}

export function detectCardBrand(value: string): CardBrand {
  const digits = toAsciiDigits(value);
  return BRANDS[digits.slice(0, 8)] ?? BRANDS[digits.slice(0, 6)] ?? DEFAULT_BRAND;
}

export function hasKnownCardBrand(value: string): boolean {
  const digits = toAsciiDigits(value);
  return Boolean(BRANDS[digits.slice(0, 8)] ?? BRANDS[digits.slice(0, 6)]);
}

export function drawCardSkin(
  context: CanvasRenderingContext2D,
  brand: CardBrand,
  cardNumber: string,
  x: number,
  y: number,
  width: number,
  height: number,
  font: string,
): void {
  const radius = 18;
  const mark = bankMark(brand.name);
  context.save();
  context.beginPath();
  context.roundRect(x, y, width, height, radius);
  context.clip();

  const gradient = context.createLinearGradient(x, y, x + width, y + height);
  gradient.addColorStop(0, brand.accent);
  gradient.addColorStop(0.52, brand.surface);
  gradient.addColorStop(1, "#ffffff");
  context.fillStyle = gradient;
  context.fillRect(x, y, width, height);

  context.globalAlpha = 0.18;
  context.strokeStyle = brand.accent;
  context.lineWidth = 3;
  context.beginPath();
  context.arc(x + width - 18, y + height + 12, 150, Math.PI * 1.08, Math.PI * 1.68);
  context.stroke();
  context.beginPath();
  context.arc(x + 24, y + 15, 110, Math.PI * 0.05, Math.PI * 0.62);
  context.stroke();
  context.globalAlpha = 1;

  context.fillStyle = "rgba(255,255,255,.82)";
  context.fillRect(x + 26, y + 26, 54, 40);
  context.strokeStyle = brand.accent;
  context.lineWidth = 2;
  context.strokeRect(x + 26, y + 26, 54, 40);
  context.fillStyle = brand.ink;
  context.textAlign = "left";
  context.direction = "ltr";
  context.font = `700 16px ${font}`;
  context.fillText(mark, x + 34, y + 51);

  context.fillStyle = brand.ink;
  context.textAlign = "right";
  context.direction = "rtl";
  context.font = `700 20px ${font}`;
  context.fillText(brand.name, x + width - 24, y + 45);
  context.font = `500 12px ${font}`;
  context.fillText("کارت بانکی", x + width - 24, y + 65);

  const chipX = x + 30;
  const chipY = y + height - 75;
  context.fillStyle = "#d8b86a";
  context.beginPath();
  context.roundRect(chipX, chipY, 62, 42, 7);
  context.fill();
  context.strokeStyle = "rgba(80,55,20,.45)";
  context.lineWidth = 1;
  context.stroke();
  context.beginPath();
  context.moveTo(chipX + 31, chipY);
  context.lineTo(chipX + 31, chipY + 42);
  context.moveTo(chipX, chipY + 21);
  context.lineTo(chipX + 62, chipY + 21);
  context.stroke();

  context.fillStyle = brand.ink;
  context.textAlign = "left";
  context.direction = "ltr";
  context.font = `600 25px ${font}`;
  context.fillText(cardNumber, x + 112, y + height - 43);
  context.font = `500 10px ${font}`;
  context.fillText("DONG SETTLEMENT", x + 112, y + height - 20);
  context.restore();
}

function bankMark(name: string): string {
  if (name.includes("بلوبانک")) return "blu";
  if (name.includes("سامان")) return "SAMAN";
  if (name.includes("پارسیان")) return "P";
  if (name.includes("ملت")) return "MELLAT";
  if (name.includes("پاسارگاد")) return "P";
  if (name.includes("ملی")) return "MELLI";
  return "BANK";
}

function toAsciiDigits(value: string): string {
  return normalizeCardDigits(value).replace(/[۰-۹]/g, (digit) =>
    String("۰۱۲۳۴۵۶۷۸۹".indexOf(digit)),
  );
}
