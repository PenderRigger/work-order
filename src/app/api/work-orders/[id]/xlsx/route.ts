import { NextResponse } from "next/server";
import { badRequest, notFound, parseId } from "@/lib/api";
import { buildWorkOrderWorkbook, workbookBuffer } from "@/lib/excel";
import { getWorkOrder } from "@/lib/queries";

export const runtime = "nodejs";

export async function GET(_: Request, { params }: { params: Promise<{ id: string }> }) {
  const id = parseId((await params).id);
  if (!id) return badRequest("Invalid work order");
  const job = getWorkOrder(id);
  if (!job) return notFound("Work order not found");
  const workbook = await buildWorkOrderWorkbook(id);
  if (!workbook) return notFound("Work order not found");
  const buffer = await workbookBuffer(workbook);
  return new NextResponse(buffer, {
    headers: {
      "Content-Type": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      "Content-Disposition": `attachment; filename="${job.wo_number}.xlsx"`,
    },
  });
}
