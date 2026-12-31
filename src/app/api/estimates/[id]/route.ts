import { badRequest, json, notFound, parseId, readJson } from "@/lib/api";
import { deleteWorkOrder, getJobOfKind, updateWorkOrder } from "@/lib/queries";

export const runtime = "nodejs";

export async function GET(_: Request, { params }: { params: Promise<{ id: string }> }) {
  const id = parseId((await params).id);
  if (!id) return badRequest("Invalid estimate");
  const job = getJobOfKind(id, "estimate");
  return job ? json(job) : notFound("Estimate not found");
}

export async function PATCH(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const id = parseId((await params).id);
  if (!id) return badRequest("Invalid estimate");
  if (!getJobOfKind(id, "estimate")) return notFound("Estimate not found");
  const body = await readJson<Record<string, unknown>>(request);
  const rest = { ...body };
  delete rest.status_id;
  const job = updateWorkOrder(id, rest);
  return job ? json(job) : notFound("Estimate not found");
}

export async function DELETE(_: Request, { params }: { params: Promise<{ id: string }> }) {
  const id = parseId((await params).id);
  if (!id) return badRequest("Invalid estimate");
  if (!getJobOfKind(id, "estimate")) return notFound("Estimate not found");
  deleteWorkOrder(id);
  return json({ ok: true });
}
