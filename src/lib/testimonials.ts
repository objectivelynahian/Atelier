import type { Testimonial } from "@/types/store";

/**
 * Starter testimonials for fresh databases, and fallback content for
 * databases created before the homepage carousel became editable.
 * Admins can add, edit, hide, reorder, or remove these from
 * Admin → Testimonials.
 */
export const DEFAULT_TESTIMONIALS: Testimonial[] = [
  {
    id: "testimonial-tanvir-ahmed",
    name: "Tanvir Ahmed",
    photo: null,
    comment:
      "The ceramic vessel looks exactly like the photos, and the glaze feels beautifully finished. Ordered on Friday and it arrived two days later.",
    active: true,
  },
  {
    id: "testimonial-nusrat-jahan",
    name: "Nusrat Jahan",
    photo: null,
    comment:
      "The glass carafe has become a daily fixture in our kitchen. The team's attention to detail and packaging made the whole order effortless.",
    active: true,
  },
  {
    id: "testimonial-mahmudul-hasan",
    name: "Mahmudul Hasan",
    photo: null,
    comment:
      "I was nervous about ordering online, but the size options and clear product photos made it easy. Everything arrived sealed and well protected.",
    active: true,
  },
  {
    id: "testimonial-sadia-afrin",
    name: "Sadia Afrin",
    photo: null,
    comment:
      "Beautifully packed and clearly labelled. The linen throw feels substantial and has held up perfectly after several washes. Already planning my next order.",
    active: true,
  },
  {
    id: "testimonial-farhan-chowdhury",
    name: "Farhan Chowdhury",
    photo: null,
    comment:
      "Finally a local store that treats everyday objects like considered design pieces. Fast replies, helpful advice, and cash on delivery made it effortless.",
    active: true,
  },
  {
    id: "testimonial-maliha-rahman",
    name: "Maliha Rahman",
    photo: null,
    comment:
      "Ordered three pieces to compare finishes before settling on one. Each arrived carefully packed and exactly as described. This is how online shopping should be done.",
    active: true,
  },
];
