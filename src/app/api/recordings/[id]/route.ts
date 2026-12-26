import { badRequest, json, notFound, parseId, readJson } from "@/lib/api";
import {
  archiveRecording,
  assignRecording,
  deleteRecording,
  getRecording,
  unarchiveRecording,
  updateRecording,
} from "@/lib/recordings";

export const runtime = "nodejs";

export async function GET(_: Request, { params }: { params: Promise<{ id: string }> }) {
  const id = parseId((await params).id);
  if (!id) return badRequest("Invalid recording");
  const recording = getRecording(id);
  return recording ? json(recording) : notFound("Recording not found");
}

export async function PATCH(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const id = parseId((await params).id);
  if (!id) return badRequest("Invalid recording");
  if (!getRecording(id)) return notFound("Recording not found");
  const body = await readJson<{
    action?: string;
    customerId?: number | null;
    workOrderId?: number | null;
    title?: string;
    transcript?: string | null;
    summary?: string | null;
    actionItems?: unknown;
    action_items?: unknown;
  }>(request);

  try {
    if (body.action === "assign") {
      if (!body.customerId) return badRequest("Customer is required");
      return json(assignRecording(id, Number(body.customerId), body.workOrderId ? Number(body.workOrderId) : null));
    }
    if (body.action === "archive") return json(archiveRecording(id));
    if (body.action === "unarchive") return json(unarchiveRecording(id));
    return json(
      updateRecording(id, {
        title: body.title,
        transcript: body.transcript,
        summary: body.summary,
        action_items: body.actionItems !== undefined ? body.actionItems : body.action_items,
      })
    );
  } catch (err) {
    return badRequest(err instanceof Error ? err.message : "Could not update recording");
  }
}

export async function DELETE(_: Request, { params }: { params: Promise<{ id: string }> }) {
  const id = parseId((await params).id);
  if (!id) return badRequest("Invalid recording");
  if (!deleteRecording(id)) return notFound("Recording not found");
  return json({ ok: true });
}
