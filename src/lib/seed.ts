import { DEFAULT_ABOUT } from "@/lib/about";
import { hashPassword } from "@/lib/auth";
import { DEFAULT_POLICIES } from "@/lib/policies";
import { DEFAULT_TESTIMONIALS } from "@/lib/testimonials";
import type {
  BannerMessage,
  Collection,
  Database,
  HomepageConfig,
  Offer,
  Order,
  Product,
  ProductCollection,
  ProductVariant,
  Settings,
  VariantSize,
} from "@/types/store";

function isoMonthsAgo(monthsAgo: number, day: number, hour = 14): string {
  const now = new Date();
  const d = new Date(
    Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - monthsAgo, day, hour, 0, 0)
  );
  return d.toISOString();
}

function makeVariants(
  p100: number,
  p250: number,
  p500: number,
  p1000: number
): ProductVariant[] {
  const rows: [VariantSize, number][] = [
    [100, p100],
    [250, p250],
    [500, p500],
    [1000, p1000],
  ];
  return rows.map(([size, price]) => ({
    size,
    price,
    costPrice: Math.round(price * 0.58),
  }));
}

export function createSeedDatabase(): Database {
  const collections: Collection[] = [
    {
      id: "col-essentials",
      name: "Essentials",
      slug: "essentials",
      sortOrder: 1,
      tagline: "Everyday Objects",
      description: "Timeless studio staples designed for daily use.",
      image: "/images/collections/exclusive.webp",
    },
    {
      id: "col-signature",
      name: "Signature",
      slug: "signature",
      sortOrder: 2,
      tagline: "House Icons",
      description: "Flagship designs crafted in small batches.",
      image: "/images/collections/men.webp",
    },
    {
      id: "col-new-season",
      name: "New Season",
      slug: "new-season",
      sortOrder: 3,
      tagline: "Latest Releases",
      description: "Fresh arrivals curated for the current season.",
      image: "/images/collections/summer.webp",
    },
    {
      id: "col-limited",
      name: "Limited",
      slug: "limited",
      sortOrder: 4,
      tagline: "Small Batch",
      description: "Numbered editions available while supplies last.",
      image: "/images/collections/winter.webp",
    },
    {
      id: "col-studio",
      name: "Studio",
      slug: "studio",
      sortOrder: 5,
      tagline: "Curated Goods",
      description: "Minimalist pieces built for modern workspaces and homes.",
      image: "/images/collections/unisex.webp",
    },
  ];

  const products: Product[] = [
    {
      id: "prod-ceramic-vessel-01",
      slug: "ceramic-vessel-01",
      name: "Ceramic Vessel 01",
      brand: "Atelier Studio",
      description:
        "Wheel-thrown matte stoneware vessel finished in a warm neutral glaze. Ideal for minimalist interiors and studio desks.",
      images: ["/images/products/creed-aventus-main.webp"],
      inStock: true,
      isFeatured: true,
      isBestSeller: true,
      variants: makeVariants(650, 1150, 1850, 3200),
      attributes: {
        primary: ["Stoneware", "Matte Glaze"],
        secondary: ["Hand-finished", "Kiln-fired"],
        details: ["Indoor use", "Wipe clean"],
      },
      category: "Signature",
      edition: "Core",
      material: "Stoneware Ceramic",
      tagline: "Minimalist matte stoneware",
      createdAt: isoMonthsAgo(3, 4),
      updatedAt: isoMonthsAgo(0, 10),
    },
    {
      id: "prod-glass-carafe-02",
      slug: "glass-carafe-02",
      name: "Glass Carafe 02",
      brand: "Atelier Studio",
      description:
        "Mouth-blown borosilicate carafe with balanced proportions and a clean pouring spout.",
      images: ["/images/products/baccarat-rouge-540-extrait-main.webp"],
      inStock: true,
      isFeatured: true,
      isBestSeller: true,
      variants: makeVariants(780, 1380, 2200, 3900),
      attributes: {
        primary: ["Borosilicate Glass", "Clear Finish"],
        secondary: ["Heat Resistant", "Lightweight"],
        details: ["Dishwasher safe", "Recyclable"],
      },
      category: "Signature",
      edition: "Core",
      material: "Borosilicate Glass",
      tagline: "Precision mouth-blown glass",
      createdAt: isoMonthsAgo(2, 18),
      updatedAt: isoMonthsAgo(0, 11),
    },
    {
      id: "prod-linen-throw-03",
      slug: "linen-throw-03",
      name: "Linen Throw 03",
      brand: "Atelier Home",
      description:
        "Breathable washed linen throw woven in a relaxed natural texture for year-round comfort.",
      images: ["/images/products/dior-sauvage-elixir-main.webp"],
      inStock: true,
      isFeatured: true,
      isBestSeller: true,
      variants: makeVariants(920, 1650, 2600, 4400),
      attributes: {
        primary: ["Washed Linen", "Soft Weave"],
        secondary: ["Breathable", "Natural Dye"],
        details: ["Machine wash cold", "Pre-shrunk"],
      },
      category: "Essential",
      edition: "All-Season",
      material: "100% European Linen",
      tagline: "Relaxed year-round texture",
      createdAt: isoMonthsAgo(2, 6),
      updatedAt: isoMonthsAgo(0, 8),
    },
    {
      id: "prod-brass-tray-04",
      slug: "brass-tray-04",
      name: "Brushed Brass Tray 04",
      brand: "Atelier Objects",
      description:
        "Solid brushed brass catchall tray machined with softly chamfered edges for everyday essentials.",
      images: ["/images/products/bleu-de-chanel-edp-main.webp"],
      inStock: true,
      isFeatured: true,
      isBestSeller: true,
      variants: makeVariants(540, 960, 1520, 2750),
      attributes: {
        primary: ["Solid Brass", "Brushed Finish"],
        secondary: ["Weighted Base", "Anti-slip Pads"],
        details: ["Patina develops over time", "Dry cloth polish"],
      },
      category: "Limited",
      edition: "Core",
      material: "Solid Brass",
      tagline: "Everyday desk organizer",
      createdAt: isoMonthsAgo(1, 22),
      updatedAt: isoMonthsAgo(0, 7),
    },
    {
      id: "prod-oak-block-05",
      slug: "oak-stand-05",
      name: "Sculpted Oak Stand 05",
      brand: "Atelier Objects",
      description:
        "Hand-sanded white oak display stand treated with natural plant oil to highlight the grain.",
      images: ["/images/products/tom-ford-oud-wood-main.webp"],
      inStock: true,
      isFeatured: false,
      isBestSeller: false,
      variants: makeVariants(480, 840, 1340, 2380),
      attributes: {
        primary: ["White Oak", "Natural Oil"],
        secondary: ["Hand-sanded", "Smooth Edges"],
        details: ["FSC certified wood", "Keep dry"],
      },
      category: "Essential",
      edition: "Core",
      material: "White Oak",
      tagline: "Warm oiled timber grain",
      createdAt: isoMonthsAgo(1, 12),
      updatedAt: isoMonthsAgo(0, 5),
    },
    {
      id: "prod-slate-coaster-06",
      slug: "slate-coaster-set-06",
      name: "Slate Coaster Set 06",
      brand: "Atelier Home",
      description:
        "Minimalist slate coaster set with recessed cork backing to protect fine wood and stone surfaces.",
      images: ["/images/products/parfums-de-marly-layton-main.webp"],
      inStock: true,
      isFeatured: false,
      isBestSeller: false,
      variants: makeVariants(320, 580, 920, 1600),
      attributes: {
        primary: ["Natural Slate", "Cork Backing"],
        secondary: ["Water Resistant", "Matte Edge"],
        details: ["Set pack", "Hand wash only"],
      },
      category: "Essential",
      edition: "All-Season",
      material: "Natural Slate & Cork",
      tagline: "Clean architectural protection",
      createdAt: isoMonthsAgo(0, 24),
      updatedAt: isoMonthsAgo(0, 4),
    },
    {
      id: "prod-canvas-tote-07",
      slug: "canvas-tote-07",
      name: "Heavy Canvas Tote 07",
      brand: "Atelier Goods",
      description:
        "Structured heavyweight cotton canvas tote featuring reinforced box stitching and an interior slip pocket.",
      images: ["/images/products/acqua-di-gio-parfum-main.webp"],
      inStock: true,
      isFeatured: false,
      isBestSeller: false,
      variants: makeVariants(450, 790, 1250, 2150),
      attributes: {
        primary: ["Heavy Cotton", "Reinforced Strap"],
        secondary: ["Interior Pocket", "Box Bottom"],
        details: ["Spot clean", "Unbleached ecru"],
      },
      category: "Signature",
      edition: "Seasonal",
      material: "16oz Cotton Canvas",
      tagline: "Built for daily carry",
      createdAt: isoMonthsAgo(0, 14),
      updatedAt: isoMonthsAgo(0, 3),
    },
    {
      id: "prod-stone-diffuser-08",
      slug: "stone-holder-08",
      name: "Travertine Holder 08",
      brand: "Atelier Goods",
      description:
        "Honed natural travertine holder carved from a single stone block with unique organic veining.",
      images: ["/images/products/mfk-grand-soir-main.webp"],
      inStock: false,
      isFeatured: false,
      isBestSeller: false,
      variants: makeVariants(850, 1490, 2350, 4100),
      attributes: {
        primary: ["Honed Travertine", "Natural Vein"],
        secondary: ["Solid Block", "Sealed Surface"],
        details: ["One-of-a-kind grain", "Wipe gently"],
      },
      category: "Limited",
      edition: "Seasonal",
      material: "Natural Travertine",
      tagline: "Architectural stone accent",
      createdAt: isoMonthsAgo(0, 8),
      updatedAt: isoMonthsAgo(0, 2),
    },
  ];

  const productCollections: ProductCollection[] = [
    { productId: "prod-ceramic-vessel-01", collectionId: "col-signature" },
    { productId: "prod-ceramic-vessel-01", collectionId: "col-studio" },
    { productId: "prod-glass-carafe-02", collectionId: "col-signature" },
    { productId: "prod-glass-carafe-02", collectionId: "col-essentials" },
    { productId: "prod-linen-throw-03", collectionId: "col-essentials" },
    { productId: "prod-linen-throw-03", collectionId: "col-studio" },
    { productId: "prod-brass-tray-04", collectionId: "col-limited" },
    { productId: "prod-brass-tray-04", collectionId: "col-studio" },
    { productId: "prod-oak-block-05", collectionId: "col-essentials" },
    { productId: "prod-slate-coaster-06", collectionId: "col-essentials" },
    { productId: "prod-slate-coaster-06", collectionId: "col-new-season" },
    { productId: "prod-canvas-tote-07", collectionId: "col-signature" },
    { productId: "prod-canvas-tote-07", collectionId: "col-new-season" },
    { productId: "prod-stone-diffuser-08", collectionId: "col-limited" },
    { productId: "prod-stone-diffuser-08", collectionId: "col-new-season" },
  ];

  const offers: Offer[] = [
    {
      id: "offer-1",
      scope: "product",
      targetId: "prod-ceramic-vessel-01",
      discountType: "percentage",
      percentage: 15,
      prices: [],
      sortOrder: 0,
      createdAt: isoMonthsAgo(0, 12),
      updatedAt: isoMonthsAgo(0, 12),
    },
    {
      id: "offer-2",
      scope: "collection",
      targetId: "col-essentials",
      discountType: "percentage",
      percentage: 10,
      prices: [],
      sortOrder: 0,
      createdAt: isoMonthsAgo(0, 10),
      updatedAt: isoMonthsAgo(0, 10),
    },
  ];

  let seq = 1001;
  const orders: Order[] = [
    {
      id: "ord-1001",
      orderNumber: `ATL-${new Date().getUTCFullYear()}-${seq++}`,
      customerName: "Sample Customer A",
      phone: "01711000001",
      deliveryArea: "inside_dhaka",
      address: "House 12, Road 4, Banani, Dhaka",
      note: "Please leave at reception.",
      paymentMethod: "cod",
      bkashTxnId: null,
      bkashSenderNumber: null,
      status: "delivered",
      paymentStatus: "paid",
      source: "website",
      createdBy: "customer",
      items: [
        {
          id: "item-1",
          productId: "prod-ceramic-vessel-01",
          productName: "Ceramic Vessel 01",
          brand: "Atelier Studio",
          image: "/images/products/creed-aventus-main.webp",
          size: 250,
          listUnitPrice: 1150,
          unitPrice: 978,
          costPrice: 667,
          quantity: 1,
        },
      ],
      subtotal: 978,
      discount: 0,
      deliveryCharge: 80,
      total: 1058,
      createdAt: isoMonthsAgo(1, 14),
      updatedAt: isoMonthsAgo(1, 16),
      seenByAdmin: true,
      statusHistory: [
        { status: "pending", at: isoMonthsAgo(1, 14) },
        { status: "delivered", at: isoMonthsAgo(1, 16) },
      ],
    },
    {
      id: "ord-1002",
      orderNumber: `ATL-${new Date().getUTCFullYear()}-${seq++}`,
      customerName: "Sample Customer B",
      phone: "01711000002",
      deliveryArea: "outside_dhaka",
      address: "Flat 3B, Central Avenue, Chattogram",
      note: "",
      paymentMethod: "bkash",
      bkashTxnId: "SAMPLETXN01",
      bkashSenderNumber: "01711000002",
      status: "delivered",
      paymentStatus: "paid",
      source: "website",
      createdBy: "customer",
      items: [
        {
          id: "item-2",
          productId: "prod-glass-carafe-02",
          productName: "Glass Carafe 02",
          brand: "Atelier Studio",
          image: "/images/products/baccarat-rouge-540-extrait-main.webp",
          size: 500,
          listUnitPrice: 2200,
          unitPrice: 2200,
          costPrice: 1276,
          quantity: 1,
        },
      ],
      subtotal: 2200,
      discount: 0,
      deliveryCharge: 130,
      total: 2330,
      createdAt: isoMonthsAgo(0, 5),
      updatedAt: isoMonthsAgo(0, 7),
      seenByAdmin: true,
      statusHistory: [
        { status: "pending", at: isoMonthsAgo(0, 5) },
        { status: "delivered", at: isoMonthsAgo(0, 7) },
      ],
    },
    {
      id: "ord-1003",
      orderNumber: `ATL-${new Date().getUTCFullYear()}-${seq++}`,
      customerName: "Sample Customer C",
      phone: "01711000003",
      deliveryArea: "inside_dhaka",
      address: "Road 10, Dhanmondi, Dhaka",
      note: "",
      paymentMethod: "cod",
      bkashTxnId: null,
      bkashSenderNumber: null,
      status: "pending",
      paymentStatus: "unpaid",
      source: "website",
      createdBy: "customer",
      items: [
        {
          id: "item-3",
          productId: "prod-linen-throw-03",
          productName: "Linen Throw 03",
          brand: "Atelier Home",
          image: "/images/products/dior-sauvage-elixir-main.webp",
          size: 100,
          listUnitPrice: 920,
          unitPrice: 828,
          costPrice: 534,
          quantity: 2,
        },
      ],
      subtotal: 1656,
      discount: 0,
      deliveryCharge: 80,
      total: 1736,
      createdAt: isoMonthsAgo(0, 1),
      updatedAt: isoMonthsAgo(0, 1),
      seenByAdmin: false,
      statusHistory: [{ status: "pending", at: isoMonthsAgo(0, 1) }],
    },
  ];

  const banners: BannerMessage[] = [
    {
      id: "bn-1",
      text: "Welcome to Atelier — Thoughtfully crafted everyday goods",
      link: "/shop",
      active: true,
      sortOrder: 1,
    },
    {
      id: "bn-2",
      text: "Seasonal Offers Live · Up to 15% off select collections",
      link: "/collections/essentials",
      active: true,
      sortOrder: 2,
    },
    {
      id: "bn-3",
      text: "Cash on Delivery & Manual bKash Accepted Nationwide",
      link: "/about",
      active: true,
      sortOrder: 3,
    },
  ];

  const settings: Settings = {
    storeName: "Atelier",
    bkashNumber: "01711-000000",
    deliveryInsideDhaka: 80,
    deliveryOutsideDhaka: 130,
    bestSellerMode: "auto",
    contactPhone: "+880 1711-000000",
    contactEmail: "hello@atelier.example",
    address: "House 18, Road 11, Banani, Dhaka 1213",
    businessHours: "Saturday – Thursday, 10:00 AM – 9:00 PM",
    facebookUrl: "https://facebook.com",
    instagramUrl: "https://instagram.com",
    whatsappNumber: "+880 1711-000000",
    ribbonEnabled: true,
    ribbonBackground: "#0E1A2B",
    ribbonTextColor: "#EBD39E",
    brandBackground: "#0E1A2B",
    brandTextColor: "#F4F1EA",
    brandAccentColor: "#C89B6E",
  };

  const homepage: HomepageConfig = {
    logoSrc: "/images/atelier-logo.png",
    hero: {
      mediaType: "video",
      videoSrc: "/api/images/media/video/atelier-hero.mp4",
      imageSrc: "/api/images/media/video/atelier-hero-poster.webp",
      quote: "Good design is as little design as possible.",
      slides: [
        {
          headline: "Refined Everyday",
          accent: "Objects.",
          subtext:
            "Curated studio essentials crafted in small batches across multiple sizes and finishes.",
        },
        {
          headline: "Built for Quiet",
          accent: "Utility.",
          subtext:
            "Thoughtful proportions, honest materials, and enduring quality for modern spaces.",
        },
        {
          headline: "Modern Living,",
          accent: "Simplified.",
          subtext:
            "Explore the full catalog with seamless checkout, delivery zones, and digital receipts.",
        },
      ],
      ctaText: "Shop Now",
      ctaLink: "/shop",
    },
    sections: {
      collections: true,
      featured: true,
      newArrivals: true,
      bestSellers: true,
      testimonials: true,
    },
    sectionMeta: {
      collections: {
        title: "Collections",
        subtitle: "Curated categories tailored for everyday living.",
      },
      featured: {
        title: "Featured Products",
        subtitle: "Hand-picked highlights from our current catalog.",
      },
      newArrivals: {
        title: "New Arrivals",
        subtitle: "Freshly added pieces from our latest release.",
      },
      bestSellers: {
        title: "Best Sellers",
        subtitle: "Our most-requested studio essentials.",
      },
      testimonials: {
        title: "Testimonials",
        subtitle: "Notes and impressions from our customers.",
      },
    },
    featuredProductIds: [
      "prod-ceramic-vessel-01",
      "prod-glass-carafe-02",
      "prod-linen-throw-03",
      "prod-brass-tray-04",
    ],
    manualBestSellerIds: [
      "prod-ceramic-vessel-01",
      "prod-glass-carafe-02",
      "prod-linen-throw-03",
      "prod-brass-tray-04",
    ],
    testimonials: DEFAULT_TESTIMONIALS.map((testimonial) => ({
      ...testimonial,
    })),
  };

  // Default seeded admin account (identifier: "admin@atelier.example" or "admin", password: "atelier-admin-demo")
  const { hash, salt } = hashPassword("atelier-admin-demo");

  return {
    version: 1,
    products,
    collections,
    productCollections,
    orders,
    banners,
    restockRequests: [],
    offers,
    settings,
    homepage,
    policies: { ...DEFAULT_POLICIES },
    about: { ...DEFAULT_ABOUT, pillars: [...DEFAULT_ABOUT.pillars] },
    admin: {
      identifier: "admin@atelier.example",
      passwordHash: hash,
      salt,
    },
    orderSequence: seq,
  };
}
