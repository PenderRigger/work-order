import { badRequest, json, readJson } from "@/lib/api";
import { createCustomer, listCustomers } from "@/lib/queries";

export const runtime = "nodejs";

export async function GET(request: Request) {
  const { searchParams } = new URL(request.url);
  return json(listCustomers(searchParams.get("q") || ""));
}

export async function POST(request: Request) {
  const body = await readJson<{ name?: string; email?: string; phone?: string; notes?: string }>(request);
  if (!body.name?.trim()) return badRequest("Customer name is required");
  return json(createCustomer({ ...body, name: body.name }), 201);
}
