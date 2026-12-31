import { z } from "zod";
import { validateBDPhone } from "@/lib/utils";

export const checkoutFormSchema = z
  .object({
    fullName: z
      .string()
      .transform((s) => s.trim())
      .pipe(
        z
          .string()
          .min(1, "Full name is required.")
          .min(2, "Full name must be at least 2 characters.")
          .max(100, "Full name must be 100 characters or fewer.")
      ),
    phone: z
      .string()
      .transform((s) => s.trim())
      .refine((s) => s.length > 0, "Phone number is required.")
      .refine(
        validateBDPhone,
        "Enter a valid Bangladesh phone number (e.g. 017XXXXXXXX or +88017XXXXXXXX)."
      ),
    email: z
      .string()
      .transform((s) => s.trim())
      .refine(
        (s) => s === "" || /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(s),
        "Please enter a valid email address."
      )
      .refine(
        (s) => s.length <= 250,
        "Email must be 250 characters or fewer."
      ),
    areaDistrict: z
      .string()
      .transform((s) => s.trim())
      .pipe(
        z
          .string()
          .min(1, "Area / District is required.")
          .min(2, "Please enter your area or district.")
          .max(100, "Area / district must be 100 characters or fewer.")
      ),
    address: z
      .string()
      .transform((s) => s.trim())
      .pipe(
        z
          .string()
          .min(1, "Delivery address is required.")
          .min(6, "Please provide your full delivery address.")
          .max(500, "Delivery address must be 500 characters or fewer.")
      ),
    note: z
      .string()
      .transform((s) => s.trim())
      .pipe(z.string().max(1000, "Note must be 1,000 characters or fewer."))
      .optional()
      .default(""),
    deliveryArea: z.enum(["inside_dhaka", "outside_dhaka"]),
    paymentMethod: z.enum(["cod", "bkash"]),
    bkashSenderNumber: z
      .string()
      .transform((s) => s.trim())
      .refine(
        (s) => s.length <= 30,
        "bKash sender number must be 30 characters or fewer."
      )
      .optional()
      .default(""),
    bkashTxnId: z
      .string()
      .transform((s) => s.trim().toUpperCase())
      .refine(
        (s) => s.length <= 30,
        "bKash Transaction ID must be 30 characters or fewer."
      )
      .optional()
      .default(""),
  })
  .superRefine((data, ctx) => {
    if (data.paymentMethod === "bkash") {
      if (!data.bkashSenderNumber) {
        ctx.addIssue({
          code: "custom",
          path: ["bkashSenderNumber"],
          message: "bKash sender phone number is required.",
        });
      } else if (!validateBDPhone(data.bkashSenderNumber)) {
        ctx.addIssue({
          code: "custom",
          path: ["bkashSenderNumber"],
          message:
            "Enter a valid Bangladesh bKash number (e.g. 017XXXXXXXX or +88017XXXXXXXX).",
        });
      }

      if (!data.bkashTxnId) {
        ctx.addIssue({
          code: "custom",
          path: ["bkashTxnId"],
          message: "bKash Transaction ID (TrxID) is required.",
        });
      } else if (!/^[A-Z0-9]{6,20}$/.test(data.bkashTxnId)) {
        ctx.addIssue({
          code: "custom",
          path: ["bkashTxnId"],
          message:
            "TrxID must be 6–20 alphanumeric characters (e.g. BKX9A42LM1).",
        });
      }
    }
  });

export type CheckoutFormValues = z.input<typeof checkoutFormSchema>;
export type CheckoutValidatedValues = z.output<typeof checkoutFormSchema>;
