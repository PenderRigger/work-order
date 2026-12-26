import fs from "fs";
import { NextResponse } from "next/server";
import { badRequest, notFound, parseId } from "@/lib/api";
import { getRecording, recordingAudioPath } from "@/lib/recordings";

export const runtime = "nodejs";

function parseRange(header: string | null, size: number) {
  if (!header) return null;
  const match = /^bytes=(\d*)-(\d*)$/.exec(header.trim());
  if (!match) return null;
  const start = match[1] ? Number(match[1]) : 0;
  const end = match[2] ? Number(match[2]) : size - 1;
  if (!Number.isFinite(start) || !Number.isFinite(end) || start < 0 || end >= size || start > end) {
    return { invalid: true as const };
  }
  return { start, end };
}

export async function GET(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const id = parseId((await params).id);
  if (!id) return badRequest("Invalid recording");
  const recording = getRecording(id);
  if (!recording) return notFound("Recording not found");
  if (!recording.audio_filename) return notFound("No audio file attached");
  const filePath = recordingAudioPath(recording.audio_filename);
  if (!fs.existsSync(filePath)) return notFound("Audio file missing on disk");

  const stat = fs.statSync(filePath);
  const size = stat.size;
  const mime = recording.audio_mime || "audio/mpeg";
  const range = parseRange(request.headers.get("range"), size);

  if (range && "invalid" in range) {
    return new NextResponse(null, {
      status: 416,
      headers: {
        "Content-Range": `bytes */${size}`,
        "Accept-Ranges": "bytes",
      },
    });
  }

  if (range) {
    const chunk = fs.readFileSync(filePath).subarray(range.start, range.end + 1);
    return new NextResponse(chunk, {
      status: 206,
      headers: {
        "Content-Type": mime,
        "Content-Length": String(chunk.length),
        "Content-Range": `bytes ${range.start}-${range.end}/${size}`,
        "Accept-Ranges": "bytes",
        "Cache-Control": "private, max-age=0, must-revalidate",
      },
    });
  }

  const data = fs.readFileSync(filePath);
  return new NextResponse(data, {
    headers: {
      "Content-Type": mime,
      "Content-Length": String(size),
      "Accept-Ranges": "bytes",
      "Cache-Control": "private, max-age=0, must-revalidate",
    },
  });
}
