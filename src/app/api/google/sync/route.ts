import { json } from "@/lib/api";
import { syncJobsToGoogleCalendar } from "@/lib/google-calendar";

export const runtime = "nodejs";

export async function POST() {
  try {
    return json(await syncJobsToGoogleCalendar());
  } catch (error) {
    return json({ error: error instanceof Error ? error.message : "Google sync failed" }, 400);
  }
}
