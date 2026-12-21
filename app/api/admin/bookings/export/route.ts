import { NextRequest, NextResponse } from "next/server";
import { proxyAdminDownload } from "@/lib/admin-proxy";

export const dynamic = "force-dynamic";

const DATE = /^\d{4}-\d{2}-\d{2}$/;

/** GET /api/admin/bookings/export?from=YYYY-MM-DD&to=YYYY-MM-DD&paid=1 */
export function GET(req: NextRequest) {
  const params = req.nextUrl.searchParams;
  const from = params.get("from") ?? "";
  const to = params.get("to") ?? "";
  // Only what the Go API understands is passed on, so nothing else can be
  // smuggled into the upstream path.
  if ((from && !DATE.test(from)) || (to && !DATE.test(to))) {
    return NextResponse.json({ message: "Dates must be written as YYYY-MM-DD." }, { status: 400 });
  }
  const query = new URLSearchParams();
  if (from) query.set("from", from);
  if (to) query.set("to", to);
  if (params.get("paid") === "1") query.set("paid", "1");
  const qs = query.toString();
  return proxyAdminDownload(req, `/admin/bookings/export${qs ? `?${qs}` : ""}`, "Failed to export the bookings");
}
