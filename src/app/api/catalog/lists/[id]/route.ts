import { badRequest, json, notFound, parseId } from "@/lib/api";
import { deletePriceList } from "@/lib/catalog-import";

export const runtime = "nodejs";

export async function DELETE(_: Request, { params }: { params: Promise<{ id: string }> }) {
  const id = parseId((await params).id);
  if (!id) return badRequest("Invalid price list");
  return deletePriceList(id) ? json({ ok: true }) : notFound("Price list not found");
}
