import { badRequest, json, notFound, parseId, readJson } from "@/lib/api";
import { deleteCustomer, getCustomer, updateCustomer } from "@/lib/queries";

export const runtime = "nodejs";

export async function GET(_: Request, { params }: { params: Promise<{ id: string }> }) {
  const id = parseId((await params).id);
  if (!id) return badRequest("Invalid customer");
  const customer = getCustomer(id);
  return customer ? json(customer) : notFound("Customer not found");
}

export async function PATCH(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const id = parseId((await params).id);
  if (!id) return badRequest("Invalid customer");
  const body = await readJson<{ name?: string; email?: string; phone?: string; address?: string; notes?: string }>(request);
  const customer = updateCustomer(id, body);
  return customer ? json(customer) : notFound("Customer not found");
}

export async function DELETE(_: Request, { params }: { params: Promise<{ id: string }> }) {
  const id = parseId((await params).id);
  if (!id) return badRequest("Invalid customer");
  deleteCustomer(id);
  return json({ ok: true });
}
