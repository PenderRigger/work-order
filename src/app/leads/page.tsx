"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { BoatLocationField } from "@/components/BoatLocationField";
import { StatusBadge } from "@/components/StatusBadge";
import { api } from "@/lib/client";
import type { Status } from "@/lib/types";

type LeadJob = {
  id: number;
  wo_number: string;
  title: string;
  customer_name: string;
  customer_phone: string | null;
  boat_name: string | null;
  boat_location: string | null;
  status_name: string;
  status_color: string;
  date_created?: string;
};

export default function LeadsPage() {
  const router = useRouter();
  const [leads, setLeads] = useState<LeadJob[]>([]);
  const [error, setError] = useState("");
  const [form, setForm] = useState({
    customer_name: "",
    email: "",
    phone: "",
    boat_name: "",
    boat_type: "",
    boat_location: "",
    title: "",
    notes: "",
  });

  async function load() {
    const statuses = await api<Status[]>("/api/statuses");
    const lead = statuses.find((status) => status.slug === "lead");
    if (!lead) {
      setLeads([]);
      return;
    }
    setLeads(await api<LeadJob[]>(`/api/work-orders?statusId=${lead.id}`));
  }

  useEffect(() => {
    load().catch((err) => setError(err.message));
  }, []);

  return (
    <>
      <div className="topbar">
        <div>
          <h2>Leads</h2>
          <p className="muted">Capture a new inquiry quickly. This lead board is a starting point and will grow as the shop workflow settles.</p>
        </div>
      </div>
      {error ? <p style={{ color: "var(--danger)" }}>{error}</p> : null}
      <div className="split">
        <div className="card">
          <h3>Open leads</h3>
          {leads.length === 0 ? <p className="muted">No leads yet. Add the first inquiry on the right.</p> : null}
          {leads.map((lead) => (
            <Link key={lead.id} href={`/work-orders/${lead.id}`} className="job-card">
              <div className="row" style={{ justifyContent: "space-between" }}>
                <strong>{lead.wo_number}</strong>
                <StatusBadge name={lead.status_name} color={lead.status_color} />
              </div>
              <div>{lead.title}</div>
              <div className="muted">
                {lead.customer_name}
                {lead.boat_name ? ` · ${lead.boat_name}` : ""}
                {lead.boat_location ? ` · ${lead.boat_location}` : ""}
              </div>
              <div className="muted">{lead.customer_phone || "No phone yet"}</div>
            </Link>
          ))}
        </div>
        <form
          className="card"
          onSubmit={async (e) => {
            e.preventDefault();
            setError("");
            try {
              const customer = await api<{ id: number }>("/api/customers", {
                method: "POST",
                body: JSON.stringify({
                  name: form.customer_name,
                  email: form.email,
                  phone: form.phone,
                  notes: form.notes,
                }),
              });
              let boatId: number | null = null;
              if (form.boat_name.trim()) {
                const boat = await api<{ id: number }>(`/api/customers/${customer.id}/boats`, {
                  method: "POST",
                  body: JSON.stringify({
                    name: form.boat_name,
                    type: form.boat_type,
                    location: form.boat_location,
                  }),
                });
                boatId = boat.id;
              }
              const statuses = await api<Status[]>("/api/statuses");
              const leadStatus = statuses.find((status) => status.slug === "lead");
              const job = await api<{ id: number }>("/api/work-orders", {
                method: "POST",
                body: JSON.stringify({
                  customer_id: customer.id,
                  boat_id: boatId,
                  title: form.title,
                  scope: form.notes,
                  status_id: leadStatus?.id,
                  notes: form.notes,
                  location: form.boat_location,
                }),
              });
              router.push(`/work-orders/${job.id}`);
            } catch (err) {
              setError(err instanceof Error ? err.message : "Could not save lead");
            }
          }}
        >
          <h3>New lead</h3>
          <div className="field"><label>Customer name</label><input required value={form.customer_name} onChange={(e) => setForm({ ...form, customer_name: e.target.value })} /></div>
          <div className="field"><label>Email</label><input type="email" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} /></div>
          <div className="field"><label>Phone</label><input value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} /></div>
          <div className="field"><label>Boat name</label><input value={form.boat_name} onChange={(e) => setForm({ ...form, boat_name: e.target.value })} /></div>
          <div className="field"><label>Boat type</label><input value={form.boat_type} onChange={(e) => setForm({ ...form, boat_type: e.target.value })} /></div>
          <BoatLocationField value={form.boat_location} onChange={(boat_location) => setForm({ ...form, boat_location })} />
          <div className="field"><label>What they need</label><input required value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} /></div>
          <div className="field"><label>Notes</label><textarea value={form.notes} onChange={(e) => setForm({ ...form, notes: e.target.value })} /></div>
          <button className="btn gold" type="submit">Save lead</button>
        </form>
      </div>
    </>
  );
}
