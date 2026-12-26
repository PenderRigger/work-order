"use client";

import type { RecordingDetail } from "@/lib/types";

export function recordingAudioSrc(recording: Pick<RecordingDetail, "id" | "audio_filename" | "audio_url">) {
  if (recording.audio_filename) return `/api/recordings/${recording.id}/audio`;
  return recording.audio_url || "";
}

export function RecordingAudio({ recording }: { recording: RecordingDetail }) {
  const src = recordingAudioSrc(recording);
  if (!src) return null;
  return (
    <audio className="recording-audio" controls preload="metadata" playsInline src={src}>
      Your browser cannot play this recording.
    </audio>
  );
}
