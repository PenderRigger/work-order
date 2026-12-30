import { badRequest, json, readJson } from "@/lib/api";
import { createYard, listYards } from "@/lib/queries";

export const runtime = "nodejs";

export async function GET() {
  return json(listYards());
}

export async function POST(request: Request) {
  const body = await readJson<{
    name?: string;
    kind?: string;
    address?: string;
    phone?: string;
    email?: string;
    website?: string;
    poc_name?: string;
    poc_role?: string;
    poc_phone?: string;
    poc_email?: string;
    notes?: string;
  }>(request);
  if (!body.name?.trim()) return badRequest("Yard or marina name is required");
  return json(createYard({ ...body, name: body.name }), 201);
}
