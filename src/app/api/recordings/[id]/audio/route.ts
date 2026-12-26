import fs from "fs";
import { Readable } from "stream";
import { NextResponse } from "next/server";
import { badRequest, notFound, parseId } from "@/lib/api";
import { getRecording, recordingAudioPath, safeAudioMime } from "@/lib/recordings";

export const runtime = "nodejs";

function parseRange(header: string | null, size: number) {
  if (!header) return null;
  const match = /^bytes=(\d*)-(\d*)$/.exec(header.trim());
  if (!match || (!match[1] && !match[2]) || size <= 0) return { invalid: true as const };

  if (!match[1] && match[2]) {
    const suffix = Number(match[2]);
    if (!Number.isFinite(suffix) || suffix <= 0) return { invalid: true as const };
    const start = Math.max(size - suffix, 0);
    return { start, end: size - 1 };
  }

  const start = Number(match[1]);
  let end = match[2] ? Number(match[2]) : size - 1;
  if (!Number.isFinite(start) || !Number.isFinite(end) || start < 0 || start >= size) {
    return { invalid: true as const };
  }
  if (end >= size) end = size - 1;
  if (start > end) return { invalid: true as const };
  return { start, end };
}

function fileStream(filePath: string, start?: number, end?: number) {
  const nodeStream = createRangeStream(filePath, start, end);
  return Readable.toWeb(nodeStream) as ReadableStream;
}

function createRangeStream(filePath: string, start?: number, end?: number) {
  return fs.createReadStream(filePath, start == null ? undefined : { start, end });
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
  const mime = safeAudioMime(recording.audio_mime, recording.audio_filename);
  const range = parseRange(request.headers.get("range"), size);
  const common = {
    "Content-Type": mime,
    "Accept-Ranges": "bytes",
    "Cache-Control": "private, max-age=0, must-revalidate",
    "X-Content-Type-Options": "nosniff",
    "Content-Disposition": "inline",
  };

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
    return new NextResponse(fileStream(filePath, range.start, range.end), {
      status: 206,
      headers: {
        ...common,
        "Content-Length": String(range.end - range.start + 1),
        "Content-Range": `bytes ${range.start}-${range.end}/${size}`,
      },
    });
  }

  return new NextResponse(fileStream(filePath), {
    headers: {
      ...common,
      "Content-Length": String(size),
    },
  });
}
