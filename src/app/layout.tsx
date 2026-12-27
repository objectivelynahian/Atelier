import type { Metadata, Viewport } from "next";
import { Toaster } from "sonner";
import { getPublicStorefrontData } from "@/lib/db";
import { StorefrontProvider } from "@/context/StorefrontContext";
import { CartProvider } from "@/context/CartContext";
import { AppShell } from "@/components/AppShell";
import { buildBrandCssVars } from "@/lib/theme";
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
  const brandVars = buildBrandCssVars(storefrontData.settings);

  return (
    <html lang="en" style={brandVars as React.CSSProperties}>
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
        className="min-h-screen bg-[#F7F3EB] text-brand-bg antialiased selection:bg-brand-accent/25 selection:text-brand-bg"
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
                  border: "1px solid rgb(var(--brand-accent-rgb) / 0.35)",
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
