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
      "The Aventus decant smells exactly like my retail bottle, and the atomizer sprays like a dream. Ordered on Friday and it reached Dhanmondi the next afternoon.",
    active: true,
  },
  {
    id: "testimonial-nusrat-jahan",
    name: "Nusrat Jahan",
    photo: null,
    comment:
      "Baccarat Rouge 540 has been my signature for years. Atelier's 10 ml is the first decant that kept the full projection and that gorgeous saffron opening.",
    active: true,
  },
  {
    id: "testimonial-mahmudul-hasan",
    name: "Mahmudul Hasan",
    photo: null,
    comment:
      "I was nervous about blind-buying oud online, but the 5 ml sampler let me live with it for a week. Genuine juice, beautiful glass, and no leaks in transit.",
    active: true,
  },
  {
    id: "testimonial-sadia-afrin",
    name: "Sadia Afrin",
    photo: null,
    comment:
      "Beautifully packed, sealed, and clearly labelled. The Delina Exclusif decant lasted me a full month of daily wear. Already planning my next order.",
    active: true,
  },
  {
    id: "testimonial-farhan-chowdhury",
    name: "Farhan Chowdhury",
    photo: null,
    comment:
      "Finally a local store that treats decants like luxury products. Fast concierge replies, honest advice on performance, and cash on delivery made it effortless.",
    active: true,
  },
  {
    id: "testimonial-maliha-rahman",
    name: "Maliha Rahman",
    photo: null,
    comment:
      "Ordered three 5 ml decants to compare before committing to a full bottle. Each one arrived sealed and labelled with the batch date. This is how decanting should be done.",
    active: true,
  },
];
