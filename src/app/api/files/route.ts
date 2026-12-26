import { randomUUID } from "crypto";
import fs from "fs";
import path from "path";
import { badRequest, json } from "@/lib/api";
import { insertFile, listFiles } from "@/lib/queries";
import { UPLOADS_DIR, ensureDataDirs } from "@/lib/paths";

export const runtime = "nodejs";

export async function GET(request: Request) {
  const { searchParams } = new URL(request.url);
  return json(
    listFiles({
      customerId: searchParams.get("customerId") ? Number(searchParams.get("customerId")) : undefined,
      boatId: searchParams.get("boatId") ? Number(searchParams.get("boatId")) : undefined,
      workOrderId: searchParams.get("workOrderId") ? Number(searchParams.get("workOrderId")) : undefined,
    })
  );
}

export async function POST(request: Request) {
  ensureDataDirs();
  const form = await request.formData();
  const file = form.get("file");
  if (!(file instanceof File)) return badRequest("File is required");
  const bytes = Buffer.from(await file.arrayBuffer());
  if (bytes.length > 25 * 1024 * 1024) return badRequest("File is larger than 25 MB");
  const stored = `${randomUUID()}-${file.name.replace(/[^a-zA-Z0-9._-]/g, "_")}`;
  fs.writeFileSync(path.join(UPLOADS_DIR, stored), bytes);
  const record = insertFile({
    customer_id: form.get("customerId") ? Number(form.get("customerId")) : null,
    boat_id: form.get("boatId") ? Number(form.get("boatId")) : null,
    work_order_id: form.get("workOrderId") ? Number(form.get("workOrderId")) : null,
    stored_name: stored,
    original_name: file.name,
    mime_type: file.type || null,
    size: bytes.length,
  });
  return json(record, 201);
}
