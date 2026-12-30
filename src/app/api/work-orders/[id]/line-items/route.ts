import { badRequest, json, parseId, readJson } from "@/lib/api";
import { addLineItem } from "@/lib/queries";

export const runtime = "nodejs";

export async function POST(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const id = parseId((await params).id);
  if (!id) return badRequest("Invalid work order");
  const body = await readJson<{
    catalog_item_id?: number | null;
    part_number?: string | null;
    description?: string;
    quantity?: number;
    unit_price?: number;
    state?: string;
  }>(request);
  const description = body.description?.trim() || body.part_number?.trim() || "";
  if (!description) return badRequest("Description is required");
  return json(addLineItem(id, { ...body, description }), 201);
}
