import { json, readJson } from "@/lib/api";
import { getDb } from "@/lib/db";
import { clearSampleData, restoreSampleData } from "@/lib/seed";

export const runtime = "nodejs";

export async function POST(request: Request) {
  const body = await readJson<{ action?: string }>(request);
  const db = getDb();
  if (body.action === "clear") {
    clearSampleData(db);
    return json({ ok: true, action: "clear" });
  }
  restoreSampleData(db);
  return json({ ok: true, action: "restore" });
}
