import { badRequest, json, notFound, parseId, readJson } from "@/lib/api";
import { deleteBoat, updateBoat } from "@/lib/queries";

export const runtime = "nodejs";

export async function PATCH(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const id = parseId((await params).id);
  if (!id) return badRequest("Invalid boat");
  const body = await readJson<{ name?: string; type?: string; location?: string; notes?: string }>(request);
  const boat = updateBoat(id, body);
  return boat ? json(boat) : notFound("Boat not found");
}

export async function DELETE(_: Request, { params }: { params: Promise<{ id: string }> }) {
  const id = parseId((await params).id);
  if (!id) return badRequest("Invalid boat");
  deleteBoat(id);
  return json({ ok: true });
}
