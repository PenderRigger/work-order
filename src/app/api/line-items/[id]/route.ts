import { badRequest, json, notFound, parseId, readJson } from "@/lib/api";
import { deleteLineItem, updateLineItem } from "@/lib/queries";

export const runtime = "nodejs";

export async function PATCH(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const id = parseId((await params).id);
  if (!id) return badRequest("Invalid line item");
  const body = await readJson<Record<string, unknown>>(request);
  const job = updateLineItem(id, body);
  return job ? json(job) : notFound("Line item not found");
}

export async function DELETE(_: Request, { params }: { params: Promise<{ id: string }> }) {
  const id = parseId((await params).id);
  if (!id) return badRequest("Invalid line item");
  const job = deleteLineItem(id);
  return job ? json(job) : notFound("Line item not found");
}
