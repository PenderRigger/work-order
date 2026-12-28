"use client";

import { useParams } from "next/navigation";
import { useEffect, useState } from "react";
import { api } from "@/lib/client";
import { LINE_ITEM_STATES, money } from "@/lib/format";
import type { WorkOrderDetail } from "@/lib/types";

export default function PrintWorkOrderPage() {
  const params = useParams<{ id: string }>();
  const [job, setJob] = useState<WorkOrderDetail | null>(null);
  const [company, setCompany] = useState<Record<string, string>>({});

  useEffect(() => {
    api<WorkOrderDetail>(`/api/work-orders/${params.id}`).then(setJob);
    api<Record<string, string>>("/api/settings").then(setCompany);
  }, [params.id]);

  if (!job) return <p>Loading print view…</p>;

  return (
    <div className="print-sheet">
      <div className="row no-print" style={{ justifyContent: "space-between", marginBottom: 16 }}>
        <a className="btn ghost" href={`/work-orders/${job.id}`}>Back</a>
        <button className="btn gold" type="button" onClick={() => window.print()}>Print / Save PDF</button>
      </div>
      <div style={{ display: "flex", justifyContent: "space-between", borderBottom: "4px solid #0A1B2E", paddingBottom: 12 }}>
        <div>
          <h1 style={{ margin: 0, color: "#0A1B2E" }}>{company.company_name || "Penders Sailing Solutions"}</h1>
          <div>{company.company_owner || "Jake Pender"}</div>
          <div>{company.company_phone}</div>
          <div>{company.company_email}</div>
          <div>{company.company_address}</div>
        </div>
        <div style={{ textAlign: "right" }}>
          <div style={{ color: "#C9A227", fontWeight: 800 }}>WORK ORDER</div>
          <h2 style={{ margin: 0 }}>{job.wo_number}</h2>
          <div>Status: {job.status.name}</div>
          <div>Created: {job.date_created}</div>
          <div>Scheduled: {job.scheduled_date || "—"}</div>
        </div>
      </div>
      <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 16, marginTop: 16 }}>
        <div>
          <strong>Customer</strong>
          <div>{job.customer.name}</div>
          <div>{job.customer.phone}</div>
          <div>{job.customer.email}</div>
        </div>
        <div>
          <strong>Boat</strong>
          <div>{job.boat?.name || "—"}</div>
          <div>{job.boat?.type}</div>
          <div>{job.location || job.boat?.location}</div>
        </div>
      </div>
      <h3>{job.title}</h3>
      <p>{job.scope}</p>
      <table className="data">
        <thead>
          <tr><th>Part #</th><th>Description</th><th>Qty</th><th>Price</th><th>Total</th><th>State</th></tr>
        </thead>
        <tbody>
          {job.line_items.map((item) => (
            <tr key={item.id}>
              <td>{item.part_number}</td>
              <td>{item.description}</td>
              <td>{item.quantity}</td>
              <td>{money(item.unit_price)}</td>
              <td>{money(item.quantity * item.unit_price)}</td>
              <td>{LINE_ITEM_STATES.find((state) => state.value === item.state)?.label}</td>
            </tr>
          ))}
        </tbody>
      </table>
      <h3>Labor</h3>
      <table className="data">
        <thead>
          <tr><th>Date</th><th>Hours</th><th>Rate</th><th>Amount</th><th>Work performed</th></tr>
        </thead>
        <tbody>
          {job.labor_entries.map((entry) => (
            <tr key={entry.id}>
              <td>{entry.date}</td>
              <td>{entry.hours}</td>
              <td>{money(entry.hourly_rate)}</td>
              <td>{money(entry.hours * entry.hourly_rate)}</td>
              <td>{entry.notes}</td>
            </tr>
          ))}
        </tbody>
      </table>
      <div className="totals" style={{ marginTop: 16, maxWidth: 320, marginLeft: "auto" }}>
        <div><span>Materials</span><strong>{money(job.totals.materialsSubtotal)}</strong></div>
        <div><span>Labor</span><strong>{money(job.totals.laborSubtotal)}</strong></div>
        <div><span>Tax ({job.totals.taxRate}% on materials)</span><strong>{money(job.totals.taxAmount)}</strong></div>
        <div><span>Grand total</span><strong>{money(job.totals.grandTotal)}</strong></div>
      </div>
    </div>
  );
}
