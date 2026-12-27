import { hashPassword } from "@/lib/auth";
import { DEFAULT_ABOUT } from "@/lib/about";
import { getEffectivePrice, resolveOfferForProduct } from "@/lib/offers";
import { DEFAULT_POLICIES } from "@/lib/policies";
import { DEFAULT_TESTIMONIALS } from "@/lib/testimonials";
import type {
  BannerMessage,
  Collection,
  Database,
  DecantSize,
  HomepageConfig,
  Offer,
  Order,
  OrderItem,
  Product,
  ProductCollection,
  ProductVariant,
  Settings,
} from "@/types/store";

type SeedVariant = ProductVariant & {
  legacySalePrice: number | null;
  legacySaleEndDate: string | null;
};

function isLegacySaleActive(variant: SeedVariant, now = new Date()): boolean {
  const sale = variant.legacySalePrice;
  if (typeof sale !== "number" || sale <= 0 || sale >= variant.price) {
    return false;
  }
  if (variant.legacySaleEndDate) {
    const raw = variant.legacySaleEndDate.trim();
    const end =
      raw.length === 10
        ? new Date(`${raw}T23:59:59.999+06:00`)
        : new Date(raw);
    if (Number.isFinite(end.getTime()) && now.getTime() > end.getTime()) {
      return false;
    }
  }
  return true;
}

function v(
  size: DecantSize,
  price: number,
  discountPrice: number | null = null,
  discountEndDate: string | null = null,
  costRatio = 0.56
): SeedVariant {
  return {
    size,
    price,
    costPrice: Math.round((price * costRatio) / 10) * 10,
    legacySalePrice: discountPrice,
    legacySaleEndDate: discountEndDate,
  };
}

function imgs(slug: string, colMood: string): string[] {
  return [
    `/images/products/${slug}-main.webp`,
    `/images/products/${slug}-detail.webp`,
    `/images/collections/${colMood}.webp`,
  ];
}

export function createSeedDatabase(): Database {
  // PRD §3.3 & §4.4: Five collections pre-seeded at launch: Men, Women, Unisex, Summer, Winter.
  const collections: Collection[] = [
    {
      id: "col-men",
      name: "Men",
      slug: "men",
      sortOrder: 1,
      tagline: "Woody · Oud · Aromatic",
      description:
        "Commanding woods, smoked resins, and crisp barbershop aromatics hand-decanted from the world's finest houses.",
      image: "/images/collections/men.webp",
    },
    {
      id: "col-women",
      name: "Women",
      slug: "women",
      sortOrder: 2,
      tagline: "Floral · Amber · Velvet",
      description:
        "Radiant Turkish rose, spun ambergris, and warm Madagascar vanilla tailored for effortless allure.",
      image: "/images/collections/women.webp",
    },
    {
      id: "col-unisex",
      name: "Unisex",
      slug: "unisex",
      sortOrder: 3,
      tagline: "Niche · Musk · Saffron",
      description:
        "Sculptural modern compositions designed for skin chemistry rather than convention.",
      image: "/images/collections/unisex.webp",
    },
    {
      id: "col-summer",
      name: "Summer",
      slug: "summer",
      sortOrder: 4,
      tagline: "Citrus · Marine · Bergamot",
      description:
        "Sparkling Calabrian bergamot, crisp sea breeze, and transparent woods engineered to shine in Dhaka heat.",
      image: "/images/collections/summer.webp",
    },
    {
      id: "col-winter",
      name: "Winter",
      slug: "winter",
      sortOrder: 5,
      tagline: "Spiced · Amber · Gourmand",
      description:
        "Opulent cardamom, boozy vanilla, dark oud, and smoky leather crafted for cool evenings and formal gatherings.",
      image: "/images/collections/winter.webp",
    },
  ];

  const products: Product[] = [
    {
      id: "prod-creed-aventus",
      slug: "creed-aventus",
      name: "Aventus",
      brand: "Creed",
      concentration: "Eau de Parfum",
      tagline: "Smoked pineapple, birch & royal ambergris",
      description:
        "The benchmark of modern masculine luxury. Creed Aventus opens with crisp Calabrian bergamot and charred royal pineapple before settling into smoky silver birch, dry cedarwood, and luminous ambergris.",
      images: imgs("creed-aventus", "exclusive"),
      inStock: true,
      isFeatured: true,
      isBestSeller: true,
      gender: "Men",
      season: "All-Season",
      notes: {
        top: ["Calabrian Bergamot", "Royal Pineapple", "Blackcurrant", "Crisp Apple"],
        heart: ["Smoked Birch", "Moroccan Jasmine", "Patchouli", "Juniper Berries"],
        base: ["Oakmoss", "Ambergris", "Madagascar Vanilla", "Musk"],
      },
      variants: [
        v(5, 1950, 1790, "2026-12-31", 0.58),
        v(10, 3150, 2890, "2026-12-31", 0.57),
        v(15, 4600, null, null, 0.56),
        v(30, 8900, null, null, 0.55),
      ],
      createdAt: "2026-08-05T10:00:00.000Z",
      updatedAt: "2026-11-20T10:00:00.000Z",
    },
    {
      id: "prod-mfk-br540",
      slug: "baccarat-rouge-540-extrait",
      name: "Baccarat Rouge 540 Extrait",
      brand: "Maison Francis Kurkdjian",
      concentration: "Extrait de Parfum",
      tagline: "Saffron crystal, bitter almond & spun amberwood",
      description:
        "An incandescent cloud of Grandiflorum jasmine, Moroccan bitter almond, and radiant saffron suspended over warm cedarwood and airy ambergris.",
      images: imgs("baccarat-rouge-540-extrait", "exclusive"),
      inStock: true,
      isFeatured: true,
      isBestSeller: true,
      gender: "Unisex",
      season: "Winter",
      notes: {
        top: ["Bitter Almond", "Saffron"],
        heart: ["Egyptian Grandiflorum Jasmine", "Cedarwood"],
        base: ["Ambergris", "Woody Musk", "Amberwood"],
      },
      variants: [
        v(5, 2450, 2190, "2026-12-31", 0.6),
        v(10, 3950, 3590, "2026-12-31", 0.59),
        v(15, 5750, null, null, 0.58),
        v(30, 11200, null, null, 0.57),
      ],
      createdAt: "2026-08-12T10:00:00.000Z",
      updatedAt: "2026-11-20T10:00:00.000Z",
    },
    {
      id: "prod-dior-sauvage-elixir",
      slug: "dior-sauvage-elixir",
      name: "Sauvage Elixir",
      brand: "Dior",
      concentration: "Elixir",
      tagline: "Intoxicating spiced lavender & dark licorice woods",
      description:
        "A concentrated nocturnal liqueur of warm cinnamon, nutmeg, and cardamom wrapped around bespoke Nyons lavender and deep Haitian vetiver.",
      images: imgs("dior-sauvage-elixir", "men"),
      inStock: true,
      isFeatured: true,
      isBestSeller: true,
      gender: "Men",
      season: "Winter",
      notes: {
        top: ["Cinnamon", "Nutmeg", "Cardamom", "Grapefruit"],
        heart: ["Nyons Lavender"],
        base: ["Licorice", "Sandalwood", "Amber", "Haitian Vetiver"],
      },
      variants: [
        v(5, 1180, 990, "2026-12-20", 0.54),
        v(10, 1850, 1620, "2026-12-20", 0.53),
        v(15, 2680, null, null, 0.52),
        v(30, 5100, null, null, 0.52),
      ],
      createdAt: "2026-08-18T10:00:00.000Z",
      updatedAt: "2026-11-18T10:00:00.000Z",
    },
    {
      id: "prod-pdm-layton",
      slug: "parfums-de-marly-layton",
      name: "Layton",
      brand: "Parfums de Marly",
      concentration: "Eau de Parfum",
      tagline: "Spiced apple, cardamom & velvety vanilla woods",
      description:
        "Seductive and aristocratic. Layton marries crisp green apple and aromatic lavender with rich cardamom, guaiac wood, and caramelized vanilla.",
      images: imgs("parfums-de-marly-layton", "winter"),
      inStock: true,
      isFeatured: true,
      isBestSeller: true,
      gender: "Unisex",
      season: "Winter",
      notes: {
        top: ["Crisp Apple", "Lavender", "Bergamot", "Mandarin"],
        heart: ["Geranium", "Violet", "Jasmine"],
        base: ["Bourbon Vanilla", "Cardamom", "Sandalwood", "Guaiac Wood"],
      },
      variants: [
        v(5, 1380, 1190, null, 0.56),
        v(10, 2180, 1950, null, 0.55),
        v(15, 3150, null, null, 0.54),
        v(30, 6100, null, null, 0.54),
      ],
      createdAt: "2026-08-22T10:00:00.000Z",
      updatedAt: "2026-11-18T10:00:00.000Z",
    },
    {
      id: "prod-chanel-bdc-edp",
      slug: "bleu-de-chanel-edp",
      name: "Bleu de Chanel",
      brand: "Chanel",
      concentration: "Eau de Parfum",
      tagline: "Zesty grapefruit, incense & refined sandalwood",
      description:
        "Tailored sophistication in a bottle. Fresh grapefruit and mint lift into aromatic ginger and subtle temple incense before drying down into creamy New Caledonian sandalwood.",
      images: imgs("bleu-de-chanel-edp", "men"),
      inStock: true,
      isFeatured: false,
      isBestSeller: true,
      gender: "Men",
      season: "All-Season",
      notes: {
        top: ["Grapefruit", "Lemon", "Mint", "Pink Pepper"],
        heart: ["Ginger", "Nutmeg", "Jasmine"],
        base: ["Incense", "New Caledonian Sandalwood", "Cedar", "Amber"],
      },
      variants: [
        v(5, 890, null, null, 0.55),
        v(10, 1420, null, null, 0.54),
        v(15, 2050, null, null, 0.53),
        v(30, 3900, null, null, 0.52),
      ],
      createdAt: "2026-09-01T10:00:00.000Z",
      updatedAt: "2026-11-15T10:00:00.000Z",
    },
    {
      id: "prod-tom-ford-oud-wood",
      slug: "tom-ford-oud-wood",
      name: "Oud Wood",
      brand: "Tom Ford",
      concentration: "Private Blend EDP",
      tagline: "Exotic rosewood, smoky agarwood & warm tonka",
      description:
        "Rare oud reimagined with tailored Western elegance. Smoky agarwood, exotic Brazilian rosewood, and Sichuan pepper glide into creamy sandalwood, vetiver, and tonka bean.",
      images: imgs("tom-ford-oud-wood", "exclusive"),
      inStock: true,
      isFeatured: true,
      isBestSeller: false,
      gender: "Unisex",
      season: "Winter",
      notes: {
        top: ["Rosewood", "Cardamom", "Chinese Pepper"],
        heart: ["Rare Oud", "Sandalwood", "Vetiver"],
        base: ["Tonka Bean", "Vanilla", "Amber"],
      },
      variants: [
        v(5, 1790, null, null, 0.58),
        v(10, 2850, null, null, 0.57),
        v(15, 4150, null, null, 0.56),
        v(30, 7950, null, null, 0.55),
      ],
      createdAt: "2026-09-05T10:00:00.000Z",
      updatedAt: "2026-11-12T10:00:00.000Z",
    },
    {
      id: "prod-chanel-coco-mad",
      slug: "coco-mademoiselle-intense",
      name: "Coco Mademoiselle Intense",
      brand: "Chanel",
      concentration: "Eau de Parfum Intense",
      tagline: "Sicilian orange, Turkish rose & velvety patchouli",
      description:
        "A deeper, amber-drenched signature for the modern woman. Bright Sicilian citrus gives way to lush Turkish rose and jasmine over warm patchouli and tonka.",
      images: imgs("coco-mademoiselle-intense", "women"),
      inStock: true,
      isFeatured: true,
      isBestSeller: false,
      gender: "Women",
      season: "All-Season",
      notes: {
        top: ["Sicilian Orange", "Calabrian Bergamot", "Lemon"],
        heart: ["Turkish Rose", "Jasmine", "Fruity Accord"],
        base: ["Patchouli", "Tonka Bean", "Madagascar Vanilla", "White Musk"],
      },
      variants: [
        v(5, 950, 840, "2026-12-31", 0.54),
        v(10, 1520, 1360, "2026-12-31", 0.53),
        v(15, 2190, null, null, 0.53),
        v(30, 4150, null, null, 0.52),
      ],
      createdAt: "2026-09-10T10:00:00.000Z",
      updatedAt: "2026-11-10T10:00:00.000Z",
    },
    {
      id: "prod-ysl-y-edp",
      slug: "ysl-y-eau-de-parfum",
      name: "Y Eau de Parfum",
      brand: "YSL",
      concentration: "Eau de Parfum",
      tagline: "Crisp green apple, sage & clean amberwood",
      description:
        "Effortlessly magnetic and versatile for Dhaka's climate. Crisp green apple and bright ginger slice through aromatic clary sage and warm cedarwood.",
      images: imgs("ysl-y-eau-de-parfum", "summer"),
      inStock: true,
      isFeatured: false,
      isBestSeller: true,
      gender: "Men",
      season: "Summer",
      notes: {
        top: ["Crisp Apple", "Ginger", "Bergamot"],
        heart: ["Clary Sage", "Juniper Berries", "Geranium"],
        base: ["Amberwood", "Tonka Bean", "Cedar", "Vetiver"],
      },
      variants: [
        v(5, 520, 460, null, 0.52),
        v(10, 840, 760, null, 0.52),
        v(15, 1220, null, null, 0.51),
        v(30, 2350, null, null, 0.5),
      ],
      createdAt: "2026-09-18T10:00:00.000Z",
      updatedAt: "2026-11-08T10:00:00.000Z",
    },
    {
      id: "prod-armani-adg-parfum",
      slug: "acqua-di-gio-parfum",
      name: "Acqua di Giò Parfum",
      brand: "Giorgio Armani",
      concentration: "Parfum",
      tagline: "Marine breeze, rosemary & dark mineral incense",
      description:
        "The iconic Mediterranean aquatic reimagined with deeper longevity. Sparkling bergamot and cool sea spray meet aromatic rosemary and smoky olibanum incense.",
      images: imgs("acqua-di-gio-parfum", "summer"),
      inStock: true,
      isFeatured: false,
      isBestSeller: false,
      gender: "Men",
      season: "Summer",
      notes: {
        top: ["Marine Notes", "Calabrian Bergamot"],
        heart: ["Rosemary", "Clary Sage", "Bourbon Geranium"],
        base: ["Olibanum Incense", "Patchouli"],
      },
      variants: [
        v(5, 490, null, null, 0.52),
        v(10, 790, null, null, 0.51),
        v(15, 1150, null, null, 0.5),
        v(30, 2180, null, null, 0.5),
      ],
      createdAt: "2026-11-18T10:00:00.000Z",
      updatedAt: "2026-11-18T10:00:00.000Z",
    },
    {
      id: "prod-versace-eros-flame",
      slug: "versace-eros-flame",
      name: "Eros Flame",
      brand: "Versace",
      concentration: "Eau de Parfum",
      tagline: "Blood mandarin, black pepper & fiery vanilla",
      description:
        "Bold Italian warmth with electric citrus contrast. Chinotto and mandarin orange ignite against Madagascar black pepper before melting into creamy tonka and sandalwood.",
      images: imgs("versace-eros-flame", "winter"),
      inStock: true,
      isFeatured: false,
      isBestSeller: false,
      gender: "Men",
      season: "Winter",
      notes: {
        top: ["Mandarin Orange", "Black Pepper", "Chinotto", "Rosemary"],
        heart: ["Pepperwood", "Geranium", "Rose"],
        base: ["Vanilla", "Tonka Bean", "Texas Cedar", "Sandalwood"],
      },
      variants: [
        v(5, 420, 380, null, 0.5),
        v(10, 660, 590, null, 0.5),
        v(15, 950, null, null, 0.49),
        v(30, 1820, null, null, 0.48),
      ],
      createdAt: "2026-10-05T10:00:00.000Z",
      updatedAt: "2026-11-05T10:00:00.000Z",
    },
    {
      id: "prod-dior-homme-intense",
      slug: "dior-homme-intense",
      name: "Dior Homme Intense",
      brand: "Dior",
      concentration: "Eau de Parfum",
      tagline: "Powdery Tuscan iris, ambrette & Virginia cedar",
      description:
        "Black-tie elegance distilled. Velvety Tuscan iris butter and subtle pear liqueur rest atop refined Virginia cedarwood and earthy vetiver.",
      images: imgs("dior-homme-intense", "winter"),
      inStock: true,
      isFeatured: false,
      isBestSeller: false,
      gender: "Men",
      season: "Winter",
      notes: {
        top: ["Lavender"],
        heart: ["Tuscan Iris", "Ambrette Seed", "Pear"],
        base: ["Virginia Cedar", "Vetiver"],
      },
      variants: [
        v(5, 780, null, null, 0.54),
        v(10, 1250, null, null, 0.53),
        v(15, 1820, null, null, 0.52),
        v(30, 3450, null, null, 0.52),
      ],
      createdAt: "2026-10-12T10:00:00.000Z",
      updatedAt: "2026-11-02T10:00:00.000Z",
    },
    {
      id: "prod-mfk-grand-soir",
      slug: "mfk-grand-soir",
      name: "Grand Soir",
      brand: "Maison Francis Kurkdjian",
      concentration: "Eau de Parfum",
      tagline: "Liquid Parisian amber, Siam benzoin & golden vanilla",
      description:
        "Dusk over the Seine captured in molten gold. Spanish cistus labdanum, resinous Siam benzoin, and smooth vanilla wrap the skin in radiant amber warmth.",
      images: imgs("mfk-grand-soir", "exclusive"),
      inStock: true,
      isFeatured: false,
      isBestSeller: false,
      gender: "Unisex",
      season: "Winter",
      notes: {
        top: ["Spanish Cistus Labdanum", "Sweet Orange"],
        heart: ["Siam Benzoin", "Lavender"],
        base: ["Golden Amber", "Bourbon Vanilla", "Tonka Bean"],
      },
      variants: [
        v(5, 1850, null, null, 0.58),
        v(10, 2950, null, null, 0.57),
        v(15, 4300, null, null, 0.56),
        v(30, 8400, null, null, 0.56),
      ],
      createdAt: "2026-11-24T10:00:00.000Z",
      updatedAt: "2026-11-24T10:00:00.000Z",
    },
    {
      id: "prod-pdm-delina-exclusif",
      slug: "delina-exclusif",
      name: "Delina Exclusif",
      brand: "Parfums de Marly",
      concentration: "Parfum",
      tagline: "Lychee velvet, Damascena rose & smoky incense",
      description:
        "Opulent haute floral perfumery. Dewy Turkish rose and sparkling lychee are elevated by velvety vanilla, soft incense, and cashmere woods.",
      images: imgs("delina-exclusif", "women"),
      inStock: true,
      isFeatured: false,
      isBestSeller: true,
      gender: "Women",
      season: "All-Season",
      notes: {
        top: ["Lychee", "Pear", "Bergamot", "Grapefruit"],
        heart: ["Turkish Rose", "Olibanum Incense", "Vetiver"],
        base: ["Vanilla", "Musk", "Cashmere Wood"],
      },
      variants: [
        v(5, 1650, null, null, 0.57),
        v(10, 2650, null, null, 0.56),
        v(15, 3850, null, null, 0.55),
        v(30, 7400, null, null, 0.55),
      ],
      createdAt: "2026-11-22T10:00:00.000Z",
      updatedAt: "2026-11-22T10:00:00.000Z",
    },
    {
      id: "prod-ysl-libre-intense",
      slug: "ysl-libre-intense",
      name: "Libre Intense",
      brand: "YSL",
      concentration: "Eau de Parfum Intense",
      tagline: "French lavender, orange blossom & Madagascar vanilla",
      description:
        "Radiant femininity. Luminous Moroccan orange blossom and glowing orchid accord melt into warm Madagascar vanilla and French Diva lavender.",
      images: imgs("ysl-libre-intense", "women"),
      inStock: true,
      isFeatured: false,
      isBestSeller: false,
      gender: "Women",
      season: "Winter",
      notes: {
        top: ["Mandarin", "French Lavender", "Bergamot"],
        heart: ["Orange Blossom", "Jasmine Sambac", "Orchid"],
        base: ["Madagascar Vanilla", "Tonka Bean", "Ambergris", "Vetiver"],
      },
      variants: [
        v(5, 690, null, null, 0.53),
        v(10, 1120, null, null, 0.52),
        v(15, 1620, null, null, 0.52),
        v(30, 3100, null, null, 0.51),
      ],
      createdAt: "2026-11-16T10:00:00.000Z",
      updatedAt: "2026-11-16T10:00:00.000Z",
    },
    {
      id: "prod-dior-blooming",
      slug: "miss-dior-blooming-bouquet",
      name: "Miss Dior Blooming Bouquet",
      brand: "Dior",
      concentration: "Eau de Toilette",
      tagline: "Fresh peony silk, Damascus rose & clean white musk",
      description:
        "Airy, sunlit Parisian florals made for warm afternoons. Delicate pink peony, sweet pea, and Damascus rose float over whisper-soft white musk.",
      images: imgs("miss-dior-blooming-bouquet", "summer"),
      inStock: true,
      isFeatured: false,
      isBestSeller: false,
      gender: "Women",
      season: "Summer",
      notes: {
        top: ["Sweet Pea", "Bergamot"],
        heart: ["Pink Peony", "Damascus Rose"],
        base: ["White Musk"],
      },
      variants: [
        v(5, 680, 590, "2026-12-25", 0.52),
        v(10, 1080, 950, "2026-12-25", 0.52),
        v(15, 1560, null, null, 0.51),
        v(30, 2980, null, null, 0.5),
      ],
      createdAt: "2026-11-14T10:00:00.000Z",
      updatedAt: "2026-11-14T10:00:00.000Z",
    },
    {
      id: "prod-creed-git",
      slug: "creed-green-irish-tweed",
      name: "Green Irish Tweed",
      brand: "Creed",
      concentration: "Eau de Parfum",
      tagline: "Lemon verbena, violet leaf & crisp Mysore sandalwood",
      description:
        "Timeless aristocratic freshness. Dewy emerald hills, crushed violet leaf, and sparkling lemon verbena settle into Florentine iris and noble Mysore sandalwood.",
      images: imgs("creed-green-irish-tweed", "summer"),
      inStock: true,
      isFeatured: false,
      isBestSeller: false,
      gender: "Men",
      season: "Summer",
      notes: {
        top: ["Lemon Verbena", "Peppermint"],
        heart: ["Violet Leaf", "Florentine Iris"],
        base: ["Mysore Sandalwood", "Ambergris"],
      },
      variants: [
        v(5, 1650, null, null, 0.57),
        v(10, 2600, null, null, 0.56),
        v(15, 3800, null, null, 0.55),
        v(30, 7300, null, null, 0.55),
      ],
      createdAt: "2026-11-11T10:00:00.000Z",
      updatedAt: "2026-11-11T10:00:00.000Z",
    },
    {
      id: "prod-tf-lost-cherry",
      slug: "tom-ford-lost-cherry",
      name: "Lost Cherry",
      brand: "Tom Ford",
      concentration: "Private Blend EDP",
      tagline: "Black cherry liqueur, roasted tonka & bitter almond",
      description:
        "Lush, playful, and decadent. Glossy Griotte cherry liqueur and bitter almond oil deepen into Turkish rose, Peru balsam, and smoky roasted tonka.",
      images: imgs("tom-ford-lost-cherry", "women"),
      inStock: false,
      isFeatured: false,
      isBestSeller: false,
      gender: "Unisex",
      season: "Winter",
      notes: {
        top: ["Black Cherry", "Cherry Liqueur", "Bitter Almond"],
        heart: ["Griotte Syrup", "Turkish Rose", "Jasmine Sambac"],
        base: ["Peru Balsam", "Roasted Tonka", "Sandalwood", "Vetiver"],
      },
      variants: [
        v(5, 2150, null, null, 0.58),
        v(10, 3450, null, null, 0.57),
        v(15, 4980, null, null, 0.56),
        v(30, 9600, null, null, 0.55),
      ],
      createdAt: "2026-09-25T10:00:00.000Z",
      updatedAt: "2026-11-01T10:00:00.000Z",
    },
    {
      id: "prod-initio-side-effect",
      slug: "initio-side-effect",
      name: "Side Effect",
      brand: "Initio",
      concentration: "Extrait de Parfum",
      tagline: "Spiced dark rum, tobacco leaf & hypnotic cinnamon",
      description:
        "Intoxicating and daringly seductive. Aged rum, sweet tobacco leaf, and warm cinnamon bark swirl with creamy vanilla and hedione.",
      images: imgs("initio-side-effect", "winter"),
      inStock: false,
      isFeatured: false,
      isBestSeller: false,
      gender: "Unisex",
      season: "Winter",
      notes: {
        top: ["Cinnamon Bark", "Dark Rum"],
        heart: ["Tobacco Leaf", "Saffron"],
        base: ["Madagascar Vanilla", "Sandalwood", "Hedione"],
      },
      variants: [
        v(5, 1920, null, null, 0.58),
        v(10, 3080, null, null, 0.57),
        v(15, 4480, null, null, 0.56),
        v(30, 8650, null, null, 0.55),
      ],
      createdAt: "2026-09-20T10:00:00.000Z",
      updatedAt: "2026-10-28T10:00:00.000Z",
    },
  ];

  // Many-to-many ProductCollection assignments
  const collectionMap: Record<string, string[]> = {
    "prod-creed-aventus": ["col-men", "col-unisex", "col-summer"],
    "prod-mfk-br540": ["col-unisex", "col-women", "col-winter"],
    "prod-dior-sauvage-elixir": ["col-men", "col-winter"],
    "prod-pdm-layton": ["col-men", "col-unisex", "col-winter"],
    "prod-chanel-bdc-edp": ["col-men", "col-summer"],
    "prod-tom-ford-oud-wood": ["col-unisex", "col-men", "col-winter"],
    "prod-chanel-coco-mad": ["col-women", "col-winter"],
    "prod-ysl-y-edp": ["col-men", "col-summer"],
    "prod-armani-adg-parfum": ["col-men", "col-summer"],
    "prod-versace-eros-flame": ["col-men", "col-winter"],
    "prod-dior-homme-intense": ["col-men", "col-winter"],
    "prod-mfk-grand-soir": ["col-unisex", "col-winter"],
    "prod-pdm-delina-exclusif": ["col-women", "col-summer"],
    "prod-ysl-libre-intense": ["col-women", "col-winter"],
    "prod-dior-blooming": ["col-women", "col-summer"],
    "prod-creed-git": ["col-men", "col-summer"],
    "prod-tf-lost-cherry": ["col-women", "col-unisex", "col-winter"],
    "prod-initio-side-effect": ["col-unisex", "col-winter"],
  };

  const productCollections: ProductCollection[] = [];
  for (const [productId, cids] of Object.entries(collectionMap)) {
    for (const collectionId of cids) {
      productCollections.push({ productId, collectionId });
    }
  }

  // Helper to construct realistic historical orders with cost snapshots
  const pById = new Map(products.map((p) => [p.id, p]));
  let seq = 1000;

  function makeOrder(spec: {
    customerName: string;
    phone: string;
    deliveryArea: "inside_dhaka" | "outside_dhaka";
    address: string;
    note?: string;
    paymentMethod: "cod" | "bkash" | "other";
    bkashTxnId?: string;
    bkashSenderNumber?: string;
    status: Order["status"];
    paymentStatus: Order["paymentStatus"];
    source: Order["source"];
    createdBy: Order["createdBy"];
    createdAt: string;
    seenByAdmin: boolean;
    discount?: number;
    lines: { productId: string; size: DecantSize; quantity: number; customUnitPrice?: number }[];
  }): Order {
    seq += 1;
    const orderNumber = `ATL-2026-${seq}`;
    const items: OrderItem[] = spec.lines.map((line, i) => {
      const prod = pById.get(line.productId)!;
      const variant = prod.variants.find((x) => x.size === line.size)!;
      const collectionIds = productCollections
        .filter((pc) => pc.productId === prod.id)
        .map((pc) => pc.collectionId);
      const offer = resolveOfferForProduct(prod.id, collectionIds, offers);
      const defaultUnit = getEffectivePrice(variant, offer);
      const unitPrice = line.customUnitPrice ?? defaultUnit;
      return {
        id: `oi-${seq}-${i + 1}`,
        productId: prod.id,
        productName: prod.name,
        brand: prod.brand,
        image: prod.images[0] ?? null,
        size: line.size,
        listUnitPrice: variant.price,
        unitPrice,
        costPrice: variant.costPrice ?? Math.round(variant.price * 0.55),
        quantity: line.quantity,
      };
    });
    const subtotal = items.reduce((s, it) => s + it.unitPrice * it.quantity, 0);
    const discount = spec.discount ?? 0;
    const deliveryCharge = spec.deliveryArea === "inside_dhaka" ? 80 : 130;
    const total = Math.max(0, subtotal - discount + deliveryCharge);

    return {
      id: `ord-${seq}`,
      orderNumber,
      customerName: spec.customerName,
      phone: spec.phone,
      deliveryArea: spec.deliveryArea,
      address: spec.address,
      note: spec.note ?? "",
      paymentMethod: spec.paymentMethod,
      bkashTxnId: spec.bkashTxnId ?? null,
      bkashSenderNumber: spec.bkashSenderNumber ?? null,
      status: spec.status,
      paymentStatus: spec.paymentStatus,
      source: spec.source,
      createdBy: spec.createdBy,
      items,
      subtotal,
      discount,
      deliveryCharge,
      total,
      createdAt: spec.createdAt,
      updatedAt: spec.createdAt,
      seenByAdmin: spec.seenByAdmin,
      statusHistory: [{ status: spec.status, at: spec.createdAt }],
    };
  }

  // Convert the legacy seed sale prices into product-level price offers, then
  // strip the old discount fields from every variant.
  const offers: Offer[] = [];
  const seedNow = new Date();
  let offerSortOrder = 0;
  for (const product of products) {
    const seedVariants = product.variants as SeedVariant[];
    const prices = seedVariants
      .filter((variant) => isLegacySaleActive(variant, seedNow))
      .map((variant) => ({
        size: variant.size,
        price: variant.legacySalePrice as number,
      }));

    if (prices.length > 0) {
      const timestamp = seedNow.toISOString();
      offers.push({
        id: `offer-seed-${product.id}`,
        scope: "product",
        targetId: product.id,
        discountType: "price",
        percentage: null,
        prices,
        sortOrder: offerSortOrder++,
        createdAt: timestamp,
        updatedAt: timestamp,
      });
    }

    product.variants = seedVariants.map((variant) => ({
      size: variant.size,
      price: variant.price,
      costPrice: variant.costPrice,
    }));
  }

  // Realistic 4-month order history (Aug 2026 -> Nov 2026) so charts, monthly reports & revenue history shine!
  const orders: Order[] = [
    // --- AUGUST 2026 ---
    makeOrder({
      customerName: "Tanvir Ahmed",
      phone: "01711223344",
      deliveryArea: "inside_dhaka",
      address: "House 14, Road 7, Dhanmondi, Dhaka",
      paymentMethod: "cod",
      status: "delivered",
      paymentStatus: "paid",
      source: "facebook",
      createdBy: "admin",
      createdAt: "2026-08-09T11:20:00.000Z",
      seenByAdmin: true,
      lines: [
        { productId: "prod-creed-aventus", size: 10, quantity: 1 },
        { productId: "prod-ysl-y-edp", size: 10, quantity: 1 },
      ],
    }),
    makeOrder({
      customerName: "Nusrat Jahan",
      phone: "01819334455",
      deliveryArea: "inside_dhaka",
      address: "Flat 4B, House 22, Road 12, Banani, Dhaka",
      paymentMethod: "bkash",
      bkashTxnId: "BK8A21PL90",
      bkashSenderNumber: "01819334455",
      status: "delivered",
      paymentStatus: "paid",
      source: "website",
      createdBy: "customer",
      createdAt: "2026-08-17T14:40:00.000Z",
      seenByAdmin: true,
      lines: [
        { productId: "prod-mfk-br540", size: 10, quantity: 1 },
        { productId: "prod-chanel-coco-mad", size: 5, quantity: 1 },
      ],
    }),
    makeOrder({
      customerName: "Mahmudul Hasan",
      phone: "01911445566",
      deliveryArea: "outside_dhaka",
      address: "32 Agrabad C/A, Chattogram",
      paymentMethod: "bkash",
      bkashTxnId: "BK8C44RT11",
      bkashSenderNumber: "01911445566",
      status: "delivered",
      paymentStatus: "paid",
      source: "messenger",
      createdBy: "admin",
      createdAt: "2026-08-26T09:15:00.000Z",
      seenByAdmin: true,
      lines: [
        { productId: "prod-dior-sauvage-elixir", size: 15, quantity: 1 },
        { productId: "prod-chanel-bdc-edp", size: 10, quantity: 1 },
      ],
    }),

    // --- SEPTEMBER 2026 ---
    makeOrder({
      customerName: "Farhan Chowdhury",
      phone: "01715667788",
      deliveryArea: "inside_dhaka",
      address: "House 5, Road 55, Gulshan 2, Dhaka",
      paymentMethod: "bkash",
      bkashTxnId: "BK9D12QW33",
      bkashSenderNumber: "01715667788",
      status: "delivered",
      paymentStatus: "paid",
      source: "website",
      createdBy: "customer",
      createdAt: "2026-09-06T12:10:00.000Z",
      seenByAdmin: true,
      lines: [
        { productId: "prod-creed-aventus", size: 15, quantity: 1 },
        { productId: "prod-tom-ford-oud-wood", size: 10, quantity: 1 },
      ],
    }),
    makeOrder({
      customerName: "Sadia Afrin",
      phone: "01677889900",
      deliveryArea: "inside_dhaka",
      address: "Sector 7, Road 18, Uttara, Dhaka",
      paymentMethod: "cod",
      status: "delivered",
      paymentStatus: "paid",
      source: "facebook",
      createdBy: "admin",
      createdAt: "2026-09-14T16:30:00.000Z",
      seenByAdmin: true,
      lines: [
        { productId: "prod-pdm-delina-exclusif", size: 10, quantity: 1 },
        { productId: "prod-dior-blooming", size: 10, quantity: 1 },
      ],
    }),
    makeOrder({
      customerName: "Tanvir Ahmed",
      phone: "01711223344",
      deliveryArea: "inside_dhaka",
      address: "House 14, Road 7, Dhanmondi, Dhaka",
      paymentMethod: "bkash",
      bkashTxnId: "BK9E88MN21",
      bkashSenderNumber: "01711223344",
      status: "delivered",
      paymentStatus: "paid",
      source: "whatsapp",
      createdBy: "admin",
      createdAt: "2026-09-21T10:05:00.000Z",
      seenByAdmin: true,
      discount: 150,
      lines: [
        { productId: "prod-pdm-layton", size: 15, quantity: 1 },
        { productId: "prod-dior-sauvage-elixir", size: 10, quantity: 1 },
      ],
    }),
    makeOrder({
      customerName: "Imran Hossain",
      phone: "01733112299",
      deliveryArea: "outside_dhaka",
      address: "Zindabazar Main Road, Sylhet",
      paymentMethod: "cod",
      status: "cancelled",
      paymentStatus: "unpaid",
      source: "website",
      createdBy: "customer",
      createdAt: "2026-09-27T18:20:00.000Z",
      seenByAdmin: true,
      lines: [{ productId: "prod-versace-eros-flame", size: 10, quantity: 2 }],
    }),

    // --- OCTOBER 2026 ---
    makeOrder({
      customerName: "Nusrat Jahan",
      phone: "01819334455",
      deliveryArea: "inside_dhaka",
      address: "Flat 4B, House 22, Road 12, Banani, Dhaka",
      paymentMethod: "bkash",
      bkashTxnId: "BK0F99ZX44",
      bkashSenderNumber: "01819334455",
      status: "delivered",
      paymentStatus: "paid",
      source: "website",
      createdBy: "customer",
      createdAt: "2026-10-04T13:15:00.000Z",
      seenByAdmin: true,
      lines: [
        { productId: "prod-mfk-br540", size: 15, quantity: 1 },
        { productId: "prod-ysl-libre-intense", size: 10, quantity: 1 },
      ],
    }),
    makeOrder({
      customerName: "Ashraful Karim",
      phone: "01718990011",
      deliveryArea: "inside_dhaka",
      address: "House 8, Block D, Bashundhara R/A, Dhaka",
      paymentMethod: "cod",
      status: "delivered",
      paymentStatus: "paid",
      source: "messenger",
      createdBy: "admin",
      createdAt: "2026-10-11T15:00:00.000Z",
      seenByAdmin: true,
      lines: [
        { productId: "prod-creed-aventus", size: 30, quantity: 1 },
      ],
    }),
    makeOrder({
      customerName: "Zarin Tasnim",
      phone: "01922334411",
      deliveryArea: "outside_dhaka",
      address: "KDA Avenue, Sonadanga, Khulna",
      paymentMethod: "bkash",
      bkashTxnId: "BK0G77TY12",
      bkashSenderNumber: "01922334411",
      status: "delivered",
      paymentStatus: "paid",
      source: "website",
      createdBy: "customer",
      createdAt: "2026-10-16T11:45:00.000Z",
      seenByAdmin: true,
      lines: [
        { productId: "prod-chanel-coco-mad", size: 15, quantity: 1 },
        { productId: "prod-pdm-delina-exclusif", size: 5, quantity: 1 },
      ],
    }),
    makeOrder({
      customerName: "Rezaul Islam",
      phone: "01755443322",
      deliveryArea: "inside_dhaka",
      address: "Road 4, Mirpur DOHS, Dhaka",
      paymentMethod: "cod",
      status: "delivered",
      paymentStatus: "paid",
      source: "facebook",
      createdBy: "admin",
      createdAt: "2026-10-21T17:10:00.000Z",
      seenByAdmin: true,
      lines: [
        { productId: "prod-dior-homme-intense", size: 15, quantity: 1 },
        { productId: "prod-chanel-bdc-edp", size: 15, quantity: 1 },
      ],
    }),
    makeOrder({
      customerName: "Sabbir Rahman",
      phone: "01844556677",
      deliveryArea: "inside_dhaka",
      address: "House 31, Road 9, Baridhara DOHS, Dhaka",
      paymentMethod: "bkash",
      bkashTxnId: "BK0H55KL09",
      bkashSenderNumber: "01844556677",
      status: "delivered",
      paymentStatus: "paid",
      source: "website",
      createdBy: "customer",
      createdAt: "2026-10-28T09:50:00.000Z",
      seenByAdmin: true,
      lines: [
        { productId: "prod-pdm-layton", size: 10, quantity: 1 },
        { productId: "prod-dior-sauvage-elixir", size: 10, quantity: 1 },
        { productId: "prod-ysl-y-edp", size: 10, quantity: 1 },
      ],
    }),
    makeOrder({
      customerName: "Kamrul Hasan",
      phone: "01722998877",
      deliveryArea: "outside_dhaka",
      address: "Station Road, Rajshahi",
      paymentMethod: "cod",
      status: "refunded",
      paymentStatus: "paid",
      source: "phone",
      createdBy: "admin",
      createdAt: "2026-10-29T14:20:00.000Z",
      seenByAdmin: true,
      lines: [{ productId: "prod-versace-eros-flame", size: 15, quantity: 1 }],
    }),

    // --- NOVEMBER 2026 (Current Month — mix of Delivered, Confirmed, Shipped, Pending + 2 Unseen!) ---
    makeOrder({
      customerName: "Farhan Chowdhury",
      phone: "01715667788",
      deliveryArea: "inside_dhaka",
      address: "House 5, Road 55, Gulshan 2, Dhaka",
      paymentMethod: "bkash",
      bkashTxnId: "BK1A11PO88",
      bkashSenderNumber: "01715667788",
      status: "delivered",
      paymentStatus: "paid",
      source: "website",
      createdBy: "customer",
      createdAt: "2026-11-03T10:30:00.000Z",
      seenByAdmin: true,
      lines: [
        { productId: "prod-mfk-br540", size: 15, quantity: 1 },
        { productId: "prod-creed-aventus", size: 10, quantity: 1 },
      ],
    }),
    makeOrder({
      customerName: "Maliha Rahman",
      phone: "01766778899",
      deliveryArea: "inside_dhaka",
      address: "Apartment 7A, Road 23, Banani, Dhaka",
      paymentMethod: "bkash",
      bkashTxnId: "BK1B22MN77",
      bkashSenderNumber: "01766778899",
      status: "delivered",
      paymentStatus: "paid",
      source: "website",
      createdBy: "customer",
      createdAt: "2026-11-08T12:00:00.000Z",
      seenByAdmin: true,
      lines: [
        { productId: "prod-pdm-delina-exclusif", size: 15, quantity: 1 },
        { productId: "prod-chanel-coco-mad", size: 10, quantity: 1 },
      ],
    }),
    makeOrder({
      customerName: "Tanvir Ahmed",
      phone: "01711223344",
      deliveryArea: "inside_dhaka",
      address: "House 14, Road 7, Dhanmondi, Dhaka",
      paymentMethod: "cod",
      status: "delivered",
      paymentStatus: "paid",
      source: "messenger",
      createdBy: "admin",
      createdAt: "2026-11-12T15:40:00.000Z",
      seenByAdmin: true,
      discount: 200,
      lines: [
        { productId: "prod-dior-sauvage-elixir", size: 15, quantity: 1 },
        { productId: "prod-tom-ford-oud-wood", size: 10, quantity: 1 },
      ],
    }),
    makeOrder({
      customerName: "Sadia Afrin",
      phone: "01677889900",
      deliveryArea: "inside_dhaka",
      address: "Sector 7, Road 18, Uttara, Dhaka",
      paymentMethod: "bkash",
      bkashTxnId: "BK1C33LK66",
      bkashSenderNumber: "01677889900",
      status: "delivered",
      paymentStatus: "paid",
      source: "facebook",
      createdBy: "admin",
      createdAt: "2026-11-16T11:20:00.000Z",
      seenByAdmin: true,
      lines: [
        { productId: "prod-mfk-grand-soir", size: 10, quantity: 1 },
        { productId: "prod-ysl-libre-intense", size: 15, quantity: 1 },
      ],
    }),
    makeOrder({
      customerName: "Nabil Karim",
      phone: "01799887766",
      deliveryArea: "outside_dhaka",
      address: "GEC Circle, Nasirabad, Chattogram",
      paymentMethod: "bkash",
      bkashTxnId: "BK1D44JH55",
      bkashSenderNumber: "01799887766",
      status: "delivered",
      paymentStatus: "paid",
      source: "website",
      createdBy: "customer",
      createdAt: "2026-11-20T16:05:00.000Z",
      seenByAdmin: true,
      lines: [
        { productId: "prod-creed-aventus", size: 15, quantity: 1 },
        { productId: "prod-chanel-bdc-edp", size: 15, quantity: 1 },
        { productId: "prod-ysl-y-edp", size: 10, quantity: 1 },
      ],
    }),
    makeOrder({
      customerName: "Ashraful Karim",
      phone: "01718990011",
      deliveryArea: "inside_dhaka",
      address: "House 8, Block D, Bashundhara R/A, Dhaka",
      paymentMethod: "cod",
      status: "delivered",
      paymentStatus: "paid",
      source: "whatsapp",
      createdBy: "admin",
      createdAt: "2026-11-23T13:10:00.000Z",
      seenByAdmin: true,
      lines: [
        { productId: "prod-pdm-layton", size: 15, quantity: 1 },
        { productId: "prod-armani-adg-parfum", size: 15, quantity: 1 },
      ],
    }),
    makeOrder({
      customerName: "Rifat Chowdhury",
      phone: "01812345678",
      deliveryArea: "inside_dhaka",
      address: "House 19, Road 2, Niketan, Gulshan 1, Dhaka",
      paymentMethod: "cod",
      status: "shipped",
      paymentStatus: "unpaid",
      source: "website",
      createdBy: "customer",
      createdAt: "2026-11-26T10:15:00.000Z",
      seenByAdmin: true,
      lines: [
        { productId: "prod-dior-homme-intense", size: 10, quantity: 1 },
        { productId: "prod-creed-git", size: 5, quantity: 1 },
      ],
    }),
    makeOrder({
      customerName: "Tasnim Akter",
      phone: "01744556688",
      deliveryArea: "inside_dhaka",
      address: "House 11, Road 6, Lalmatia, Dhaka",
      paymentMethod: "bkash",
      bkashTxnId: "BK1E90WQ12",
      bkashSenderNumber: "01744556688",
      status: "confirmed",
      paymentStatus: "paid",
      source: "messenger",
      createdBy: "admin",
      createdAt: "2026-11-27T14:50:00.000Z",
      seenByAdmin: true,
      lines: [{ productId: "prod-dior-blooming", size: 15, quantity: 1 }],
    }),
    // 2 UNSEEN new website orders (triggers the red badge beside Orders in the admin sidebar!)
    makeOrder({
      customerName: "Ahnaf Zamil",
      phone: "01711889922",
      deliveryArea: "inside_dhaka",
      address: "House 28, Road 11, Banani, Dhaka 1213",
      note: "Please deliver after 5 PM",
      paymentMethod: "bkash",
      bkashTxnId: "BK1F77TR99",
      bkashSenderNumber: "01711889922",
      status: "pending",
      paymentStatus: "awaiting_verification",
      source: "website",
      createdBy: "customer",
      createdAt: "2026-11-29T07:45:00.000Z",
      seenByAdmin: false,
      lines: [
        { productId: "prod-creed-aventus", size: 10, quantity: 1 },
        { productId: "prod-dior-sauvage-elixir", size: 5, quantity: 1 },
      ],
    }),
    makeOrder({
      customerName: "Samira Islam",
      phone: "01912990044",
      deliveryArea: "outside_dhaka",
      address: "House 6, Amberkhana, Sylhet",
      note: "Gift wrap if possible",
      paymentMethod: "cod",
      status: "pending",
      paymentStatus: "unpaid",
      source: "website",
      createdBy: "customer",
      createdAt: "2026-11-29T08:30:00.000Z",
      seenByAdmin: false,
      lines: [
        { productId: "prod-mfk-br540", size: 5, quantity: 1 },
        { productId: "prod-pdm-delina-exclusif", size: 5, quantity: 1 },
      ],
    }),
  ];

  const banners: BannerMessage[] = [
    {
      id: "bn-1",
      text: "Authentic Luxury Decants — 5 ml, 10 ml, 15 ml & 30 ml Crystal Atomizers",
      link: "/shop",
      active: true,
      sortOrder: 1,
    },
    {
      id: "bn-2",
      text: "Inside Dhaka Delivery ৳80 · Outside Dhaka ৳130",
      link: "/checkout",
      active: true,
      sortOrder: 2,
    },
    {
      id: "bn-3",
      text: "100% Genuine Fragrances · Cash on Delivery & Manual bKash Accepted",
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
    contactEmail: "concierge@atelier.example",
    address: "House 18, Road 11, Banani, Dhaka 1213, Bangladesh",
    businessHours: "Saturday – Thursday, 10:00 AM – 9:00 PM BST",
    facebookUrl: "https://facebook.com",
    instagramUrl: "https://instagram.com",
    whatsappNumber: "+880 1711-000000",
    ribbonEnabled: true,
    ribbonBackground: "#031917",
    ribbonTextColor: "#ebd39e",
  };

  const homepage: HomepageConfig = {
    hero: {
      mediaType: "video",
      videoSrc: "/api/images/media/video/atelier-hero.mp4",
      imageSrc: "/api/images/media/video/atelier-hero-poster.webp",
      quote: "Perfume is the art that makes memory speak.",
      slides: [
        {
          headline: "Choose Your Own",
          accent: "Fragrance.",
          subtext:
            "Authentic designer and niche perfumes hand-poured in Bangladesh across 5 ml, 10 ml, 15 ml, and 30 ml crystal atomizers.",
        },
        {
          headline: "Choose to Be",
          accent: "Attractive.",
          subtext:
            "An unforgettable impression begins before a word is spoken. Discover captivating scents tailored for Dhaka heat and evening nights.",
        },
        {
          headline: "Leave a Trail",
          accent: "Unforgettable.",
          subtext:
            "From Creed Aventus to Baccarat Rouge 540 — experience haute parfumerie with Cash on Delivery & manual bKash.",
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
    featuredProductIds: [
      "prod-creed-aventus",
      "prod-mfk-br540",
      "prod-dior-sauvage-elixir",
      "prod-pdm-layton",
    ],
    manualBestSellerIds: [
      "prod-creed-aventus",
      "prod-mfk-br540",
      "prod-dior-sauvage-elixir",
      "prod-chanel-bdc-edp",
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
