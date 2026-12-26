import { NextResponse } from "next/server";
import { buildFullWorkbook, workbookBuffer } from "@/lib/excel";

export const runtime = "nodejs";

export async function GET() {
  const workbook = await buildFullWorkbook();
  const buffer = await workbookBuffer(workbook);
  return new NextResponse(buffer, {
    headers: {
      "Content-Type": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      "Content-Disposition": 'attachment; filename="penders-work-orders.xlsx"',
    },
  });
}
