import { badRequest } from "./api";
import {
  RECORDING_MAX_BYTES,
  createRecording,
  deleteRecordingAudioFile,
  isAllowedAudio,
  parseRecordingFields,
  recordingHasContent,
  saveRecordingAudio,
  type RecordingInput,
} from "./recordings";

type PendingAudio = { name: string; type: string; bytes: Buffer };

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
      return {
        ok: true as const,
        input,
        pendingAudio: { name: file.name, type: file.type, bytes } satisfies PendingAudio,
        hasFile: true,
      };
    }
    return { ok: true as const, input, pendingAudio: null, hasFile: false };
  }

  const body = (await request.json()) as Record<string, unknown>;
  return { ok: true as const, input: parseRecordingFields(body), pendingAudio: null, hasFile: false };
}

export function createFromPayload(
  input: RecordingInput,
  pendingAudio: PendingAudio | null,
  hasFile: boolean,
  defaultSource: string
) {
  if (!recordingHasContent(input, hasFile)) {
    return { ok: false as const, error: badRequest("Provide an audio file, transcript, summary, or title") };
  }
  const audio = pendingAudio ? saveRecordingAudio(pendingAudio, pendingAudio.bytes) : null;
  try {
    const result = createRecording({ ...input, source: input.source || defaultSource }, audio);
    if (result.duplicate && result.unusedAudio) {
      deleteRecordingAudioFile(result.unusedAudio);
    }
    return { ok: true as const, recording: result.recording, duplicate: result.duplicate };
  } catch (err) {
    deleteRecordingAudioFile(audio?.audio_filename);
    return { ok: false as const, error: badRequest(err instanceof Error ? err.message : "Could not save recording") };
  }
}
