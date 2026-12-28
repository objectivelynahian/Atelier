export const DEFAULT_BRAND_BG = "#0E1A2B";
export const DEFAULT_BRAND_TEXT = "#F4F1EA";
export const DEFAULT_BRAND_ACCENT = "#C89B6E";

export const DEFAULT_BRAND_BG_RGB = "14 26 43";
export const DEFAULT_BRAND_TEXT_RGB = "244 241 234";
export const DEFAULT_BRAND_ACCENT_RGB = "200 155 110";
export const DEFAULT_BRAND_ACCENT_DARK = "#88694B";
export const DEFAULT_BRAND_ACCENT_DARK_RGB = "136 105 75";

function parseHex(hex: string): [number, number, number] | null {
  const m = hex.trim().match(/^#?([a-f\d]{2})([a-f\d]{2})([a-f\d]{2})$/i);
  if (!m) return null;
  return [parseInt(m[1], 16), parseInt(m[2], 16), parseInt(m[3], 16)];
}

export function isValidHexColor(value: string): boolean {
  return /^#[0-9a-fA-F]{6}$/.test(value.trim());
}

export function hexToRgbTriplet(hex: string, fallback: string): string {
  const rgb = parseHex(hex);
  if (!rgb) return fallback;
  return `${rgb[0]} ${rgb[1]} ${rgb[2]}`;
}

/**
 * Derives a readable darker shade of the accent color for use on white/light
 * backgrounds (e.g., Dashboard icons, product brand labels, eyebrow copy).
 * If the chosen accent is already dark, returns it as-is.
 */
export function deriveDarkAccent(hex: string): { hex: string; rgb: string } {
  const parsed = parseHex(hex);
  if (!parsed) {
    return { hex: DEFAULT_BRAND_ACCENT_DARK, rgb: DEFAULT_BRAND_ACCENT_DARK_RGB };
  }

  const [r, g, b] = parsed;
  // Approximate relative luminance (0 = black, 1 = white)
  const luminance = (0.2126 * r + 0.7152 * g + 0.0722 * b) / 255;
  const factor = luminance > 0.35 ? 0.68 : 1;

  const dr = Math.max(0, Math.min(255, Math.round(r * factor)));
  const dg = Math.max(0, Math.min(255, Math.round(g * factor)));
  const db = Math.max(0, Math.min(255, Math.round(b * factor)));

  const toHex = (n: number) => n.toString(16).padStart(2, "0");
  return {
    hex: `#${toHex(dr)}${toHex(dg)}${toHex(db)}`,
    rgb: `${dr} ${dg} ${db}`,
  };
}

export function buildBrandCssVars(settings?: {
  brandBackground?: string;
  brandTextColor?: string;
  brandAccentColor?: string;
}): Record<string, string> {
  const bg = settings?.brandBackground || DEFAULT_BRAND_BG;
  const text = settings?.brandTextColor || DEFAULT_BRAND_TEXT;
  const accent = settings?.brandAccentColor || DEFAULT_BRAND_ACCENT;
  const accentDark = deriveDarkAccent(accent);

  return {
    "--brand-bg": bg,
    "--brand-text": text,
    "--brand-accent": accent,
    "--brand-accent-dark": accentDark.hex,
    "--brand-bg-rgb": hexToRgbTriplet(bg, DEFAULT_BRAND_BG_RGB),
    "--brand-text-rgb": hexToRgbTriplet(text, DEFAULT_BRAND_TEXT_RGB),
    "--brand-accent-rgb": hexToRgbTriplet(accent, DEFAULT_BRAND_ACCENT_RGB),
    "--brand-accent-dark-rgb": accentDark.rgb,
  };
}

export function applyBrandThemeToDocument(settings: {
  brandBackground?: string;
  brandTextColor?: string;
  brandAccentColor?: string;
}): void {
  if (typeof document === "undefined") return;
  const vars = buildBrandCssVars(settings);
  const root = document.documentElement;
  for (const [key, value] of Object.entries(vars)) {
    root.style.setProperty(key, value);
  }
}
