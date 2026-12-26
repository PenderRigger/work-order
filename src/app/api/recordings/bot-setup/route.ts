import { randomBytes } from "crypto";
import { json } from "@/lib/api";
import { getBotImportToken } from "@/lib/bot-auth";
import { setSetting } from "@/lib/db";

export const runtime = "nodejs";

function setupPayload(request: Request) {
  const origin = new URL(request.url).origin;
  const token = getBotImportToken();
  const endpoint = `${origin}/api/recordings/import`;
  return {
    endpoint,
    token,
    envTokenConfigured: Boolean(process.env.BOT_IMPORT_TOKEN?.trim()),
    exampleJson: {
      title: "Customer call",
      transcript: "Jake, the furling line is slipping again.",
      summary: "Follow up on furling line.",
      actionItems: ["Inspect the furling line", "Call the customer with a repair estimate"],
      recordedAt: new Date().toISOString(),
      durationSeconds: 94,
      source: "pocket-ai",
      externalId: "pocket-123",
    },
    exampleCurl: `curl -X POST ${endpoint} \\\n  -H "Authorization: Bearer ${token}" \\\n  -H "Content-Type: application/json" \\\n  -d '{"title":"Customer call","transcript":"Furling line is slipping.","summary":"Follow up on furling line.","actionItems":["Inspect the furling line","Send a repair estimate"],"source":"bot","externalId":"rec-1"}'`,
  };
}

export async function GET(request: Request) {
  return json(setupPayload(request));
}

export async function POST(request: Request) {
  setSetting("bot_import_token", randomBytes(24).toString("hex"));
  return json(setupPayload(request));
}
