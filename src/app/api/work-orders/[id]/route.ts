import { badRequest, json, notFound, parseId, readJson } from "@/lib/api";
import { convertEstimateToWorkOrder, deleteWorkOrder, getJobOfKind, statusIdBySlug, updateWorkOrder } from "@/lib/queries";

export const runtime = "nodejs";

export async function GET(_: Request, { params }: { params: Promise<{ id: string }> }) {
  const id = parseId((await params).id);
  if (!id) return badRequest("Invalid work order");
  const job = getJobOfKind(id, "work_order");
  return job ? json(job) : notFound("Work order not found");
}

export async function PATCH(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const id = parseId((await params).id);
  if (!id) return badRequest("Invalid work order");
  const current = getJobOfKind(id, "work_order");
  if (!current) {
    const estimate = getJobOfKind(id, "estimate");
    if (!estimate) return notFound("Work order not found");
    const body = await readJson<Record<string, unknown>>(request);
    const openId = statusIdBySlug("open");
    if (body.status_id && Number(body.status_id) === openId) {
      const converted = convertEstimateToWorkOrder(id);
      return converted ? json(converted) : notFound("Estimate not found");
    }
    return badRequest("Estimates stay in Estimate Sent until they are approved");
  }
  const body = await readJson<Record<string, unknown>>(request);
  const job = updateWorkOrder(id, body);
  return job ? json(job) : notFound("Work order not found");
}

export async function DELETE(_: Request, { params }: { params: Promise<{ id: string }> }) {
  const id = parseId((await params).id);
  if (!id) return badRequest("Invalid work order");
  if (!getJobOfKind(id, "work_order")) return notFound("Work order not found");
  deleteWorkOrder(id);
  return json({ ok: true });
}
