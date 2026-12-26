import { json } from "@/lib/api";
import { countUnassignedRecordings, listRecentCustomers, listRecordings } from "@/lib/recordings";

export const runtime = "nodejs";

export async function GET() {
  return json({
    unassignedCount: countUnassignedRecordings(),
    recordings: listRecordings({ status: "unassigned" }),
    recentCustomers: listRecentCustomers(8),
  });
}
