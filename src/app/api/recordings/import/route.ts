import { json, unauthorized } from "@/lib/api";
import { authorizeRecordingImport } from "@/lib/bot-auth";
import { createFromPayload, readRecordingPayload } from "@/lib/recording-request";

export const runtime = "nodejs";

export async function POST(request: Request) {
  if (!(await authorizeRecordingImport(request))) {
    return unauthorized("Valid bot API token or signed-in session required");
  }
  const payload = await readRecordingPayload(request);
  if (!payload.ok) return payload.error;
  const created = createFromPayload(payload.input, payload.pendingAudio, payload.hasFile, "bot");
  if (!created.ok) return created.error;
  return json(
    {
      ...created.recording,
      duplicate: created.duplicate,
    },
    created.duplicate ? 200 : 201
  );
}
