/**
 * Atelier domain model — mirrors PRD §5 (Data Model).
 *
 * Every entity here is shaped so it can be returned 1:1 by a future REST/RPC
 * backend. Field names use camelCase; the backend can map snake_case columns.
 */

/** Free-form admin-configured size label, e.g. "Small", "Medium", "Size 1". */
export type VariantSize = string;

export type ID = string;
export type ISODate = string;

/* ------------------------------------------------------------------ */
/* Catalogue                                                           */
/* ------------------------------------------------------------------ */

export interface ProductVariant {
  size: VariantSize;
  /** Normal (list) price in BDT. */
  price: number;
  /** ADMIN-ONLY cost price in BDT, used for profit. Never exposed to the storefront. */
  costPrice: number | null;
}

export interface ProductAttributes {
  primary: string[];
  secondary: string[];
  details: string[];
}

export type ProductCategory = "Essential" | "Signature" | "Limited";
export type ProductEdition = "Core" | "Seasonal" | "All-Season";

export interface Product {
  id: ID;
  slug: string;
  name: string;
  brand: string;
  description: string;
  /** Ordered image URLs. Index 0 is the primary image. */
  images: string[];
  inStock: boolean;
  isFeatured: boolean;
  isBestSeller: boolean;
  variants: ProductVariant[];
  /** Optional storefront enrichments. */
  attributes: ProductAttributes | null;
  category: ProductCategory | null;
  edition: ProductEdition | null;
  material: string | null;
  tagline: string | null;
  createdAt: ISODate;
  updatedAt: ISODate;
}

/** Public projection of a variant: cost price removed. */
export type PublicVariant = Omit<ProductVariant, "costPrice">;
/** Public projection of a product, safe to render in the storefront. */
export type PublicProduct = Omit<Product, "variants"> & {
  variants: PublicVariant[];
  collectionIds: ID[];
  /** Highest-priority offer matching this product, if any. */
  offer: Offer | null;
};

/**
 * Lean product shape sent to the client storefront context. Detail-only fields
 * (description, category, edition, material, updatedAt) stay on the product
 * page's server-rendered product/related props instead of every page payload.
 */
export type StorefrontProduct = Omit<
  PublicProduct,
  "description" | "category" | "edition" | "material" | "updatedAt"
>;

/** Client-side storefront payload embedded in every page/app refresh. */
export interface ClientStorefrontPayload {
  products: StorefrontProduct[];
  collections: Collection[];
  banners: BannerMessage[];
  settings: Settings;
  homepage: HomepageConfig;
  deliveredCounts: Record<string, number>;
}

export interface Collection {
  id: ID;
  name: string;
  slug: string;
  sortOrder: number;
  description: string;
  tagline: string;
  /** Optional banner image. Falls back to the first product image. */
  image: string | null;
}

/** Many-to-many link (PRD: ProductCollection). */
export interface ProductCollection {
  productId: ID;
  collectionId: ID;
}

/* ------------------------------------------------------------------ */
/* Orders                                                              */
/* ------------------------------------------------------------------ */

export type DeliveryArea = "inside_dhaka" | "outside_dhaka";
export type PaymentMethod = "cod" | "bkash" | "other";
export type PaymentStatus = "unpaid" | "awaiting_verification" | "paid";
export type OrderStatus =
  | "pending"
  | "confirmed"
  | "shipped"
  | "delivered"
  | "cancelled"
  | "refunded";
export type OrderSource =
  | "website"
  | "facebook"
  | "messenger"
  | "whatsapp"
  | "phone"
  | "other";
export type OrderCreatedBy = "customer" | "admin";

/** Snapshot of a product line at the moment the order was created (PRD §4.7 cost snapshot). */
export interface OrderItem {
  id: ID;
  productId: ID;
  productName: string;
  brand: string;
  image: string | null;
  size: VariantSize;
  /** Listed price at order time (before sale / manual adjustment). */
  listUnitPrice: number;
  /** Price actually charged per unit. */
  unitPrice: number;
  /** Cost price snapshot per unit (admin-only). 0 if unknown. */
  costPrice: number;
  quantity: number;
}

export interface OrderStatusEvent {
  status: OrderStatus;
  at: ISODate;
  note?: string;
}

export interface Order {
  id: ID;
  orderNumber: string;
  idempotencyKey?: string | null;
  /** SHA-256 hash of the cryptographically random public order-access token. Never exposed. */
  accessTokenHash?: string | null;
  customerName: string;
  phone: string;
  email?: string;
  areaDistrict?: string;
  deliveryArea: DeliveryArea;
  address: string;
  note: string;
  paymentMethod: PaymentMethod;
  bkashTxnId: string | null;
  bkashSenderNumber: string | null;
  status: OrderStatus;
  paymentStatus: PaymentStatus;
  source: OrderSource;
  createdBy: OrderCreatedBy;
  items: OrderItem[];
  /** Sum of unitPrice × quantity. */
  subtotal: number;
  /** Order-level discount in BDT (admin-created orders). */
  discount: number;
  deliveryCharge: number;
  /** subtotal − discount + deliveryCharge. */
  total: number;
  createdAt: ISODate;
  updatedAt: ISODate;
  /** Drives the sidebar "new order" badge (PRD §4.8). */
  seenByAdmin: boolean;
  statusHistory: OrderStatusEvent[];
}

/* ------------------------------------------------------------------ */
/* Content & settings                                                  */
/* ------------------------------------------------------------------ */

export interface BannerMessage {
  id: ID;
  text: string;
  link: string | null;
  active: boolean;
  sortOrder: number;
}

/* ------------------------------------------------------------------ */
/* Offers & discounts                                                  */
/* ------------------------------------------------------------------ */

export type OfferScope = "product" | "collection" | "store";
export type OfferDiscountType = "percentage" | "price";

export interface OfferSizePrice {
  size: VariantSize;
  /** Fixed sale price in BDT for this size. */
  price: number;
}

export interface Offer {
  id: ID;
  scope: OfferScope;
  /** Product ID, collection ID, or null for a store-wide offer. */
  targetId: ID | null;
  discountType: OfferDiscountType;
  /** Integer 0–99. Set for percentage offers; null for price offers. */
  percentage: number | null;
  /** Per-size prices for product price offers. Missing sizes have no discount. */
  prices: OfferSizePrice[];
  /** Priority within the same scope (lower = higher priority). */
  sortOrder: number;
  createdAt: ISODate;
  updatedAt: ISODate;
}

export type BestSellerMode = "auto" | "manual";

export interface Settings {
  storeName: string;
  bkashNumber: string;
  deliveryInsideDhaka: number;
  deliveryOutsideDhaka: number;
  bestSellerMode: BestSellerMode;
  contactPhone: string;
  contactEmail: string;
  address: string;
  businessHours: string;
  facebookUrl: string;
  instagramUrl: string;
  whatsappNumber: string;
  ribbonEnabled: boolean;
  ribbonBackground: string;
  ribbonTextColor: string;
  brandBackground?: string;
  brandTextColor?: string;
  brandAccentColor?: string;
}

export interface HeroSlide {
  headline: string;
  accent: string;
  subtext: string;
}

export type HeroMediaType = "video" | "image";

export interface HeroConfig {
  mediaType: HeroMediaType;
  videoSrc: string;
  /** Poster for the video and fallback when video cannot play (reduced motion, data saver, error). */
  imageSrc: string;
  /** Editorial quote shown at the bottom of the hero film (stored without surrounding quotes). */
  quote: string;
  /** 1–3 headlines that rotate in sync with the hero film. */
  slides: HeroSlide[];
  ctaText: string;
  ctaLink: string;
}

export type HomepageSectionKey =
  | "collections"
  | "featured"
  | "newArrivals"
  | "bestSellers"
  | "testimonials";

/** Client testimonial shown in the homepage carousel. */
export interface Testimonial {
  id: ID;
  /** Customer display name. */
  name: string;
  /** Optional S3 proxy URL or local image path. Falls back to initials. */
  photo: string | null;
  /** The testimonial copy. */
  comment: string;
  /** Allows the admin to keep a testimonial saved but hidden. */
  active: boolean;
}

export interface HomepageSectionMeta {
  title: string;
  subtitle: string;
}

export interface HomepageConfig {
  /** Brand logo image path or S3 proxy URL. Falls back to /images/atelier-logo.png. */
  logoSrc?: string;
  hero: HeroConfig;
  sections: Record<HomepageSectionKey, boolean>;
  /** Custom heading and subtitle for each homepage section. */
  sectionMeta?: Partial<Record<HomepageSectionKey, HomepageSectionMeta>>;
  featuredProductIds: ID[];
  manualBestSellerIds: ID[];
  testimonials: Testimonial[];
}

/** Editable legal copy shown on /policies. Plain text with lightweight formatting. */
export interface PoliciesConfig {
  privacyPolicy: string;
  termsOfService: string;
  returnsRefunds: string;
}

export interface AboutPillar {
  title: string;
  description: string;
}

/** Editable brand story shown on /about. */
export interface AboutConfig {
  heroEyebrow: string;
  heroHeadline: string;
  heroIntro: string;
  storyHeadline: string;
  storyBody: string;
  /** Story image path or S3 proxy URL. */
  imageSrc: string;
  pillars: AboutPillar[];
  ctaText: string;
  ctaLink: string;
}

/** Mock admin account. Real hashing/rate limiting must live on the server. */
export interface AdminAccount {
  identifier: string;
  passwordHash: string;
  salt: string;
}

export type RestockStatus = "restocked" | "not_restocked" | null;

/** Customer request to restock an out-of-stock product. */
export interface RestockRequest {
  id: ID;
  productId: ID;
  /** Snapshot of the product name at request time. */
  productName: string;
  customerName: string;
  phone: string;
  email: string | null;
  status: RestockStatus;
  createdAt: ISODate;
  updatedAt: ISODate;
}

export interface Database {
  version: number;
  products: Product[];
  collections: Collection[];
  productCollections: ProductCollection[];
  orders: Order[];
  banners: BannerMessage[];
  restockRequests: RestockRequest[];
  offers: Offer[];
  settings: Settings;
  homepage: HomepageConfig;
  policies: PoliciesConfig;
  about: AboutConfig;
  admin: AdminAccount;
  orderSequence: number;
}

/* ------------------------------------------------------------------ */
/* Cart (browser only)                                                 */
/* ------------------------------------------------------------------ */

export interface CartLine {
  productId: ID;
  size: VariantSize;
  quantity: number;
}
