"use client";

import { useEffect, useState } from "react";
import { BotImportSetup } from "@/components/BotImportSetup";
import { api } from "@/lib/client";
import type { Status } from "@/lib/types";

export default function SettingsPage() {
  const [settings, setSettings] = useState<Record<string, string>>({});
  const [statuses, setStatuses] = useState<Status[]>([]);
  const [newStatus, setNewStatus] = useState({ name: "", color: "#0A1B2E" });
  const [message, setMessage] = useState("");

  async function load() {
    setSettings(await api<Record<string, string>>("/api/settings"));
    setStatuses(await api<Status[]>("/api/statuses"));
  }

  useEffect(() => {
    load().catch((err) => setMessage(err.message));
  }, []);

  return (
    <>
      <div className="topbar">
        <div>
          <h2>Settings</h2>
          <p className="muted">Company defaults, statuses, sample data, and Excel export.</p>
        </div>
        <a className="btn gold" href="/api/export/xlsx">Export All Data to Excel</a>
      </div>
      {message ? <p>{message}</p> : null}
      <div className="split">
        <form
          className="card"
          onSubmit={async (e) => {
            e.preventDefault();
            setSettings(await api("/api/settings", { method: "PATCH", body: JSON.stringify(settings) }));
            setMessage("Settings saved.");
          }}
        >
          <h3>Company</h3>
          {[
            ["company_name", "Company name"],
            ["company_owner", "Owner"],
            ["company_phone", "Phone"],
            ["company_email", "Email"],
            ["company_address", "Address"],
            ["shop_location", "Shop location for the job map"],
            ["local_radius_miles", "Nearby yard radius (miles)"],
            ["default_hourly_rate", "Default hourly rate"],
            ["default_tax_rate", "Default tax rate % (charged on materials only; labor is not taxed)"],
            ["default_markup_percent", "Default catalog markup %"],
          ].map(([key, label]) => (
            <div className="field" key={key}>
              <label>{label}</label>
              <input value={settings[key] || ""} onChange={(e) => setSettings({ ...settings, [key]: e.target.value })} />
            </div>
          ))}
          <button className="btn" type="submit">Save settings</button>
          <button
            className="btn ghost"
            type="button"
            style={{ marginLeft: 8 }}
            onClick={async () => {
              setMessage("Repairing map locations…");
              try {
                const result = await api<{ ok: boolean; incomplete?: boolean }>("/api/map/repair", { method: "POST" });
                setMessage(result.incomplete
                  ? "Map repair paused because the location lookup service was unavailable. Try again in a minute."
                  : "Map locations repaired. Open the Map page to confirm the pins.");
              } catch (err) {
                setMessage(err instanceof Error ? err.message : "Could not repair map locations");
              }
            }}
          >
            Repair map locations
          </button>
        </form>
        <div>
          <div className="card">
            <h3>Work order statuses</h3>
            {statuses.map((status) => (
              <div key={status.id} className="row" style={{ marginBottom: 8 }}>
                <input value={status.name} onChange={(e) => setStatuses(statuses.map((row) => row.id === status.id ? { ...row, name: e.target.value } : row))} />
                <input type="color" value={status.color} onChange={(e) => setStatuses(statuses.map((row) => row.id === status.id ? { ...row, color: e.target.value } : row))} />
                <button
                  className="btn ghost small"
                  type="button"
                  onClick={async () => {
                    await api(`/api/statuses/${status.id}`, { method: "PATCH", body: JSON.stringify({ name: status.name, color: status.color }) });
                    setMessage("Status updated.");
                  }}
                >
                  Save
                </button>
                {!status.is_system ? (
                  <button
                    className="btn danger small"
                    type="button"
                    onClick={async () => {
                      await api(`/api/statuses/${status.id}`, { method: "DELETE" });
                      await load();
                    }}
                  >
                    Delete
                  </button>
                ) : null}
              </div>
            ))}
            <form
              className="row"
              onSubmit={async (e) => {
                e.preventDefault();
                await api("/api/statuses", { method: "POST", body: JSON.stringify(newStatus) });
                setNewStatus({ name: "", color: "#0A1B2E" });
                await load();
              }}
            >
              <input required placeholder="Custom status" value={newStatus.name} onChange={(e) => setNewStatus({ ...newStatus, name: e.target.value })} />
              <input type="color" value={newStatus.color} onChange={(e) => setNewStatus({ ...newStatus, color: e.target.value })} />
              <button className="btn gold" type="submit">Add status</button>
            </form>
          </div>
          <div style={{ marginTop: 14 }}>
            <BotImportSetup />
          </div>
          <div className="card" style={{ marginTop: 14 }}>
            <h3>Session</h3>
            <p className="muted">Sign out of this phone or computer. You will need the shop password to get back in.</p>
            <button
              className="btn ghost"
              type="button"
              onClick={async () => {
                await fetch("/api/auth/logout", { method: "POST" });
                window.location.href = "/login";
              }}
            >
              Sign Out
            </button>
          </div>
          <div className="card" style={{ marginTop: 14 }}>
            <h3>Sample data</h3>
            <p className="muted">The shop starts with Wendy Lea, Mark Ellison, and Anne Calder so you can test the workflow immediately.</p>
            <div className="row">
              <button
                className="btn ghost"
                type="button"
                onClick={async () => {
                  await api("/api/sample-data", { method: "POST", body: JSON.stringify({ action: "restore" }) });
                  setMessage("Sample data restored.");
                }}
              >
                Restore sample data
              </button>
              <button
                className="btn danger"
                type="button"
                onClick={async () => {
                  await api("/api/sample-data", { method: "POST", body: JSON.stringify({ action: "clear" }) });
                  setMessage("Sample data cleared.");
                }}
              >
                Clear sample data
              </button>
            </div>
          </div>
        </div>
      </div>
    </>
  );
}
