import fs from "node:fs/promises";
import path from "node:path";
import sharp from "sharp";

const SOURCE_DIR = path.resolve("assets/frames");
const TEAL_OUT_DIR = path.resolve("public/frames/teal");
const OBSIDIAN_OUT_DIR = path.resolve("public/frames/obsidian");

const TARGET_WIDTH = 1600;
const TARGET_HEIGHT = 900;
const WEBP_QUALITY = 82;

function clamp(v, min = 0, max = 1) {
  return v < min ? min : v > max ? max : v;
}

function smoothstep(edge0, edge1, x) {
  const t = clamp((x - edge0) / (edge1 - edge0), 0, 1);
  return t * t * (3 - 2 * t);
}

/**
 * Luminance- and warmth-aware Deep Teal studio grading.
 * Shifts dark neutral studio shadows into Atelier Deep Teal Green (#04211E -> #0E4D45)
 * while preserving warm amber liquid, brushed gold hardware, skin tones, and crisp white mist.
 */
function gradeDeepTeal(rawBuffer, width, height) {
  const out = Buffer.allocUnsafe(rawBuffer.length);

  // Base edge color: #04211E (4, 33, 30) -> matches CSS --atelier-teal-deep
  const edgeR = 4 / 255;
  const edgeG = 33 / 255;
  const edgeB = 30 / 255;

  // Velvet emerald-teal radial studio glow behind hero subject: #0D4740 (13, 71, 64)
  const spotR = 13 / 255;
  const spotG = 71 / 255;
  const spotB = 64 / 255;

  for (let y = 0; y < height; y++) {
    const ny = y / height;
    const rowOffset = y * width * 3;

    for (let x = 0; x < width; x++) {
      const idx = rowOffset + x * 3;
      const nx = x / width;

      const r = rawBuffer[idx] / 255;
      const g = rawBuffer[idx + 1] / 255;
      const b = rawBuffer[idx + 2] / 255;

      const lum = 0.2126 * r + 0.7152 * g + 0.0722 * b;
      const warmth = Math.max(0, r - b);
      const redExcess = Math.max(0, r - Math.min(g, b));

      // Smoothly protect mid/bright warm amber liquid, gold hardware, and skin tones
      const neutralFactor =
        smoothstep(0.065, 0.008, warmth) * smoothstep(0.085, 0.012, redExcess);

      // Softly feather very dark warm lens-flare fringes (like around the gold cap top) into studio teal
      const darkFlareBlend = smoothstep(0.16, 0.03, lum) * smoothstep(0.24, 0.04, warmth);

      // Stronger shadow pull in dark background areas; gentle screen lift in mist
      const shadowPull = smoothstep(0.24, 0.03, lum) * neutralFactor;

      // Subtle radial emerald studio glow behind the subject, fading cleanly to edge color
      const dx = (nx - 0.48) * 1.15;
      const dy = (ny - 0.44) * 1.35;
      const distSq = dx * dx + dy * dy;
      const spotlight = Math.exp(-distSq * 4.4);

      // Keep outer borders strictly matching #04211E so canvas blends invisibly into viewport
      const edgeFade =
        smoothstep(0.0, 0.14, nx) *
        smoothstep(1.0, 0.86, nx) *
        smoothstep(0.0, 0.14, ny) *
        smoothstep(1.0, 0.84, ny);

      const spotAmt = spotlight * edgeFade;
      const bgR = edgeR + (spotR - edgeR) * spotAmt;
      const bgG = edgeG + (spotG - edgeG) * spotAmt;
      const bgB = edgeB + (spotB - edgeB) * spotAmt;

      // Suppress neutral grey-red in dark backdrop so deep teal stays rich and velvety
      const cleanR = r * (1 - 0.52 * shadowPull);
      const cleanG = g * (1 - 0.15 * shadowPull);
      const cleanB = b * (1 - 0.18 * shadowPull);

      // Physical screen-style studio lift preserves luminous white mist & dissolves cap flare halos
      const liftMask =
        Math.max(neutralFactor, darkFlareBlend) * smoothstep(0.92, 0.14, lum);
      const rOut = cleanR + bgR * (1 - cleanR) * liftMask;
      const gOut = cleanG + bgG * (1 - cleanG) * liftMask;
      const bOut = cleanB + bgB * (1 - cleanB) * liftMask;

      out[idx] = Math.round(clamp(rOut) * 255);
      out[idx + 1] = Math.round(clamp(gOut) * 255);
      out[idx + 2] = Math.round(clamp(bOut) * 255);
    }
  }

  return out;
}

async function main() {
  await fs.mkdir(TEAL_OUT_DIR, { recursive: true });
  await fs.mkdir(OBSIDIAN_OUT_DIR, { recursive: true });

  const entries = (await fs.readdir(SOURCE_DIR))
    .filter((f) => f.toLowerCase().endsWith(".jpg"))
    .sort();

  if (entries.length === 0) {
    throw new Error(`No JPG frames found in ${SOURCE_DIR}`);
  }

  let totalTealBytes = 0;
  let totalObsidianBytes = 0;

  for (let i = 0; i < entries.length; i++) {
    const srcPath = path.join(SOURCE_DIR, entries[i]);
    const frameName = `frame-${String(i + 1).padStart(3, "0")}.webp`;

    const resized = sharp(srcPath).resize(TARGET_WIDTH, TARGET_HEIGHT, {
      fit: "cover",
      kernel: sharp.kernel.lanczos3,
    });

    // 1. Original Obsidian WebP
    const obsidianPath = path.join(OBSIDIAN_OUT_DIR, frameName);
    const obsidianInfo = await resized
      .clone()
      .webp({ quality: WEBP_QUALITY, effort: 5 })
      .toFile(obsidianPath);
    totalObsidianBytes += obsidianInfo.size;

    // 2. Atelier Deep Teal graded WebP
    const { data, info } = await resized
      .clone()
      .removeAlpha()
      .raw()
      .toBuffer({ resolveWithObject: true });

    const graded = gradeDeepTeal(data, info.width, info.height);
    const tealPath = path.join(TEAL_OUT_DIR, frameName);
    const tealInfo = await sharp(graded, {
      raw: { width: info.width, height: info.height, channels: 3 },
    })
      .webp({ quality: WEBP_QUALITY, effort: 5 })
      .toFile(tealPath);
    totalTealBytes += tealInfo.size;
  }

  console.log(
    `Processed ${entries.length} frames (${TARGET_WIDTH}x${TARGET_HEIGHT} WebP):`
  );
  console.log(
    `  - Deep Teal set: ${(totalTealBytes / 1024).toFixed(1)} KB total (${(
      totalTealBytes /
      entries.length /
      1024
    ).toFixed(1)} KB avg)`
  );
  console.log(
    `  - Obsidian set:  ${(totalObsidianBytes / 1024).toFixed(1)} KB total (${(
      totalObsidianBytes /
      entries.length /
      1024
    ).toFixed(1)} KB avg)`
  );
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
