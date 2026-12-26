import { json, readJson } from "@/lib/api";
import { getSettings, setSetting } from "@/lib/db";

export const runtime = "nodejs";

const ALLOWED = [
  "company_name",
  "company_owner",
  "company_phone",
  "company_email",
  "company_address",
  "shop_location",
  "local_radius_miles",
  "default_hourly_rate",
  "default_tax_rate",
  "default_markup_percent",
  "google_email",
  "apple_id",
  "calendar_feed_public",
  "google_client_id",
  "google_client_secret",
  "google_calendar_id",
];

export async function GET() {
  const settings = getSettings();
  const safe = { ...settings };
  delete safe.bot_import_token;
  return json({
    ...safe,
    google_client_secret: settings.google_client_secret ? "********" : "",
    google_connected: Boolean(settings.google_refresh_token),
  });
}

export async function PATCH(request: Request) {
  const body = await readJson<Record<string, string>>(request);
  for (const key of ALLOWED) {
    if (body[key] === undefined) continue;
    if (key === "google_client_secret" && body[key] === "********") continue;
    setSetting(key, String(body[key] ?? ""));
  }
  if (body.shop_location !== undefined || body.company_address !== undefined) {
    setSetting("shop_geocoded_for", "");
  }
  return GET();
}
