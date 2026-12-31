import type { Metadata, Viewport } from "next";
import { Toaster } from "sonner";
import { getPublicStorefrontData } from "@/lib/db";
import { toClientStorefrontPayload } from "@/lib/storefront-payload";
import { StorefrontProvider } from "@/context/StorefrontContext";
import { CartProvider } from "@/context/CartContext";
import { AppShell } from "@/components/AppShell";
import { buildBrandCssVars } from "@/lib/theme";
import "./globals.css";

export const revalidate = 300;

export async function generateMetadata(): Promise<Metadata> {
  const { settings } = await getPublicStorefrontData();
  const storeName = settings.storeName?.trim() || "Atelier";
  const tagline = `${storeName} — Thoughtfully crafted everyday goods`;
  const description = `Discover thoughtfully curated everyday goods from ${storeName} with secure checkout and reliable delivery.`;

  return {
    title: {
      default: tagline,
      template: `%s | ${storeName}`,
    },
    description,
    openGraph: {
      title: tagline,
      description,
      type: "website",
      locale: "en_BD",
      siteName: storeName,
    },
  };
}

export const viewport: Viewport = {
  themeColor: "#0E1A2B",
  width: "device-width",
  initialScale: 1,
};

export default async function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  const storefrontData = await getPublicStorefrontData();
  const clientStorefrontData = toClientStorefrontPayload(storefrontData);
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
        <StorefrontProvider initialData={clientStorefrontData}>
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
