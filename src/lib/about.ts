import type { AboutConfig } from "@/types/store";

/**
 * Template copy for the about page. Admins can replace it from /admin/about;
 * these values are used for fresh databases (and as a fallback for databases
 * created before the about page became editable).
 */
export const DEFAULT_ABOUT: AboutConfig = {
  heroEyebrow: "Our Studio",
  heroHeadline: "Thoughtfully Designed Everyday Goods.",
  heroIntro:
    "Atelier brings together considered essentials made with honest materials and lasting utility for modern spaces.",
  storyHeadline: "Small-Batch Craft. Lasting Utility.",
  storyBody:
    "Every Atelier piece is produced in small batches using carefully sourced materials and time-tested techniques. We focus on clean proportions, durable finishes, and objects made to be used every day.",
  imageSrc: "/images/collections/exclusive.webp",
  pillars: [
    {
      title: "Considered Materials",
      description:
        "Sourced for durability, texture, and everyday performance.",
    },
    {
      title: "Flexible Options",
      description:
        "Available across sizes and finishes to suit your space.",
    },
    {
      title: "Built to Last",
      description: "Quality-checked construction and protective packaging.",
    },
  ],
  ctaText: "Explore Our Collection",
  ctaLink: "/shop",
};
