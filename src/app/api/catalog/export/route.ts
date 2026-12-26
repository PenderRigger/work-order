import { NextResponse } from "next/server";
import { buildCatalogWorkbook, workbookBuffer } from "@/lib/excel";

export const runtime = "nodejs";

export async function GET() {
  const workbook = await buildCatalogWorkbook();
  const buffer = await workbookBuffer(workbook);
  return new NextResponse(buffer, {
    headers: {
      "Content-Type": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      "Content-Disposition": 'attachment; filename="penders-parts-catalog.xlsx"',
    },
  });
}
