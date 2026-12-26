import { badRequest, json, notFound, parseId, readJson } from "@/lib/api";
import { deleteLabor, updateLabor } from "@/lib/queries";

export const runtime = "nodejs";

export async function PATCH(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const id = parseId((await params).id);
  if (!id) return badRequest("Invalid labor entry");
  const body = await readJson<Record<string, unknown>>(request);
  const job = updateLabor(id, body);
  return job ? json(job) : notFound("Labor entry not found");
}

export async function DELETE(_: Request, { params }: { params: Promise<{ id: string }> }) {
  const id = parseId((await params).id);
  if (!id) return badRequest("Invalid labor entry");
  const job = deleteLabor(id);
  return job ? json(job) : notFound("Labor entry not found");
}
