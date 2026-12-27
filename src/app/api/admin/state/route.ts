import { NextResponse } from "next/server";
import { getAdminSession } from "@/lib/auth";
import { readDb } from "@/lib/db";

export const dynamic = "force-dynamic";

export async function GET() {
  const session = await getAdminSession();
  if (!session) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const db = await readDb();
  const unseenOrders = db.orders.filter((o) => !o.seenByAdmin).length;
  const unseenRestockRequests = db.restockRequests.filter(
    (request) => request.status === null
  ).length;

  return NextResponse.json(
    {
      products: db.products,
      collections: [...db.collections].sort((a, b) => a.sortOrder - b.sortOrder),
      productCollections: db.productCollections,
      orders: [...db.orders].sort((a, b) =>
        b.createdAt.localeCompare(a.createdAt)
      ),
      banners: [...db.banners].sort((a, b) => a.sortOrder - b.sortOrder),
      restockRequests: db.restockRequests,
      offers: [...db.offers].sort((a, b) => a.sortOrder - b.sortOrder),
      settings: db.settings,
      homepage: db.homepage,
      policies: db.policies,
      about: db.about,
      unseenOrders,
      unseenRestockRequests,
      adminIdentifier: db.admin.identifier,
    },
    { headers: { "Cache-Control": "no-store" } }
  );
}
