import { NextResponse } from "next/server";
import { getAdminSession } from "@/lib/auth";
import { updateRestockRequestStatus } from "@/lib/db";
import type { RestockStatus } from "@/types/store";

const ALLOWED_STATUSES: RestockStatus[] = [
  null,
  "restocked",
  "not_restocked",
];

export async function PATCH(
  req: Request,
  context: { params: Promise<{ id: string }> }
) {
  const session = await getAdminSession();
  if (!session) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const { id } = await context.params;

  let body: { status?: RestockStatus };
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON" }, { status: 400 });
  }

  if (
    !("status" in body) ||
    !ALLOWED_STATUSES.includes(body.status ?? null)
  ) {
    return NextResponse.json(
      { error: "Status must be null, restocked, or not_restocked." },
      { status: 400 }
    );
  }

  const request = await updateRestockRequestStatus(
    id,
    body.status ?? null,
    new Date().toISOString()
  );

  if (!request) {
    return NextResponse.json(
      { error: "Restock request not found." },
      { status: 404 }
    );
  }

  return NextResponse.json({ request });
}
