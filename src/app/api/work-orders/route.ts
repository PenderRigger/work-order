import { badRequest, json, readJson } from "@/lib/api";
import { createWorkOrder, listWorkOrders } from "@/lib/queries";

export const runtime = "nodejs";

export async function GET(request: Request) {
  const { searchParams } = new URL(request.url);
  const statusId = searchParams.get("statusId");
  const customerId = searchParams.get("customerId");
  return json(
    listWorkOrders({
      statusId: statusId ? Number(statusId) : undefined,
      customerId: customerId ? Number(customerId) : undefined,
      search: searchParams.get("q") || "",
    })
  );
}

export async function POST(request: Request) {
  const body = await readJson<{
    customer_id?: number;
    boat_id?: number | null;
    title?: string;
    scope?: string;
    status_id?: number;
    scheduled_date?: string | null;
    due_date?: string | null;
    notes?: string;
    location?: string | null;
    yard_id?: number | null;
  }>(request);
  if (!body.customer_id) return badRequest("Customer is required");
  if (!body.title?.trim()) return badRequest("Title is required");
  return json(createWorkOrder({ ...body, customer_id: body.customer_id, title: body.title }), 201);
}
