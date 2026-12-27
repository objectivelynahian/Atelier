import type { Metadata, Viewport } from "next";
import { Toaster } from "sonner";
import { getPublicStorefrontData } from "@/lib/db";
import { StorefrontProvider } from "@/context/StorefrontContext";
import { CartProvider } from "@/context/CartContext";
import { AppShell } from "@/components/AppShell";
import "./globals.css";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: {
    default: "Atelier — Luxury Perfume Decants in Bangladesh | 5 ml – 30 ml",
    template: "%s | Atelier",
  },
  description:
    "Discover authentic designer and niche perfume decants in 5 ml, 10 ml, 15 ml, and 30 ml sizes. Hand-poured in Bangladesh with Cash on Delivery & manual bKash.",
  openGraph: {
    title: "Atelier — Choose Your Own Fragrance.",
    description:
      "Authentic luxury fragrances decanted into 5 ml, 10 ml, 15 ml & 30 ml crystal atomizers. Delivery across Bangladesh (৳80 Dhaka / ৳130 Nationwide).",
    type: "website",
    locale: "en_BD",
    siteName: "Atelier",
  },
};

export const viewport: Viewport = {
  themeColor: "#052623",
  width: "device-width",
  initialScale: 1,
};

export default async function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  const storefrontData = await getPublicStorefrontData();
  const brandBg = storefrontData.settings.brandBackground || "#052623";
  const brandText = storefrontData.settings.brandTextColor || "#F7F3EB";
  const hexToRgb = (hex: string, fallback: string) => {
    const m = hex.trim().match(/^#?([a-f\d]{2})([a-f\d]{2})([a-f\d]{2})$/i);
    if (!m) return fallback;
    return `${parseInt(m[1], 16)} ${parseInt(m[2], 16)} ${parseInt(m[3], 16)}`;
  };

  return (
    <html
      lang="en"
      style={
        {
          "--brand-bg": brandBg,
          "--brand-text": brandText,
          "--brand-bg-rgb": hexToRgb(brandBg, "5 38 35"),
          "--brand-text-rgb": hexToRgb(brandText, "247 243 235"),
        } as React.CSSProperties
      }
    >
      <head>
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link
          rel="preconnect"
          href="https://fonts.gstatic.com"
          crossOrigin="anonymous"
        />
        <link
          href="https://fonts.googleapis.com/css2?family=Cormorant+Garamond:ital,wght@0,300;0,400;0,500;0,600;1,300;1,400;1,500&family=Plus+Jakarta+Sans:wght@400;500;600;700&display=swap"
          rel="stylesheet"
        />
        <link
          rel="preload"
          as="image"
          href={storefrontData.homepage.hero.imageSrc}
          type="image/webp"
          fetchPriority="high"
        />
      </head>
      {/* Browser extensions (e.g. Grammarly) inject attributes into <body> before React hydrates. */}
      <body
        suppressHydrationWarning
        className="min-h-screen bg-[#F7F3EB] text-[#072E2B] antialiased selection:bg-[#C8A253]/25 selection:text-[#072E2B]"
      >
        <StorefrontProvider initialData={storefrontData}>
          <CartProvider>
            <AppShell>{children}</AppShell>
            <Toaster
              position="bottom-right"
              toastOptions={{
                style: {
                  background: "var(--brand-bg)",
                  color: "var(--brand-text)",
                  border: "1px solid rgba(200, 162, 83, 0.35)",
                  fontFamily: "var(--font-jakarta)",
                },
              }}
            />
          </CartProvider>
        </StorefrontProvider>
      </body>
    </html>
  );
}
