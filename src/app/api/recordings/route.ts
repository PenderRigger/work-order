import { json } from "@/lib/api";
import { createFromPayload, readRecordingPayload } from "@/lib/recording-request";
import { countUnassignedRecordings, listRecordings } from "@/lib/recordings";
import type { RecordingStatus } from "@/lib/types";

export const runtime = "nodejs";

const STATUSES = new Set(["unassigned", "assigned", "archived"]);

export async function GET(request: Request) {
  const { searchParams } = new URL(request.url);
  const statusParam = searchParams.get("status") || "";
  const status = STATUSES.has(statusParam) ? (statusParam as RecordingStatus) : "";
  const customerId = searchParams.get("customerId");
  const workOrderId = searchParams.get("workOrderId");
  return json({
    recordings: listRecordings({
      status,
      customerId: customerId ? Number(customerId) : undefined,
      workOrderId: workOrderId ? Number(workOrderId) : undefined,
    }),
    unassignedCount: countUnassignedRecordings(),
  });
}

export async function POST(request: Request) {
  const payload = await readRecordingPayload(request);
  if (!payload.ok) return payload.error;
  const created = createFromPayload(payload.input, payload.pendingAudio, payload.hasFile, "manual");
  if (!created.ok) return created.error;
  return json(created.recording, created.duplicate ? 200 : 201);
}
