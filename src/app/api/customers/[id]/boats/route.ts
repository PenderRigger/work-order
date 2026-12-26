import { badRequest, json, parseId, readJson } from "@/lib/api";
import { createBoat } from "@/lib/queries";

export const runtime = "nodejs";

export async function POST(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const customerId = parseId((await params).id);
  if (!customerId) return badRequest("Invalid customer");
  const body = await readJson<{ name?: string; type?: string; location?: string; notes?: string }>(request);
  if (!body.name?.trim()) return badRequest("Boat name is required");
  return json(createBoat({ ...body, customer_id: customerId, name: body.name }), 201);
}
