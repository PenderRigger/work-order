"use client";

import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { BoatLocationField } from "@/components/BoatLocationField";
import { FilePanel } from "@/components/FilePanel";
import { RecordingsPanel } from "@/components/RecordingsPanel";
import { StatusBadge } from "@/components/StatusBadge";
import { api } from "@/lib/client";
import { digitsOnly } from "@/lib/format";
import { jobHref } from "@/lib/job-kind";
import type { Boat, Customer, StoredFile } from "@/lib/types";

type CustomerDetail = Customer & {
  boats: Boat[];
  files: StoredFile[];
  work_orders: Array<{
    id: number;
    wo_number: string;
    title: string;
    status_name: string;
    status_color: string;
    scheduled_date: string | null;
    kind?: string;
  }>;
};

export default function CustomerDetailPage() {
  const params = useParams<{ id: string }>();
  const router = useRouter();
  const [customer, setCustomer] = useState<CustomerDetail | null>(null);
  const [boat, setBoat] = useState({ name: "", type: "", location: "", notes: "" });
  const [error, setError] = useState("");
  const [linkSkipped, setLinkSkipped] = useState(false);

  async function load() {
    setCustomer(await api<CustomerDetail>(`/api/customers/${params.id}`));
  }

  useEffect(() => {
    load().catch((err) => setError(err.message));
    setLinkSkipped(new URLSearchParams(window.location.search).get("recordingLink") === "skipped");
  }, [params.id]);

  if (error) return <p>{error}</p>;
  if (!customer) return <p>Loading customer…</p>;

  return (
    <>
      <div className="topbar">
        <div>
          <h2>{customer.name}</h2>
          <p className="muted">{customer.email || "No email"} · {customer.phone || "No phone"}</p>
        </div>
        <div className="row">
          {customer.phone ? <a className="btn" href={`tel:${digitsOnly(customer.phone)}`}>Call</a> : null}
          {customer.phone ? <a className="btn ghost" href={`sms:${digitsOnly(customer.phone)}`}>Text</a> : null}
          {customer.email ? <a className="btn ghost" href={`mailto:${customer.email}`}>Email</a> : null}
          <Link className="btn" href={`/estimates/new?customerId=${customer.id}`}>New estimate</Link>
          <Link className="btn gold" href={`/work-orders/new?customerId=${customer.id}`}>New work order</Link>
        </div>
      </div>

      {linkSkipped ? (
        <p className="login-error">The customer was saved, but the recording could not be linked. Assign it from Recordings if it is still unassigned.</p>
      ) : null}

      <div className="split">
        <div>
          <form
            className="card"
            onSubmit={async (e) => {
              e.preventDefault();
              await api(`/api/customers/${customer.id}`, {
                method: "PATCH",
                body: JSON.stringify({
                  name: customer.name,
                  email: customer.email,
                  phone: customer.phone,
                  address: customer.address,
                  notes: customer.notes,
                }),
              });
              await load();
            }}
          >
            <h3>Customer details</h3>
            <div className="field"><label>Name</label><input value={customer.name} onChange={(e) => setCustomer({ ...customer, name: e.target.value })} /></div>
            <div className="field"><label>Email</label><input value={customer.email || ""} onChange={(e) => setCustomer({ ...customer, email: e.target.value })} /></div>
            <div className="field"><label>Phone</label><input value={customer.phone || ""} onChange={(e) => setCustomer({ ...customer, phone: e.target.value })} /></div>
            <div className="field"><label>Address</label><input value={customer.address || ""} onChange={(e) => setCustomer({ ...customer, address: e.target.value })} /></div>
            <div className="field"><label>Notes</label><textarea value={customer.notes || ""} onChange={(e) => setCustomer({ ...customer, notes: e.target.value })} /></div>
            <div className="row">
              <button className="btn" type="submit">Save customer</button>
              <button
                className="btn danger"
                type="button"
                onClick={async () => {
                  if (!confirm("Delete this customer and their work orders?")) return;
                  await api(`/api/customers/${customer.id}`, { method: "DELETE" });
                  router.push("/customers");
                }}
              >
                Delete
              </button>
            </div>
          </form>

          <div className="card" style={{ marginTop: 14 }}>
            <h3>Boats</h3>
            {customer.boats.map((item) => (
              <div key={item.id} className="job-card">
                <strong>{item.name}</strong>
                <div className="muted">{item.type || "Type not set"} · {item.location || "Location not set"}</div>
                <p>{item.notes}</p>
                <button
                  className="btn danger small"
                  type="button"
                  onClick={async () => {
                    if (!confirm("Delete this boat?")) return;
                    await api(`/api/boats/${item.id}`, { method: "DELETE" });
                    await load();
                  }}
                >
                  Delete boat
                </button>
              </div>
            ))}
            <form
              onSubmit={async (e) => {
                e.preventDefault();
                await api(`/api/customers/${customer.id}/boats`, { method: "POST", body: JSON.stringify(boat) });
                setBoat({ name: "", type: "", location: "", notes: "" });
                await load();
              }}
            >
              <div className="field"><label>Boat name</label><input required value={boat.name} onChange={(e) => setBoat({ ...boat, name: e.target.value })} /></div>
              <div className="field"><label>Boat type / model</label><input value={boat.type} onChange={(e) => setBoat({ ...boat, type: e.target.value })} /></div>
              <BoatLocationField value={boat.location} onChange={(location) => setBoat({ ...boat, location })} />
              <div className="field"><label>Boat notes</label><textarea value={boat.notes} onChange={(e) => setBoat({ ...boat, notes: e.target.value })} /></div>
              <button className="btn gold" type="submit">Add boat</button>
            </form>
          </div>
        </div>
        <div>
          <div className="card">
            <h3>Work orders</h3>
            {customer.work_orders.map((job) => (
              <Link key={job.id} href={jobHref(job)} className="job-card" style={{ display: "block" }}>
                <strong>{job.wo_number}</strong> {job.title}
                <div className="row" style={{ marginTop: 6 }}>
                  <StatusBadge name={job.status_name} color={job.status_color} />
                  <span className="muted">{job.scheduled_date || "Unscheduled"}</span>
                </div>
              </Link>
            ))}
          </div>
          <div style={{ marginTop: 14 }}>
            <RecordingsPanel customerId={customer.id} />
          </div>
          <div style={{ marginTop: 14 }}>
            <FilePanel files={customer.files} customerId={customer.id} onChange={load} />
          </div>
        </div>
      </div>
    </>
  );
}
