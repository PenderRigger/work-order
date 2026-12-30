import { badRequest, json, readJson } from "@/lib/api";
import { getDb } from "@/lib/db";
import {
  createCustomer,
  getCustomer,
  getCustomerIdByCreateRequest,
  listCustomers,
  rememberCustomerCreateRequest,
} from "@/lib/queries";
import { assignRecording, getRecording } from "@/lib/recordings";

export const runtime = "nodejs";

function cleanRequestId(value: unknown) {
  if (typeof value !== "string") return null;
  const requestId = value.trim();
  return requestId && requestId.length <= 80 ? requestId : null;
}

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
    address?: string;
    recordingId?: number | string | null;
    recording_id?: number | string | null;
    clientRequestId?: string | null;
    client_request_id?: string | null;
  }>(request);
  if (!body.name?.trim()) return badRequest("Customer name is required");
  const requestId = cleanRequestId(body.clientRequestId ?? body.client_request_id);
  const recordingIdRaw = body.recordingId ?? body.recording_id;
  const recordingId =
    recordingIdRaw === undefined || recordingIdRaw === null || recordingIdRaw === ""
      ? null
      : Number(recordingIdRaw);
  if (recordingId !== null && (!Number.isInteger(recordingId) || recordingId <= 0)) {
    return badRequest("Invalid recording");
  }

  try {
    const customer = getDb().transaction(() => {
      if (requestId) {
        const existingId = getCustomerIdByCreateRequest(requestId);
        if (existingId) {
          const existing = getCustomer(existingId);
          if (existing) {
            if (recordingId) {
              const recording = getRecording(recordingId);
              if (recording && recording.status === "unassigned" && !recording.customer_id) {
                assignRecording(recordingId, existing.id);
              }
            }
            return existing;
          }
        }
      }
      if (recordingId) {
        const recording = getRecording(recordingId);
        if (!recording) throw new Error("Recording not found");
        if (recording.status !== "unassigned" || recording.customer_id) {
          throw new Error("Only an unassigned recording can be linked while creating a customer");
        }
      }
      const created = createCustomer({ ...body, name: body.name! });
      if (!created) throw new Error("Could not save customer");
      if (recordingId) assignRecording(recordingId, created.id);
      if (requestId) rememberCustomerCreateRequest(requestId, created.id);
      return created;
    })();
    return json(customer, 201);
  } catch (err) {
    return badRequest(err instanceof Error ? err.message : "Could not save customer");
  }
}
