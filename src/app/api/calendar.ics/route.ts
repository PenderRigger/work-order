import { NextResponse } from "next/server";
import { getSetting } from "@/lib/db";
import { buildICS } from "@/lib/ics";
import { calendarJobs } from "@/lib/queries";

export const runtime = "nodejs";

export async function GET(request: Request) {
  const token = new URL(request.url).searchParams.get("token");
  const expected = getSetting("calendar_token");
  const isPublic = getSetting("calendar_feed_public", "1") === "1";
  if (!isPublic && token !== expected) {
    return NextResponse.json({ error: "Calendar token required" }, { status: 401 });
  }
  if (token && expected && token !== expected) {
    return NextResponse.json({ error: "Invalid calendar token" }, { status: 401 });
  }
  const ics = buildICS(calendarJobs(), getSetting("company_name", "Penders Sailing Solutions"));
  return new NextResponse(ics, {
    headers: {
      "Content-Type": "text/calendar; charset=utf-8",
      "Content-Disposition": 'inline; filename="penders-work-orders.ics"',
      "Cache-Control": "no-store",
    },
  });
}
