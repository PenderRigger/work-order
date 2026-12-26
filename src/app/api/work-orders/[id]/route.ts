import { badRequest, json, notFound, parseId, readJson } from "@/lib/api";
import { deleteWorkOrder, getWorkOrder, updateWorkOrder } from "@/lib/queries";

export const runtime = "nodejs";

export async function GET(_: Request, { params }: { params: Promise<{ id: string }> }) {
  const id = parseId((await params).id);
  if (!id) return badRequest("Invalid work order");
  const job = getWorkOrder(id);
  return job ? json(job) : notFound("Work order not found");
}

export async function PATCH(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const id = parseId((await params).id);
  if (!id) return badRequest("Invalid work order");
  const body = await readJson<Record<string, unknown>>(request);
  const job = updateWorkOrder(id, body);
  return job ? json(job) : notFound("Work order not found");
}

export async function DELETE(_: Request, { params }: { params: Promise<{ id: string }> }) {
  const id = parseId((await params).id);
  if (!id) return badRequest("Invalid work order");
  deleteWorkOrder(id);
  return json({ ok: true });
}
