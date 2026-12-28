import { afterAll, beforeAll, describe, expect, test } from "bun:test";
import fs from "node:fs/promises";
import path from "node:path";
import { checkoutFormSchema } from "@/lib/checkoutValidation";
import { createPublicOrder, OrderValidationError } from "@/lib/orderService";
import {
  MAX_ITEM_QUANTITY,
  sanitizeQuantity,
  validateBDPhone,
} from "@/lib/utils";

const DB_PATH = path.resolve(process.cwd(), "data", "seed-db.json");

describe("Checkout Validation (Zod)", () => {
  test("rejects empty and whitespace-only required fields", () => {
    const res = checkoutFormSchema.safeParse({
      fullName: "   ",
      phone: "  ",
      email: "",
      areaDistrict: " ",
      address: "     ",
      note: "",
      deliveryArea: "inside_dhaka",
      paymentMethod: "cod",
    });

    expect(res.success).toBe(false);
    if (!res.success) {
      const paths = res.error.issues.map((i) => i.path[0]);
      expect(paths).toContain("fullName");
      expect(paths).toContain("phone");
      expect(paths).toContain("areaDistrict");
      expect(paths).toContain("address");
    }
  });

  test("validates Bangladesh phone numbers (01XXXXXXXXX and +880)", () => {
    expect(validateBDPhone("01712345678")).toBe(true);
    expect(validateBDPhone("+8801712345678")).toBe(true);
    expect(validateBDPhone("8801812345678")).toBe(true);
    expect(validateBDPhone("01112345678")).toBe(false);
    expect(validateBDPhone("12345")).toBe(false);
    expect(validateBDPhone("1712345678")).toBe(false);
  });

  test("validates optional email format and trims valid fields", () => {
    const validNoEmail = checkoutFormSchema.safeParse({
      fullName: "  Rafiqul Islam  ",
      phone: " +8801712345678 ",
      email: "   ",
      areaDistrict: " Banani, Dhaka ",
      address: " House 12, Road 4, Block B ",
      note: " Leave at gate ",
      deliveryArea: "inside_dhaka",
      paymentMethod: "cod",
    });
    expect(validNoEmail.success).toBe(true);
    if (validNoEmail.success) {
      expect(validNoEmail.data.fullName).toBe("Rafiqul Islam");
      expect(validNoEmail.data.areaDistrict).toBe("Banani, Dhaka");
    }

    const badEmail = checkoutFormSchema.safeParse({
      fullName: "Rafiqul Islam",
      phone: "01712345678",
      email: "not-an-email",
      areaDistrict: "Dhaka",
      address: "House 12, Road 4",
      deliveryArea: "inside_dhaka",
      paymentMethod: "cod",
    });
    expect(badEmail.success).toBe(false);
  });

  test("requires valid bKash sender and alphanumeric TrxID only when bKash is selected", () => {
    const bkashInvalid = checkoutFormSchema.safeParse({
      fullName: "Rafiqul Islam",
      phone: "01712345678",
      email: "",
      areaDistrict: "Dhaka",
      address: "House 12, Road 4",
      deliveryArea: "inside_dhaka",
      paymentMethod: "bkash",
      bkashSenderNumber: "123",
      bkashTxnId: "bad-trx!",
    });
    expect(bkashInvalid.success).toBe(false);
    if (!bkashInvalid.success) {
      const paths = bkashInvalid.error.issues.map((i) => i.path[0]);
      expect(paths).toContain("bkashSenderNumber");
      expect(paths).toContain("bkashTxnId");
    }

    const bkashValid = checkoutFormSchema.safeParse({
      fullName: "Rafiqul Islam",
      phone: "01712345678",
      email: "",
      areaDistrict: "Dhaka",
      address: "House 12, Road 4",
      deliveryArea: "inside_dhaka",
      paymentMethod: "bkash",
      bkashSenderNumber: "01812345678",
      bkashTxnId: "bkx9a42lm1",
    });
    expect(bkashValid.success).toBe(true);
    if (bkashValid.success) {
      expect(bkashValid.data.bkashTxnId).toBe("BKX9A42LM1");
    }
  });
});

describe("Quantity Sanitization", () => {
  test("caps at MAX_ITEM_QUANTITY and handles invalid inputs", () => {
    expect(sanitizeQuantity(5)).toEqual({
      quantity: 5,
      capped: false,
      valid: true,
    });
    expect(sanitizeQuantity(999)).toEqual({
      quantity: MAX_ITEM_QUANTITY,
      capped: true,
      valid: true,
    });
    expect(sanitizeQuantity("2.8")).toEqual({
      quantity: 2,
      capped: false,
      valid: true,
    });
    expect(sanitizeQuantity("0").valid).toBe(false);
    expect(sanitizeQuantity("-5").valid).toBe(false);
    expect(sanitizeQuantity("").valid).toBe(false);
    expect(sanitizeQuantity("abc").valid).toBe(false);
  });
});

describe("Order Service: Empty Cart, OOS, Price Integrity, and Idempotency", () => {
  let originalDbRaw: string | null = null;

  beforeAll(async () => {
    try {
      originalDbRaw = await fs.readFile(DB_PATH, "utf8");
    } catch {
      originalDbRaw = null;
    }
  });

  afterAll(async () => {
    if (originalDbRaw !== null) {
      await fs.writeFile(DB_PATH, originalDbRaw, "utf8");
    }
  });

  test("blocks empty cart orders", async () => {
    await expect(
      createPublicOrder({
        customerName: "Test User",
        phone: "01712345678",
        areaDistrict: "Dhaka",
        address: "House 12, Road 4",
        deliveryArea: "inside_dhaka",
        paymentMethod: "cod",
        items: [],
      })
    ).rejects.toThrow(OrderValidationError);
  });

  test("deduplicates concurrent/repeated orders sharing an idempotencyKey and caps quantity", async () => {
    const dbJson = JSON.parse(
      originalDbRaw ?? (await fs.readFile(DB_PATH, "utf8"))
    ) as {
      products: { id: string; inStock: boolean; variants: { size: 100 | 250 | 500 | 1000 }[] }[];
    };
    const inStockProduct = dbJson.products.find((p) => p.inStock);
    expect(inStockProduct).toBeDefined();

    const key = `test-idem-${Date.now()}`;
    const payload = {
      idempotencyKey: key,
      customerName: "Idempotency Tester",
      phone: "01712345678",
      email: "tester@example.com",
      areaDistrict: "Gulshan, Dhaka",
      address: "House 10, Road 5",
      deliveryArea: "inside_dhaka" as const,
      paymentMethod: "cod" as const,
      items: [
        {
          productId: inStockProduct!.id,
          size: inStockProduct!.variants[0].size,
          quantity: 99, // exceeds MAX_ITEM_QUANTITY (10)
        },
      ],
    };

    const first = await createPublicOrder(payload);
    expect(first.deduplicated).toBe(false);
    expect(first.order.items[0].quantity).toBe(MAX_ITEM_QUANTITY);

    const second = await createPublicOrder(payload);
    expect(second.deduplicated).toBe(true);
    expect(second.order.orderNumber).toBe(first.order.orderNumber);
  });
});
