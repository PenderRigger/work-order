import { json } from "@/lib/api";
import { getSettings } from "@/lib/db";
import { calendarJobs } from "@/lib/queries";

export const runtime = "nodejs";

export async function GET(request: Request) {
  const settings = getSettings();
  const origin = new URL(request.url).origin;
  const token = settings.calendar_token;
  const feedPath = `/api/calendar.ics?token=${token}`;
  return json({
    origin,
    feedUrl: `${origin}${feedPath}`,
    webcalUrl: `${origin.replace(/^http/, "webcal")}${feedPath}`,
    publicFeedUrl: `${origin}/api/calendar.ics`,
    token,
    publicFeed: settings.calendar_feed_public === "1",
    googleEmail: settings.google_email,
    appleId: settings.apple_id,
    googleConnected: Boolean(settings.google_refresh_token),
    googleClientConfigured: Boolean(settings.google_client_id && settings.google_client_secret),
    jobs: calendarJobs(),
  });
}
