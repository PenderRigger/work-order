import { getSetting, setSetting } from "./db";
import { calendarJobs } from "./queries";
import { workOrderEventDates } from "./ics";

const TOKEN_URL = "https://oauth2.googleapis.com/token";
const AUTH_URL = "https://accounts.google.com/o/oauth2/v2/auth";
const CAL_SCOPE = "https://www.googleapis.com/auth/calendar.events";

export function googleAuthUrl(origin: string) {
  const clientId = getSetting("google_client_id");
  const params = new URLSearchParams({
    client_id: clientId,
    redirect_uri: `${origin}/api/google/callback`,
    response_type: "code",
    access_type: "offline",
    prompt: "consent",
    scope: CAL_SCOPE,
  });
  return `${AUTH_URL}?${params.toString()}`;
}

export async function exchangeGoogleCode(origin: string, code: string) {
  const body = new URLSearchParams({
    code,
    client_id: getSetting("google_client_id"),
    client_secret: getSetting("google_client_secret"),
    redirect_uri: `${origin}/api/google/callback`,
    grant_type: "authorization_code",
  });
  const response = await fetch(TOKEN_URL, {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body,
  });
  const data = (await response.json()) as { refresh_token?: string; access_token?: string; error?: string };
  if (!response.ok) throw new Error(data.error || "Google token exchange failed");
  if (data.refresh_token) setSetting("google_refresh_token", data.refresh_token);
  return data;
}

async function googleAccessToken() {
  const refresh = getSetting("google_refresh_token");
  if (!refresh) throw new Error("Google Calendar is not connected");
  const body = new URLSearchParams({
    refresh_token: refresh,
    client_id: getSetting("google_client_id"),
    client_secret: getSetting("google_client_secret"),
    grant_type: "refresh_token",
  });
  const response = await fetch(TOKEN_URL, {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body,
  });
  const data = (await response.json()) as { access_token?: string; error?: string };
  if (!response.ok || !data.access_token) throw new Error(data.error || "Could not refresh Google token");
  return data.access_token;
}

export async function syncJobsToGoogleCalendar() {
  const access = await googleAccessToken();
  const calendarId = encodeURIComponent(getSetting("google_calendar_id", "primary") || "primary");
  const jobs = calendarJobs();
  let synced = 0;
  for (const job of jobs) {
    const { start, end } = workOrderEventDates(job);
    const eventId = `pss${job.wo_number.replace(/[^a-zA-Z0-9]/g, "").toLowerCase()}`;
    const payload = {
      summary: `${job.wo_number} · ${job.title}`,
      location: job.location || job.boat_location || "",
      description: [`Customer: ${job.customer_name}`, job.boat_name ? `Boat: ${job.boat_name}` : "", `Status: ${job.status_name}`, job.scope || ""]
        .filter(Boolean)
        .join("\n"),
      start: { date: start },
      end: { date: end },
    };
    const url = `https://www.googleapis.com/calendar/v3/calendars/${calendarId}/events/${eventId}`;
    const existing = await fetch(url, { headers: { Authorization: `Bearer ${access}` } });
    const method = existing.ok ? "PUT" : "POST";
    const target =
      method === "PUT"
        ? url
        : `https://www.googleapis.com/calendar/v3/calendars/${calendarId}/events`;
    const response = await fetch(target, {
      method,
      headers: {
        Authorization: `Bearer ${access}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify(method === "POST" ? { ...payload, id: eventId } : payload),
    });
    if (response.ok) synced += 1;
  }
  return { synced, total: jobs.length };
}
