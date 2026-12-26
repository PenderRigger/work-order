import { badRequest, json, readJson } from "@/lib/api";
import { createCustomer, listCustomers } from "@/lib/queries";
import { assignRecording, getRecording } from "@/lib/recordings";

export const runtime = "nodejs";

export async function GET(request: Request) {
  const { searchParams } = new URL(request.url);
  return json(listCustomers(searchParams.get("q") || ""));
}

export async function POST(request: Request) {
  const body = await readJson<{
    name?: string;
    email?: string;
    phone?: string;
    notes?: string;
    recordingId?: number | string | null;
    recording_id?: number | string | null;
  }>(request);
  if (!body.name?.trim()) return badRequest("Customer name is required");
  const recordingIdRaw = body.recordingId ?? body.recording_id;
  const recordingId =
    recordingIdRaw === undefined || recordingIdRaw === null || recordingIdRaw === ""
      ? null
      : Number(recordingIdRaw);
  if (recordingId !== null && (!Number.isInteger(recordingId) || recordingId <= 0)) {
    return badRequest("Invalid recording");
  }
  if (recordingId) {
    const recording = getRecording(recordingId);
    if (!recording) return badRequest("Recording not found");
    if (recording.status !== "unassigned" || recording.customer_id) {
      return badRequest("Only an unassigned recording can be linked while creating a customer");
    }
  }
  const customer = createCustomer({ ...body, name: body.name });
  if (recordingId && customer) {
    assignRecording(recordingId, customer.id);
  }
  return json(customer, 201);
}
