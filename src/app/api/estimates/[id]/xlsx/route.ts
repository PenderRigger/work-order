import { NextResponse } from "next/server";
import { badRequest, notFound, parseId } from "@/lib/api";
import { buildWorkOrderWorkbook, workbookBuffer } from "@/lib/excel";
import { getJobOfKind } from "@/lib/queries";

export const runtime = "nodejs";

export async function GET(_: Request, { params }: { params: Promise<{ id: string }> }) {
  const id = parseId((await params).id);
  if (!id) return badRequest("Invalid estimate");
  const job = getJobOfKind(id, "estimate");
  if (!job) return notFound("Estimate not found");
  const workbook = await buildWorkOrderWorkbook(id);
  if (!workbook) return notFound("Estimate not found");
  const buffer = await workbookBuffer(workbook);
  return new NextResponse(buffer, {
    headers: {
      "Content-Type": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      "Content-Disposition": `attachment; filename="${job.wo_number}.xlsx"`,
    },
  });
}
