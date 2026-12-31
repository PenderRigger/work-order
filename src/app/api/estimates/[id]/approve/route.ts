import { badRequest, json, notFound, parseId } from "@/lib/api";
import { convertEstimateToWorkOrder, getJobOfKind } from "@/lib/queries";

export const runtime = "nodejs";

export async function POST(_: Request, { params }: { params: Promise<{ id: string }> }) {
  const id = parseId((await params).id);
  if (!id) return badRequest("Invalid estimate");
  if (!getJobOfKind(id, "estimate")) return notFound("Estimate not found");
  const workOrder = convertEstimateToWorkOrder(id);
  return workOrder ? json(workOrder) : notFound("Estimate not found");
}
