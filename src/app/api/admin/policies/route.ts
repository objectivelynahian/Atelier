import { NextResponse } from "next/server";
import { getAdminSession } from "@/lib/auth";
import { mutateDb } from "@/lib/db";
import type { PoliciesConfig } from "@/types/store";

const MAX_POLICY_LENGTH = 60_000;
const POLICY_KEYS: (keyof PoliciesConfig)[] = [
  "privacyPolicy",
  "termsOfService",
  "returnsRefunds",
];

export async function PUT(req: Request) {
  const session = await getAdminSession();
  if (!session) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  let body: Partial<PoliciesConfig>;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON" }, { status: 400 });
  }

  for (const key of POLICY_KEYS) {
    const value = body[key];
    if (value === undefined) continue;
    if (typeof value !== "string") {
      return NextResponse.json(
        { error: `${key} must be a string.` },
        { status: 400 }
      );
    }
    if (value.length > MAX_POLICY_LENGTH) {
      return NextResponse.json(
        { error: `${key} is too long (max ${MAX_POLICY_LENGTH} characters).` },
        { status: 400 }
      );
    }
  }

  const policies = await mutateDb((db) => {
    if (body.privacyPolicy !== undefined) {
      db.policies.privacyPolicy = body.privacyPolicy;
    }
    if (body.termsOfService !== undefined) {
      db.policies.termsOfService = body.termsOfService;
    }
    if (body.returnsRefunds !== undefined) {
      db.policies.returnsRefunds = body.returnsRefunds;
    }
    return db.policies;
  });

  return NextResponse.json({ policies });
}
