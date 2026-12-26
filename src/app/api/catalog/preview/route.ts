import { badRequest, json } from "@/lib/api";
import { savePendingUpload } from "@/lib/catalog-import";

export const runtime = "nodejs";

export async function POST(request: Request) {
  const form = await request.formData();
  const file = form.get("file");
  if (!(file instanceof File)) return badRequest("Workbook file is required");
  const name = file.name.toLowerCase();
  if (!name.endsWith(".xlsx") && !name.endsWith(".xls") && !name.endsWith(".csv")) {
    return badRequest("Upload an .xlsx, .xls, or .csv file");
  }
  const buffer = Buffer.from(await file.arrayBuffer());
  try {
    return json(savePendingUpload(buffer, file.name));
  } catch (error) {
    return badRequest(error instanceof Error ? error.message : "Could not read workbook");
  }
}
