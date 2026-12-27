import type { AboutConfig } from "@/types/store";

/**
 * Template copy for the about page. Admins can replace it from /admin/about;
 * these values are used for fresh databases (and as a fallback for databases
 * created before the about page became editable).
 */
export const DEFAULT_ABOUT: AboutConfig = {
  heroEyebrow: "Our Maison · Dhaka, Bangladesh",
  heroHeadline: "Haute Parfumerie, Made Accessible Without Compromise.",
  heroIntro:
    "Atelier was born in Dhaka with a singular belief: you should never have to blind-buy a ৳35,000 bottle just to discover how a legendary scent evolves on your skin.",
  storyHeadline: "100% Genuine Juice. Precision Hand-Poured.",
  storyBody:
    "Every decant at Atelier is drawn fresh to order from verified retail bottles sourced from authorized European and Middle Eastern distributors. We never dilute, alter, or pre-fill vials months in advance—ensuring crisp top notes and full extrait longevity.",
  imageSrc: "/images/collections/exclusive.webp",
  pillars: [
    {
      title: "Verified Authentic",
      description:
        "Batch-checked retail bottles from 10+ prestigious houses.",
    },
    {
      title: "4 Precision Sizes",
      description:
        "5 ml, 10 ml, 15 ml & 30 ml thick-walled fine-mist glass.",
    },
    {
      title: "Leak-Proof Craft",
      description: "PTFE-sealed threads and cushioned gift-ready packaging.",
    },
  ],
  ctaText: "Explore Our Collection",
  ctaLink: "/shop",
};
