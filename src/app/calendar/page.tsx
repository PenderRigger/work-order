"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { api } from "@/lib/client";

type CalendarInfo = {
  feedUrl: string;
  webcalUrl: string;
  publicFeedUrl: string;
  token: string;
  publicFeed: boolean;
  googleEmail: string;
  appleId: string;
  googleConnected: boolean;
  googleClientConfigured: boolean;
  jobs: Array<{ id: number; wo_number: string; title: string; scheduled_date: string | null; due_date: string | null; customer_name: string }>;
};

export default function CalendarPage() {
  const [info, setInfo] = useState<CalendarInfo | null>(null);
  const [copied, setCopied] = useState(false);
  const [message, setMessage] = useState("");
  const [settings, setSettings] = useState({ google_email: "", apple_id: "", google_client_id: "", google_client_secret: "", google_calendar_id: "primary" });

  async function load() {
    const data = await api<CalendarInfo>("/api/calendar-info");
    setInfo(data);
    const saved = await api<Record<string, string>>("/api/settings");
    setSettings({
      google_email: saved.google_email || "",
      apple_id: saved.apple_id || "",
      google_client_id: saved.google_client_id || "",
      google_client_secret: saved.google_client_secret || "",
      google_calendar_id: saved.google_calendar_id || "primary",
    });
  }

  useEffect(() => {
    load().catch((err) => setMessage(err.message));
    const params = new URLSearchParams(window.location.search);
    if (params.get("google") === "connected") setMessage("Google Calendar connected.");
    if (params.get("google") === "error") setMessage("Google Calendar connection failed.");
  }, []);

  if (!info) return <p>Loading calendar sync…</p>;

  return (
    <>
      <div className="topbar">
        <div>
          <h2>Calendar & Account Sync</h2>
          <p className="muted">Subscribe Apple Calendar and Google Calendar to the live work-order feed.</p>
        </div>
      </div>
      {message ? <p>{message}</p> : null}
      <div className="split">
        <div className="card">
          <h3>Live .ics subscription</h3>
          <p>This feed stays updated as scheduled and due dates change.</p>
          <div className="field">
            <label>Subscription URL</label>
            <input readOnly value={typeof window !== "undefined" ? `${window.location.origin}/api/calendar.ics?token=${info.token}` : info.feedUrl} />
          </div>
          <div className="row">
            <button
              className="btn gold"
              type="button"
              onClick={async () => {
                await navigator.clipboard.writeText(`${window.location.origin}/api/calendar.ics?token=${info.token}`);
                setCopied(true);
              }}
            >
              {copied ? "Copied" : "Copy URL"}
            </button>
            <a className="btn ghost" href={`${typeof window !== "undefined" ? window.location.origin.replace(/^http/, "webcal") : ""}/api/calendar.ics?token=${info.token}`}>Open in Apple Calendar</a>
            <a className="btn ghost" href={`/api/calendar.ics?token=${info.token}`}>Open feed</a>
          </div>
          <h3>Apple Calendar on iPhone / Mac</h3>
          <ol>
            <li>Copy the subscription URL.</li>
            <li>On iPhone, open Settings → Calendar → Accounts → Add Account → Other → Add Subscribed Calendar.</li>
            <li>Paste the URL. On Mac, open Calendar → File → New Calendar Subscription.</li>
          </ol>
          <h3>Google Calendar</h3>
          <ol>
            <li>Open Google Calendar on the web.</li>
            <li>Next to Other calendars, choose From URL.</li>
            <li>Paste the subscription URL and add the calendar.</li>
          </ol>
          <h3>Scheduled jobs on the feed</h3>
          {info.jobs.map((job) => (
            <Link key={job.id} href={`/work-orders/${job.id}`} className="job-card">
              <strong>{job.scheduled_date || job.due_date}</strong> · {job.wo_number} {job.title}
              <div className="muted">{job.customer_name}</div>
            </Link>
          ))}
        </div>
        <form
          className="card"
          onSubmit={async (e) => {
            e.preventDefault();
            await api("/api/settings", { method: "PATCH", body: JSON.stringify(settings) });
            setMessage("Account settings saved.");
            await load();
          }}
        >
          <h3>Email & calendar accounts</h3>
          <div className="field"><label>Google account email</label><input value={settings.google_email} onChange={(e) => setSettings({ ...settings, google_email: e.target.value })} /></div>
          <div className="field"><label>Apple ID</label><input value={settings.apple_id} onChange={(e) => setSettings({ ...settings, apple_id: e.target.value })} /></div>
          <div className="field"><label>Google OAuth client ID</label><input value={settings.google_client_id} onChange={(e) => setSettings({ ...settings, google_client_id: e.target.value })} /></div>
          <div className="field"><label>Google OAuth client secret</label><input value={settings.google_client_secret} onChange={(e) => setSettings({ ...settings, google_client_secret: e.target.value })} /></div>
          <div className="field"><label>Google calendar ID</label><input value={settings.google_calendar_id} onChange={(e) => setSettings({ ...settings, google_calendar_id: e.target.value })} /></div>
          <p className="muted">ICS subscription works immediately. Direct Google Calendar push needs a Google Cloud OAuth client with redirect URI `/api/google/callback`.</p>
          <div className="row">
            <button className="btn" type="submit">Save accounts</button>
            {info.googleClientConfigured ? <a className="btn gold" href="/api/google/connect">Connect Google Calendar</a> : null}
            {info.googleConnected ? (
              <button
                className="btn gold"
                type="button"
                onClick={async () => {
                  const result = await api<{ synced: number; total: number }>("/api/google/sync", { method: "POST" });
                  setMessage(`Synced ${result.synced} of ${result.total} jobs to Google Calendar.`);
                }}
              >
                Sync jobs to Google
              </button>
            ) : null}
          </div>
          {settings.google_email ? (
            <p style={{ marginTop: 12 }}>
              <a className="btn ghost" href={`https://mail.google.com/mail/?authuser=${encodeURIComponent(settings.google_email)}`} target="_blank">Open Gmail</a>
            </p>
          ) : null}
        </form>
      </div>
    </>
  );
}
