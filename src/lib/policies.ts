import type { PoliciesConfig } from "@/types/store";

/**
 * Template copy for the policies page. Admins can replace any section from
 * /admin/policies; these values are used for fresh databases (and as a fallback
 * for databases created before policies existed).
 *
 * Formatting supported by the public page:
 *   - Blank line separates paragraphs.
 *   - "## Heading" starts a subheading.
 *   - "- Item" starts a bulleted list.
 */
export const DEFAULT_POLICIES: PoliciesConfig = {
  privacyPolicy: `Atelier respects your privacy and collects only the information needed to prepare, deliver, and support your fragrance order.

## Information we collect
- Contact details you provide at checkout: name, phone number, email address, and delivery address.
- Order information such as products, decant sizes, payment method, and order history.
- Messages you choose to send us on WhatsApp, email, or social media.

## How we use your information
- To confirm orders, hand-decant your fragrances, and arrange delivery through our courier partners.
- To verify manual bKash payments and process refunds where applicable.
- To answer questions, resolve delivery issues, and improve our service.

## Sharing
We do not sell or rent your personal data. We share only what is necessary with delivery partners and payment providers to complete your order, or where required by Bangladeshi law.

## Payment data
We never receive or store full card numbers. For manual bKash payments, only the transaction ID and sender number you submit are kept for verification.

## Retention and your rights
Order records are retained for accounting and after-sales support. You may ask us to correct or delete your personal data by contacting the Atelier concierge; some records may be kept where the law requires it.

## Cookies and analytics
Our website uses essential cookies to keep your shopping bag and session working. Any aggregated analytics we use does not identify you personally.

## Contact
For privacy questions, reach the Atelier concierge using the phone number or email address in the footer.`,

  termsOfService: `By placing an order with Atelier you agree to these terms. Please read them before checking out.

## Products and decants
Atelier sells authentic designer and niche fragrances hand-decanted to order into 5 ml, 10 ml, 15 ml, and 30 ml atomizers. Bottles, caps, and packaging may differ from the original retail presentation. Product photography is indicative; slight colour and label variations can occur between batches.

## Pricing and payment
All prices are listed in Bangladeshi Taka (BDT) and may change without notice. We accept Cash on Delivery and manual bKash. Orders are confirmed only after our team verifies the order by phone or message.

## Order acceptance
We may decline or cancel an order if an item is unavailable, delivery details cannot be verified, a price was displayed incorrectly, or we suspect fraudulent activity. If payment was already made, it will be refunded in full.

## Delivery
Delivery timelines are estimates and depend on your area and courier operations. Risk passes to you on delivery to the address you provided. Please inspect your parcel on arrival.

## Acceptable use
You agree not to misuse this website, submit false orders, or attempt to disrupt our service. Content on this site, including photography and text, belongs to Atelier and may not be reused without permission.

## Limitation of liability
To the extent permitted by law, Atelier is not liable for indirect or consequential loss arising from the use of our products or website. Fragrance preferences and skin reactions vary; please patch-test unfamiliar scents.

## Governing law
These terms are governed by the laws of Bangladesh, and any dispute will be subject to the courts of Dhaka.

## Changes
We may update these terms from time to time. The version published on this page applies to orders placed after it goes live.`,

  returnsRefunds: `Because fragrance decants are hygiene-sensitive, we can only accept returns in limited circumstances. Your statutory rights are not affected.

## Eligible returns
- The wrong product or decant size was delivered.
- The item arrived damaged, leaking, or with a broken atomizer.
- The item is confirmed by our team to be defective.

## Reporting a problem
Contact the Atelier concierge within 48 hours of delivery with your order number, photographs, and a short unboxing video where possible. Items reported after this window may not be eligible.

## What we cannot accept
- Opened, used, or partially sprayed decants.
- Change-of-mind returns on fragrance, for hygiene and safety reasons.
- Items damaged after delivery or stored in direct sunlight or heat.

## Exchanges
Where stock allows, we will replace an eligible item with the same product and size. If a replacement is unavailable, a refund will be offered.

## Refunds
Approved refunds are issued to the original payment method (bKash or bank transfer) within 5–7 business days of approval. Delivery charges are refunded only when the error was ours.

## Cancellations
You may cancel an order before it is dispatched by contacting the concierge. Once handed to the courier, the return conditions above apply.`,
};

export type PolicyKey = keyof PoliciesConfig;

export const POLICY_SECTIONS: {
  key: PolicyKey;
  id: string;
  title: string;
}[] = [
  { key: "returnsRefunds", id: "returns-refunds", title: "Returns & Refunds" },
  { key: "privacyPolicy", id: "privacy-policy", title: "Privacy Policy" },
  { key: "termsOfService", id: "terms-of-service", title: "Terms of Service" },
];

export type PolicyBlock =
  | { type: "heading"; text: string }
  | { type: "paragraph"; text: string }
  | { type: "list"; items: string[] };

/** Converts the plain-text policy body into renderable blocks. */
export function parsePolicyText(text: string): PolicyBlock[] {
  const blocks: PolicyBlock[] = [];
  let paragraph: string[] = [];
  let list: string[] = [];

  const flushParagraph = () => {
    if (paragraph.length > 0) {
      blocks.push({ type: "paragraph", text: paragraph.join(" ") });
      paragraph = [];
    }
  };

  const flushList = () => {
    if (list.length > 0) {
      blocks.push({ type: "list", items: list });
      list = [];
    }
  };

  for (const rawLine of text.split(/\r?\n/)) {
    const line = rawLine.trim();

    if (!line) {
      flushParagraph();
      flushList();
      continue;
    }

    if (line.startsWith("## ")) {
      flushParagraph();
      flushList();
      blocks.push({ type: "heading", text: line.slice(3).trim() });
      continue;
    }

    if (line.startsWith("- ")) {
      flushParagraph();
      list.push(line.slice(2).trim());
      continue;
    }

    flushList();
    paragraph.push(line);
  }

  flushParagraph();
  flushList();

  return blocks;
}
