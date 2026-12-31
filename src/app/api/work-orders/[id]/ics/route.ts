import { NextResponse } from "next/server";
import { badRequest, notFound, parseId } from "@/lib/api";
import { singleWorkOrderICS } from "@/lib/ics";
import { getJobOfKind } from "@/lib/queries";

export const runtime = "nodejs";

export async function GET(_: Request, { params }: { params: Promise<{ id: string }> }) {
  const id = parseId((await params).id);
  if (!id) return badRequest("Invalid work order");
  const job = getJobOfKind(id, "work_order");
  if (!job) return notFound("Work order not found");
  const ics = singleWorkOrderICS(job, job.customer, job.boat, job.status);
  return new NextResponse(ics, {
    headers: {
      "Content-Type": "text/calendar; charset=utf-8",
      "Content-Disposition": `attachment; filename="${job.wo_number}.ics"`,
    },
  });
}
