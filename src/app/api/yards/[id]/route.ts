import { badRequest, json, notFound, parseId, readJson } from "@/lib/api";
import { deleteYard, getYard, updateYard } from "@/lib/queries";

export const runtime = "nodejs";

export async function GET(_: Request, { params }: { params: Promise<{ id: string }> }) {
  const id = parseId((await params).id);
  if (!id) return badRequest("Invalid yard");
  const yard = getYard(id);
  return yard ? json(yard) : notFound("Yard not found");
}

export async function PATCH(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const id = parseId((await params).id);
  if (!id) return badRequest("Invalid yard");
  const body = await readJson<Record<string, unknown>>(request);
  const yard = updateYard(id, body);
  return yard ? json(yard) : notFound("Yard not found");
}

export async function DELETE(_: Request, { params }: { params: Promise<{ id: string }> }) {
  const id = parseId((await params).id);
  if (!id) return badRequest("Invalid yard");
  if (!getYard(id)) return notFound("Yard not found");
  deleteYard(id);
  return json({ ok: true });
}
