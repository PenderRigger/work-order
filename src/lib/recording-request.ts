import { badRequest } from "./api";
import {
  RECORDING_MAX_BYTES,
  createRecording,
  isAllowedAudio,
  parseRecordingFields,
  recordingHasContent,
  saveRecordingAudio,
  type RecordingInput,
} from "./recordings";

export async function readRecordingPayload(request: Request) {
  const contentType = request.headers.get("content-type") || "";
  if (contentType.includes("multipart/form-data")) {
    const form = await request.formData();
    const file = form.get("audio") || form.get("file");
    const input = parseRecordingFields(form);
    if (file instanceof File && file.size > 0) {
      if (!isAllowedAudio(file)) {
        return { ok: false as const, error: badRequest("Upload an audio file such as mp3, m4a, wav, or webm") };
      }
      if (file.size > RECORDING_MAX_BYTES) {
        return { ok: false as const, error: badRequest("Audio file is larger than 100 MB") };
      }
      const bytes = Buffer.from(await file.arrayBuffer());
      return { ok: true as const, input, audio: saveRecordingAudio(file, bytes), hasFile: true };
    }
    return { ok: true as const, input, audio: null, hasFile: false };
  }

  const body = (await request.json()) as Record<string, unknown>;
  return { ok: true as const, input: parseRecordingFields(body), audio: null, hasFile: false };
}

export function createFromPayload(
  input: RecordingInput,
  audio: { audio_filename: string; audio_mime: string | null } | null,
  hasFile: boolean,
  defaultSource: string
) {
  if (!recordingHasContent(input, hasFile)) {
    return { ok: false as const, error: badRequest("Provide an audio file, transcript, summary, or title") };
  }
  try {
    const result = createRecording({ ...input, source: input.source || defaultSource }, audio);
    return { ok: true as const, ...result };
  } catch (err) {
    return { ok: false as const, error: badRequest(err instanceof Error ? err.message : "Could not save recording") };
  }
}
