import { badRequest, json, notFound, parseId, readJson } from "@/lib/api";
import { updateCatalogItem } from "@/lib/queries";

export const runtime = "nodejs";

export async function PATCH(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const id = parseId((await params).id);
  if (!id) return badRequest("Invalid catalog item");
  const body = await readJson<Record<string, unknown>>(request);
  const item = updateCatalogItem(id, body);
  return item ? json(item) : notFound("Catalog item not found");
}
