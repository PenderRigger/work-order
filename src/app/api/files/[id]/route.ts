import fs from "fs";
import path from "path";
import { NextResponse } from "next/server";
import { badRequest, json, notFound, parseId } from "@/lib/api";
import { deleteFileRecord, getFile, storedFileRefCount } from "@/lib/queries";
import { UPLOADS_DIR } from "@/lib/paths";

export const runtime = "nodejs";

export async function GET(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const id = parseId((await params).id);
  if (!id) return badRequest("Invalid file");
  const file = getFile(id);
  if (!file) return notFound("File not found");
  const filePath = path.join(UPLOADS_DIR, file.stored_name);
  if (!fs.existsSync(filePath)) return notFound("File missing on disk");
  const data = fs.readFileSync(filePath);
  const download = new URL(request.url).searchParams.get("download") === "1";
  return new NextResponse(data, {
    headers: {
      "Content-Type": file.mime_type || "application/octet-stream",
      "Content-Disposition": `${download ? "attachment" : "inline"}; filename="${file.original_name.replace(/"/g, "")}"`,
    },
  });
}

export async function DELETE(_: Request, { params }: { params: Promise<{ id: string }> }) {
  const id = parseId((await params).id);
  if (!id) return badRequest("Invalid file");
  const file = getFile(id);
  if (!file) return notFound("File not found");
  deleteFileRecord(id);
  if (storedFileRefCount(file.stored_name) === 0) {
    const filePath = path.join(UPLOADS_DIR, file.stored_name);
    if (fs.existsSync(filePath)) fs.unlinkSync(filePath);
  }
  return json({ ok: true });
}
