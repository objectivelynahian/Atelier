import {
  PDFDocument,
  StandardFonts,
  rgb,
  type PDFFont,
  type PDFImage,
  type PDFPage,
} from "pdf-lib";
import type { PublicOrder } from "@/lib/orderService";
import type { Settings } from "@/types/store";

const PAGE_WIDTH = 595.28;
const PAGE_HEIGHT = 841.89;
const MARGIN = 42;
const CONTENT_WIDTH = PAGE_WIDTH - MARGIN * 2;

const DARK = rgb(7 / 255, 46 / 255, 43 / 255);
const DEEP = rgb(5 / 255, 38 / 255, 35 / 255);
const GOLD = rgb(200 / 255, 162 / 255, 83 / 255);
const GOLD_LIGHT = rgb(234 / 255, 210 / 255, 154 / 255);
const CREAM = rgb(247 / 255, 243 / 255, 235 / 255);
const MUTED = rgb(0.37, 0.37, 0.37);
const LINE = rgb(0.87, 0.85, 0.8);
const WHITE = rgb(1, 1, 1);

export function receiptFileName(
  orderNumber: string,
  storeName?: string | null
): string {
  const safeOrder = orderNumber.replace(/[^A-Za-z0-9-]/g, "");
  const safeStore =
    (storeName || "Atelier")
      .replace(/[^A-Za-z0-9]+/g, "-")
      .replace(/^-+|-+$/g, "") || "Atelier";
  return `${safeStore}-Receipt-${safeOrder || "Order"}.pdf`;
}

export interface ReceiptInput {
  order: PublicOrder;
  settings: Settings;
  /** Optional custom logo URL (must be an /api/images/ S3 proxy key). */
  logoSrc?: string;
}

const MAX_LOGO_BYTES = 2 * 1024 * 1024;
const LOGO_FETCH_TIMEOUT_MS = 5_000;
const MEDIA_PROXY_PREFIX = "/api/images/";
// Only /api/images/<S3 key> URLs are read; arbitrary http(s) URLs are never fetched.

function toPdfText(input: string): string {
  return input
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/৳/g, "BDT")
    .replace(/[–—]/g, "-")
    .replace(/[‘’]/g, "'")
    .replace(/[“”]/g, '"')
    .replace(/[^\x20-\x7E]/g, "")
    .replace(/\s+/g, " ")
    .trim();
}

function money(amount: number): string {
  return `BDT ${Math.round(amount).toLocaleString("en-IN")}`;
}

function formatOrderDate(iso: string): string {
  try {
    return new Intl.DateTimeFormat("en-GB", {
      dateStyle: "medium",
      timeStyle: "short",
      timeZone: "Asia/Dhaka",
    }).format(new Date(iso));
  } catch {
    return iso;
  }
}

function wrapText(
  text: string,
  font: PDFFont,
  size: number,
  maxWidth: number
): string[] {
  const clean = toPdfText(text);
  const words = clean.split(/\s+/).filter(Boolean);
  if (words.length === 0) return [""];

  const lines: string[] = [];
  let line = "";

  for (const word of words) {
    const candidate = line ? `${line} ${word}` : word;
    if (font.widthOfTextAtSize(candidate, size) <= maxWidth) {
      line = candidate;
      continue;
    }

    if (line) lines.push(line);

    if (font.widthOfTextAtSize(word, size) <= maxWidth) {
      line = word;
      continue;
    }

    let chunk = "";
    for (const character of word) {
      if (font.widthOfTextAtSize(chunk + character, size) > maxWidth) {
        lines.push(chunk);
        chunk = character;
      } else {
        chunk += character;
      }
    }
    line = chunk;
  }

  if (line) lines.push(line);
  return lines;
}

async function loadLogoBytes(logoSrc?: string): Promise<Uint8Array | null> {
  // Only read our own S3-backed media proxy keys. Never fetch arbitrary URLs
  // from the receipt renderer.
  if (logoSrc && logoSrc.startsWith(MEDIA_PROXY_PREFIX)) {
    try {
      const key = logoSrc.slice(MEDIA_PROXY_PREFIX.length);
      const { GetObjectCommand } = await import("@aws-sdk/client-s3");
      const { getS3Client, isS3Configured, isValidPublicMediaKey, S3_BUCKET } =
        await import("@/lib/s3");
      if (isValidPublicMediaKey(key) && isS3Configured()) {
        const res = await getS3Client().send(
          new GetObjectCommand({
            Bucket: S3_BUCKET,
            Key: key,
            Range: `bytes=0-${MAX_LOGO_BYTES - 1}`,
          }),
          { abortSignal: AbortSignal.timeout(LOGO_FETCH_TIMEOUT_MS) }
        );

        const totalSize = res.ContentRange
          ? Number(/\/(\d+)$/.exec(res.ContentRange)?.[1])
          : res.ContentLength;
        if (
          totalSize !== undefined &&
          Number.isFinite(totalSize) &&
          totalSize > MAX_LOGO_BYTES
        ) {
          return null;
        }
        if (res.Body) {
          const body = res.Body as {
            transformToByteArray?: () => Promise<Uint8Array>;
          };
          if (!body.transformToByteArray) return null;
          const bytes = await body.transformToByteArray();
          if (bytes.length > 0 && bytes.length <= MAX_LOGO_BYTES) {
            return bytes;
          }
        }
      }
    } catch {
      // Fall through to the bundled local logo below.
    }
  }

  try {
    const { readFile } = await import("node:fs/promises");
    const path = await import("node:path");
    const bytes = await readFile(
      path.join(process.cwd(), "public", "images", "atelier-logo.png")
    );
    return new Uint8Array(bytes);
  } catch {
    return null;
  }
}

function paymentMethodLabel(order: PublicOrder): string {
  if (order.paymentMethod === "bkash") return "bKash (Manual Transfer)";
  if (order.paymentMethod === "cod") return "Cash on Delivery";
  return "Other";
}

function paymentStatusLabel(order: PublicOrder): string {
  if (order.paymentStatus === "paid") return "Paid";
  if (order.paymentStatus === "awaiting_verification") return "Awaiting verification";
  return "Unpaid";
}

function deliveryAreaLabel(order: PublicOrder): string {
  return order.deliveryArea === "inside_dhaka" ? "Inside Dhaka" : "Outside Dhaka";
}

export async function createReceiptPdf({
  order,
  settings,
  logoSrc,
}: ReceiptInput): Promise<Uint8Array> {
  const storeName = settings.storeName?.trim() || "Atelier";
  const doc = await PDFDocument.create();
  doc.setTitle(`${storeName} Receipt ${order.orderNumber}`);
  doc.setAuthor(storeName);
  doc.setSubject(`Receipt for order ${order.orderNumber}`);

  const helv = await doc.embedFont(StandardFonts.Helvetica);
  const helvBold = await doc.embedFont(StandardFonts.HelveticaBold);
  const timesItalic = await doc.embedFont(StandardFonts.TimesRomanItalic);
  const timesBold = await doc.embedFont(StandardFonts.TimesRomanBold);

  const logoBytes = await loadLogoBytes(logoSrc);
  let logo: PDFImage | null = null;
  if (logoBytes) {
    try {
      logo = await doc.embedPng(logoBytes);
    } catch {
      try {
        logo = await doc.embedJpg(logoBytes);
      } catch {
        logo = null;
      }
    }
  }

  const dateText = formatOrderDate(order.createdAt);

  const drawRight = (
    page: PDFPage,
    text: string,
    right: number,
    y: number,
    size: number,
    font: PDFFont,
    color = DARK
  ) => {
    const clean = toPdfText(text);
    page.drawText(clean, {
      x: right - font.widthOfTextAtSize(clean, size),
      y,
      size,
      font,
      color,
    });
  };

  const drawHeader = (page: PDFPage) => {
    page.drawRectangle({
      x: 0,
      y: PAGE_HEIGHT - 110,
      width: PAGE_WIDTH,
      height: 110,
      color: DEEP,
    });
    page.drawRectangle({
      x: 0,
      y: PAGE_HEIGHT - 113,
      width: PAGE_WIDTH,
      height: 3,
      color: GOLD,
    });

    if (logo) {
      const maxWidth = 154;
      const maxHeight = 78;
      const scale = Math.min(
        maxWidth / logo.width,
        maxHeight / logo.height
      );
      const width = logo.width * scale;
      const height = logo.height * scale;
      page.drawImage(logo, {
        x: MARGIN,
        y: PAGE_HEIGHT - 110 + (110 - height) / 2,
        width,
        height,
      });
    } else {
      page.drawText(toPdfText(storeName).toUpperCase() || "ATELIER", {
        x: MARGIN,
        y: PAGE_HEIGHT - 67,
        size: 28,
        font: timesBold,
        color: GOLD_LIGHT,
      });
    }

    drawRight(page, "OFFICIAL RECEIPT", PAGE_WIDTH - MARGIN, PAGE_HEIGHT - 42, 8.5, helvBold, GOLD_LIGHT);
    drawRight(page, order.orderNumber, PAGE_WIDTH - MARGIN, PAGE_HEIGHT - 65, 15, helvBold, WHITE);
    drawRight(page, dateText, PAGE_WIDTH - MARGIN, PAGE_HEIGHT - 82, 8.5, helv, rgb(0.82, 0.82, 0.82));
  };

  const drawSectionLabel = (page: PDFPage, text: string, x: number, y: number) => {
    page.drawText(toPdfText(text).toUpperCase(), {
      x,
      y,
      size: 7.8,
      font: helvBold,
      color: GOLD,
    });
  };

  const drawMeta = (
    page: PDFPage,
    label: string,
    value: string,
    x: number,
    y: number,
    valueX: number
  ) => {
    page.drawText(toPdfText(label), {
      x,
      y,
      size: 8,
      font: helv,
      color: MUTED,
    });
    page.drawText(toPdfText(value), {
      x: valueX,
      y,
      size: 8.8,
      font: helvBold,
      color: DARK,
    });
  };

  let page = doc.addPage([PAGE_WIDTH, PAGE_HEIGHT]);
  drawHeader(page);

  let y = PAGE_HEIGHT - 142;

  drawSectionLabel(page, "Billed To", MARGIN, y);
  let leftY = y - 17;
  page.drawText(toPdfText(order.customerName), {
    x: MARGIN,
    y: leftY,
    size: 11.5,
    font: helvBold,
    color: DARK,
  });
  leftY -= 15;
  page.drawText(toPdfText(order.phone), {
    x: MARGIN,
    y: leftY,
    size: 8.5,
    font: helv,
    color: MUTED,
  });
  if (order.email) {
    leftY -= 11.5;
    page.drawText(toPdfText(order.email), {
      x: MARGIN,
      y: leftY,
      size: 8.5,
      font: helv,
      color: MUTED,
    });
  }
  leftY -= 12;
  for (const line of wrapText(order.address, helv, 8.5, 255)) {
    page.drawText(line, {
      x: MARGIN,
      y: leftY,
      size: 8.5,
      font: helv,
      color: MUTED,
    });
    leftY -= 11.5;
  }
  page.drawText(toPdfText(deliveryAreaLabel(order)), {
    x: MARGIN,
    y: leftY,
    size: 8,
    font: helv,
    color: GOLD,
  });

  const rightX = 338;
  const valueX = 412;
  drawSectionLabel(page, "Order Details", rightX, y);
  let rightY = y - 17;
  drawMeta(page, "Order No.", order.orderNumber, rightX, rightY, valueX);
  rightY -= 13.5;
  drawMeta(page, "Date", dateText, rightX, rightY, valueX);
  rightY -= 13.5;
  drawMeta(page, "Payment", paymentMethodLabel(order), rightX, rightY, valueX);
  rightY -= 13.5;
  drawMeta(page, "Status", paymentStatusLabel(order), rightX, rightY, valueX);
  rightY -= 13.5;
  drawMeta(page, "Delivery", deliveryAreaLabel(order), rightX, rightY, valueX);

  y = Math.min(leftY, rightY) - 16;
  page.drawLine({
    start: { x: MARGIN, y },
    end: { x: PAGE_WIDTH - MARGIN, y },
    thickness: 0.6,
    color: LINE,
  });
  y -= 20;

  const drawTableHeader = (target: PDFPage, topY: number) => {
    target.drawRectangle({
      x: MARGIN,
      y: topY - 24,
      width: CONTENT_WIDTH,
      height: 24,
      color: CREAM,
    });
    target.drawText("DESCRIPTION", {
      x: MARGIN + 8,
      y: topY - 16,
      size: 7.5,
      font: helvBold,
      color: DARK,
    });
    drawRight(target, "QTY", 402, topY - 16, 7.5, helvBold);
    drawRight(target, "UNIT PRICE", 482, topY - 16, 7.5, helvBold);
    drawRight(target, "AMOUNT", PAGE_WIDTH - MARGIN - 8, topY - 16, 7.5, helvBold);
    return topY - 24;
  };

  y = drawTableHeader(page, y);

  for (const item of order.items) {
    const nameLines = wrapText(item.productName, helvBold, 9, 300);
    const metaLines = wrapText(
      `${item.brand} - Size ${item.size}`,
      helv,
      7.8,
      300
    );
    const rowHeight = Math.max(
      33,
      (nameLines.length + metaLines.length) * 11 + 14
    );

    if (y - rowHeight < 190) {
      page = doc.addPage([PAGE_WIDTH, PAGE_HEIGHT]);
      drawHeader(page);
      page.drawText("Order items (continued)", {
        x: MARGIN,
        y: PAGE_HEIGHT - 130,
        size: 8,
        font: helvBold,
        color: MUTED,
      });
      y = drawTableHeader(page, PAGE_HEIGHT - 138);
    }

    let itemY = y - 13;
    for (const line of nameLines) {
      page.drawText(line, {
        x: MARGIN + 8,
        y: itemY,
        size: 9,
        font: helvBold,
        color: DARK,
      });
      itemY -= 11;
    }
    for (const line of metaLines) {
      page.drawText(line, {
        x: MARGIN + 8,
        y: itemY,
        size: 7.8,
        font: helv,
        color: MUTED,
      });
      itemY -= 10.5;
    }

    drawRight(page, String(item.quantity), 402, y - 13, 9, helv);
    drawRight(page, money(item.unitPrice), 482, y - 13, 9, helv);
    drawRight(
      page,
      money(item.unitPrice * item.quantity),
      PAGE_WIDTH - MARGIN - 8,
      y - 13,
      9,
      helvBold
    );

    y -= rowHeight;
    page.drawLine({
      start: { x: MARGIN, y },
      end: { x: PAGE_WIDTH - MARGIN, y },
      thickness: 0.4,
      color: LINE,
    });
  }

  y -= 14;
  if (y < 260) {
    page = doc.addPage([PAGE_WIDTH, PAGE_HEIGHT]);
    drawHeader(page);
    y = PAGE_HEIGHT - 145;
  }

  const totalsLabelX = 402;
  const totalsValueRight = PAGE_WIDTH - MARGIN - 8;
  page.drawText("Subtotal", {
    x: totalsLabelX,
    y,
    size: 9,
    font: helv,
    color: MUTED,
  });
  drawRight(page, money(order.subtotal), totalsValueRight, y, 9, helv);
  y -= 14;

  if (order.discount > 0) {
    page.drawText("Discount", {
      x: totalsLabelX,
      y,
      size: 9,
      font: helv,
      color: MUTED,
    });
    drawRight(page, `- ${money(order.discount)}`, totalsValueRight, y, 9, helv);
    y -= 14;
  }

  page.drawText("Delivery", {
    x: totalsLabelX,
    y,
    size: 9,
    font: helv,
    color: MUTED,
  });
  drawRight(page, money(order.deliveryCharge), totalsValueRight, y, 9, helv);

  // Keep a clear gap between the delivery line and the total block.
  const totalBoxTop = y - 16;
  page.drawRectangle({
    x: totalsLabelX - 14,
    y: totalBoxTop - 30,
    width: totalsValueRight - totalsLabelX + 22,
    height: 30,
    color: DEEP,
  });
  page.drawText("TOTAL", {
    x: totalsLabelX,
    y: totalBoxTop - 19.5,
    size: 9.5,
    font: helvBold,
    color: GOLD_LIGHT,
  });
  drawRight(
    page,
    money(order.total),
    totalsValueRight,
    totalBoxTop - 20,
    12,
    helvBold,
    WHITE
  );

  y = totalBoxTop - 30 - 34;
  page.drawLine({
    start: { x: MARGIN, y },
    end: { x: PAGE_WIDTH - MARGIN, y },
    thickness: 0.7,
    color: GOLD,
  });
  y -= 24;

  page.drawText(`Thank you for choosing ${storeName}.`, {
    x: MARGIN,
    y,
    size: 17,
    font: timesItalic,
    color: DARK,
  });
  y -= 15;
  page.drawText(
    toPdfText(
      "Every item is carefully checked, securely packed, and ready for safe delivery."
    ),
    {
      x: MARGIN,
      y,
      size: 8.4,
      font: helv,
      color: MUTED,
    }
  );
  y -= 13;
  page.drawText(
    toPdfText(
      order.paymentStatus === "awaiting_verification"
        ? "Your bKash transfer is awaiting verification. We will confirm it shortly."
        : order.paymentStatus === "paid"
        ? "Payment received. Your order is being prepared with care."
        : "Payment is due on delivery. Please keep the exact amount ready."
    ),
    {
      x: MARGIN,
      y,
      size: 8.4,
      font: helv,
      color: MUTED,
    }
  );

  const pages = doc.getPages();
  pages.forEach((footerPage, index) => {
    footerPage.drawLine({
      start: { x: MARGIN, y: 68 },
      end: { x: PAGE_WIDTH - MARGIN, y: 68 },
      thickness: 0.5,
      color: LINE,
    });

    const addressLines = wrapText(settings.address, helv, 7.4, 310).slice(0, 2);
    addressLines.forEach((line, lineIndex) => {
      footerPage.drawText(line, {
        x: MARGIN,
        y: 54 - lineIndex * 9,
        size: 7.4,
        font: helv,
        color: MUTED,
      });
    });

    drawRight(
      footerPage,
      `${settings.contactPhone}  |  ${settings.contactEmail}`,
      PAGE_WIDTH - MARGIN,
      54,
      7.4,
      helv,
      MUTED
    );
    drawRight(
      footerPage,
      `${storeName} - Computer-generated receipt - Page ${index + 1} of ${pages.length}`,
      PAGE_WIDTH - MARGIN,
      42,
      7,
      helv,
      rgb(0.55, 0.55, 0.55)
    );
  });

  return doc.save();
}
