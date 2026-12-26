import { badRequest, json, parseId, readJson } from "@/lib/api";
import { addLabor } from "@/lib/queries";

export const runtime = "nodejs";

export async function POST(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const id = parseId((await params).id);
  if (!id) return badRequest("Invalid work order");
  const body = await readJson<{
    date?: string;
    hours?: number;
    hourly_rate?: number;
    notes?: string;
    started_at?: string | null;
    ended_at?: string | null;
  }>(request);
  if (!body.hours || Number(body.hours) <= 0) return badRequest("Hours are required");
  return json(addLabor(id, { ...body, hours: Number(body.hours) }), 201);
}
