import { describe, expect, test } from "bun:test";
import { checkoutFormSchema } from "@/lib/checkoutValidation";
import {
  createPublicOrder,
  generateOrderAccessToken,
  MAX_ORDER_ITEMS,
  OrderValidationError,
} from "@/lib/orderService";
import {
  MAX_ITEM_QUANTITY,
  sanitizeQuantity,
  validateBDPhone,
} from "@/lib/utils";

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

describe("Checkout field length limits", () => {
  const base = {
    fullName: "Test User",
    phone: "01712345678",
    email: "",
    areaDistrict: "Dhaka",
    address: "House 12, Road 4",
    note: "",
    deliveryArea: "inside_dhaka" as const,
    paymentMethod: "cod" as const,
    bkashSenderNumber: "",
    bkashTxnId: "",
  };

  test("accepts exact maximum lengths", () => {
    const res = checkoutFormSchema.safeParse({
      ...base,
      fullName: "a".repeat(100),
      email: `${"a".repeat(244)}@x.com`,
      areaDistrict: "b".repeat(100),
      address: "c".repeat(500),
      note: "d".repeat(1000),
      bkashTxnId: "E".repeat(30),
    });
    expect(res.success).toBe(true);
  });

  test("rejects strings over each limit", () => {
    const cases = [
      { fullName: "a".repeat(101) },
      { email: `${"a".repeat(245)}@x.com` },
      { areaDistrict: "b".repeat(101) },
      { address: "c".repeat(501) },
      { note: "d".repeat(1001) },
      { bkashTxnId: "E".repeat(31) },
    ];
    for (const patch of cases) {
      expect(checkoutFormSchema.safeParse({ ...base, ...patch }).success).toBe(
        false
      );
    }
  });
});

describe("Order Service Validation (no PostgreSQL)", () => {
  const validPayload = {
    customerName: "Test User",
    phone: "01712345678",
    email: "",
    areaDistrict: "Dhaka",
    address: "House 12, Road 4",
    deliveryArea: "inside_dhaka" as const,
    paymentMethod: "cod" as const,
    bkashSenderNumber: "",
    bkashTxnId: "",
    note: "",
    items: [{ productId: "prod-test", size: "Small", quantity: 1 }],
  };

  test("blocks empty cart orders", async () => {
    await expect(
      createPublicOrder({ ...validPayload, items: [] })
    ).rejects.toThrow(OrderValidationError);
  });

  test("caps items at 50", async () => {
    await expect(
      createPublicOrder({
        ...validPayload,
        items: Array.from({ length: MAX_ORDER_ITEMS + 1 }, () => ({
          productId: "prod-test",
          size: "Small",
          quantity: 1,
        })),
      })
    ).rejects.toThrow(OrderValidationError);
  });

  test("requires UUID idempotency keys and matching header/body", async () => {
    await expect(
      createPublicOrder({ ...validPayload, idempotencyKey: "not-a-uuid" })
    ).rejects.toThrow(OrderValidationError);
    await expect(
      createPublicOrder(
        { ...validPayload, idempotencyKey: crypto.randomUUID() },
        crypto.randomUUID()
      )
    ).rejects.toThrow(OrderValidationError);
  });

  test("derives a stable order access token from the order id", () => {
    const a = generateOrderAccessToken("ord-1");
    expect(generateOrderAccessToken("ord-1")).toBe(a);
    expect(generateOrderAccessToken("ord-2") === a).toBe(false);
  });
});
