import fs from "node:fs/promises";
import path from "node:path";
import sharp from "sharp";

const ARTIFACT_DIR =
  "C:/Users/User/.gemini/antigravity/brain/5706fe1c-7cc4-42ff-9d82-455da94a56bd";

const COLLECTION_SOURCES = {
  men: "col_men_1795944342628.jpg",
  women: "col_women_1795944363162.jpg",
  unisex: "col_unisex_1795944373203.jpg",
  exclusive: "col_exclusive_1795943996938.jpg",
  summer: "col_summer_1795944006817.jpg",
  winter: "col_winter_1795944017920.jpg",
};

const BASE_SOURCES = {
  "amber-oud": "amber_oud_1795943989219.jpg",
  "marine-citrus": "marine_citrus_1795943998459.jpg",
  "midnight-leather": "midnight_leather_1795944007658.jpg",
  "rose-velvet": "rose_velvet_1795944018199.jpg",
};

const PRODUCT_SPECS = [
  { slug: "creed-aventus", brand: "CREED", name: "AVENTUS", conc: "EAU DE PARFUM", base: "midnight-leather", theme: "ivory", hue: 0, sat: 1.0, bri: 1.02 },
  { slug: "baccarat-rouge-540-extrait", brand: "MAISON FRANCIS KURKDJIAN", name: "BACCARAT ROUGE 540", conc: "EXTRAIT DE PARFUM", base: "amber-oud", theme: "gold-crimson", hue: -10, sat: 1.12, bri: 0.98 },
  { slug: "dior-sauvage-elixir", brand: "DIOR", name: "SAUVAGE ELIXIR", conc: "ELIXIR", base: "midnight-leather", theme: "teal", hue: 14, sat: 1.08, bri: 0.96 },
  { slug: "parfums-de-marly-layton", brand: "PARFUMS DE MARLY", name: "LAYTON", conc: "EAU DE PARFUM", base: "amber-oud", theme: "teal", hue: 4, sat: 0.96, bri: 0.97 },
  { slug: "bleu-de-chanel-edp", brand: "CHANEL", name: "BLEU DE CHANEL", conc: "EAU DE PARFUM", base: "marine-citrus", theme: "teal", hue: 12, sat: 1.05, bri: 0.98 },
  { slug: "tom-ford-oud-wood", brand: "TOM FORD", name: "OUD WOOD", conc: "PRIVATE BLEND", base: "midnight-leather", theme: "obsidian", hue: -8, sat: 0.9, bri: 0.96 },
  { slug: "coco-mademoiselle-intense", brand: "CHANEL", name: "COCO MADEMOISELLE", conc: "EDP INTENSE", base: "rose-velvet", theme: "ivory", hue: 2, sat: 1.04, bri: 1.0 },
  { slug: "ysl-y-eau-de-parfum", brand: "YSL", name: "Y EAU DE PARFUM", conc: "EAU DE PARFUM", base: "marine-citrus", theme: "obsidian", hue: -6, sat: 0.95, bri: 1.01 },
  { slug: "acqua-di-gio-parfum", brand: "GIORGIO ARMANI", name: "ACQUA DI GIO", conc: "PARFUM", base: "marine-citrus", theme: "ivory", hue: 6, sat: 0.92, bri: 1.03 },
  { slug: "versace-eros-flame", brand: "VERSACE", name: "EROS FLAME", conc: "EAU DE PARFUM", base: "amber-oud", theme: "obsidian", hue: -14, sat: 1.15, bri: 0.98 },
  { slug: "dior-homme-intense", brand: "DIOR", name: "DIOR HOMME INTENSE", conc: "EAU DE PARFUM", base: "amber-oud", theme: "ivory", hue: -4, sat: 0.92, bri: 0.95 },
  { slug: "mfk-grand-soir", brand: "MAISON FRANCIS KURKDJIAN", name: "GRAND SOIR", conc: "EAU DE PARFUM", base: "amber-oud", theme: "ivory", hue: 6, sat: 1.08, bri: 1.02 },
  { slug: "delina-exclusif", brand: "PARFUMS DE MARLY", name: "DELINA EXCLUSIF", conc: "PARFUM", base: "rose-velvet", theme: "ivory", hue: -6, sat: 1.08, bri: 1.02 },
  { slug: "ysl-libre-intense", brand: "YSL", name: "LIBRE INTENSE", conc: "EDP INTENSE", base: "rose-velvet", theme: "obsidian", hue: 10, sat: 1.02, bri: 0.97 },
  { slug: "miss-dior-blooming-bouquet", brand: "DIOR", name: "BLOOMING BOUQUET", conc: "EAU DE TOILETTE", base: "rose-velvet", theme: "ivory", hue: -10, sat: 0.94, bri: 1.04 },
  { slug: "creed-green-irish-tweed", brand: "CREED", name: "GREEN IRISH TWEED", conc: "EAU DE PARFUM", base: "marine-citrus", theme: "teal", hue: -12, sat: 1.05, bri: 0.99 },
  { slug: "tom-ford-lost-cherry", brand: "TOM FORD", name: "LOST CHERRY", conc: "PRIVATE BLEND", base: "rose-velvet", theme: "gold-crimson", hue: -18, sat: 1.16, bri: 0.94 },
  { slug: "initio-side-effect", brand: "INITIO", name: "SIDE EFFECT", conc: "EXTRAIT DE PARFUM", base: "midnight-leather", theme: "obsidian", hue: -12, sat: 0.95, bri: 0.94 },
];

function escapeXml(str) {
  return str.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
}

function makeBottleLabelSvg(spec, width, height) {
  const cx = Math.round(width * 0.5);
  const cy =
    spec.base === "amber-oud"
      ? Math.round(height * 0.54)
      : spec.base === "midnight-leather"
      ? Math.round(height * 0.56)
      : Math.round(height * 0.55);

  const labelW = Math.round(width * 0.27);
  const labelH = Math.round(height * 0.23);

  const palettes = {
    ivory: {
      bg1: "#F8F4EC",
      bg2: "#EBE3D4",
      border: "#BFA05B",
      ink: "#072E2B",
      sub: "#6E5523",
    },
    teal: {
      bg1: "#093934",
      bg2: "#041F1C",
      border: "#D6B36A",
      ink: "#F3DFAB",
      sub: "#C8A253",
    },
    obsidian: {
      bg1: "#161B1A",
      bg2: "#0B0E0D",
      border: "#D6B36A",
      ink: "#F2DEAA",
      sub: "#B89347",
    },
    "gold-crimson": {
      bg1: "#2A0F14",
      bg2: "#16070A",
      border: "#DFBE76",
      ink: "#F7E7BA",
      sub: "#C8A253",
    },
  };

  const p = palettes[spec.theme] || palettes.ivory;
  const nameWords = spec.name.split(" ");
  const line1 =
    spec.name.length > 13 && nameWords.length > 1
      ? nameWords.slice(0, Math.ceil(nameWords.length / 2)).join(" ")
      : spec.name;
  const line2 =
    spec.name.length > 13 && nameWords.length > 1
      ? nameWords.slice(Math.ceil(nameWords.length / 2)).join(" ")
      : "";

  const brandFontSize = spec.brand.length > 18 ? 7.5 : 9;
  const nameFontSize = line2 ? 14 : spec.name.length > 11 ? 14.5 : 17;

  return `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}">
  <defs>
    <linearGradient id="lblBg" x1="0%" y1="0%" x2="100%" y2="100%">
      <stop offset="0%" stop-color="${p.bg1}" stop-opacity="0.95"/>
      <stop offset="100%" stop-color="${p.bg2}" stop-opacity="0.97"/>
    </linearGradient>
    <filter id="lblShadow" x="-25%" y="-25%" width="150%" height="150%">
      <feDropShadow dx="0" dy="6" stdDeviation="7" flood-color="#000000" flood-opacity="0.34"/>
    </filter>
  </defs>
  <g transform="translate(${cx}, ${cy})">
    <rect x="${-labelW / 2}" y="${-labelH / 2}" width="${labelW}" height="${labelH}" rx="3" fill="url(#lblBg)" filter="url(#lblShadow)"/>
    <rect x="${-labelW / 2}" y="${-labelH / 2}" width="${labelW}" height="${labelH}" rx="3" fill="none" stroke="${p.border}" stroke-width="1.5" opacity="0.88"/>
    <rect x="${-labelW / 2 + 6}" y="${-labelH / 2 + 6}" width="${labelW - 12}" height="${labelH - 12}" rx="2" fill="none" stroke="${p.border}" stroke-width="0.65" opacity="0.55"/>

    <text x="0" y="${-labelH * 0.24}" text-anchor="middle" font-family="Georgia, serif" font-size="${brandFontSize}" letter-spacing="2.2" fill="${p.sub}">${escapeXml(spec.brand)}</text>
    <line x1="${-labelW * 0.16}" y1="${-labelH * 0.16}" x2="${labelW * 0.16}" y2="${-labelH * 0.16}" stroke="${p.border}" stroke-width="0.7" opacity="0.6"/>

    ${
      line2
        ? `<text x="0" y="${-labelH * 0.01}" text-anchor="middle" font-family="Georgia, serif" font-size="${nameFontSize}" letter-spacing="1.8" fill="${p.ink}">${escapeXml(line1)}</text>
           <text x="0" y="${labelH * 0.11}" text-anchor="middle" font-family="Georgia, serif" font-size="${nameFontSize}" letter-spacing="1.8" fill="${p.ink}">${escapeXml(line2)}</text>`
        : `<text x="0" y="${labelH * 0.05}" text-anchor="middle" font-family="Georgia, serif" font-size="${nameFontSize}" letter-spacing="2.1" fill="${p.ink}">${escapeXml(line1)}</text>`
    }

    <text x="0" y="${labelH * 0.25}" text-anchor="middle" font-family="Georgia, serif" font-size="7.5" letter-spacing="2" fill="${p.sub}" opacity="0.85">${escapeXml(spec.conc)}</text>
    <text x="0" y="${labelH * 0.37}" text-anchor="middle" font-family="Georgia, serif" font-size="6.8" letter-spacing="2.4" fill="${p.border}" opacity="0.9">ATELIER DECANT</text>
  </g>
</svg>`;
}

async function main() {
  const colOut = path.resolve("public/images/collections");
  const prodOut = path.resolve("public/images/products");
  await fs.mkdir(colOut, { recursive: true });
  await fs.mkdir(prodOut, { recursive: true });

  // 1. Export all 6 Collection editorial banners (840x1050 4:5 WebP)
  for (const [slug, filename] of Object.entries(COLLECTION_SOURCES)) {
    const src = path.join(ARTIFACT_DIR, filename);
    await sharp(src)
      .resize(840, 1050, { fit: "cover", position: "center" })
      .webp({ quality: 84, effort: 5 })
      .toFile(path.join(colOut, `${slug}.webp`));
  }

  // 2. Build all 18 bespoke labeled studio bottle photos + macro detail crops
  const W = 800;
  const H = 1000;
  for (const spec of PRODUCT_SPECS) {
    const baseSrc = path.join(ARTIFACT_DIR, BASE_SOURCES[spec.base]);
    const labelSvg = makeBottleLabelSvg(spec, W, H);
    const labelPng = await sharp(Buffer.from(labelSvg)).png().toBuffer();

    const mainBuffer = await sharp(baseSrc)
      .resize(W, H, { fit: "cover", position: "center" })
      .modulate({
        brightness: spec.bri,
        saturation: spec.sat,
        hue: spec.hue,
      })
      .composite([{ input: labelPng }])
      .webp({ quality: 84, effort: 5 })
      .toBuffer();

    await fs.writeFile(path.join(prodOut, `${spec.slug}-main.webp`), mainBuffer);

    // Detail macro gallery image: crisp centered architectural close-up of flacon & cap
    await sharp(mainBuffer)
      .extract({ left: 110, top: 150, width: 580, height: 725 })
      .resize(W, H, { fit: "cover", kernel: sharp.kernel.lanczos3 })
      .webp({ quality: 82, effort: 5 })
      .toFile(path.join(prodOut, `${spec.slug}-detail.webp`));
  }

  console.log(
    `Generated 6 collection WebP banners and ${PRODUCT_SPECS.length * 2} product studio WebP photos.`
  );
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
