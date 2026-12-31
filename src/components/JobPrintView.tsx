"use client";

import { useParams } from "next/navigation";
import { useEffect, useState } from "react";
import { PartyHeader } from "@/components/PartyHeader";
import { ScopeList } from "@/components/ScopeList";
import { api } from "@/lib/client";
import { LINE_ITEM_STATES, money } from "@/lib/format";
import { isEstimateKind } from "@/lib/job-kind";
import type { WorkOrderDetail } from "@/lib/types";

export function JobPrintView({ kind }: { kind: "work_order" | "estimate" }) {
  const params = useParams<{ id: string }>();
  const [job, setJob] = useState<WorkOrderDetail | null>(null);
  const [company, setCompany] = useState<Record<string, string>>({});
  const estimate = kind === "estimate";
  const apiBase = estimate ? "/api/estimates" : "/api/work-orders";
  const backHref = estimate ? `/estimates/${params.id}` : `/work-orders/${params.id}`;

  useEffect(() => {
    api<WorkOrderDetail>(`${apiBase}/${params.id}`).then(setJob);
    api<Record<string, string>>("/api/settings").then(setCompany);
  }, [apiBase, params.id]);

  if (!job) return <p>Loading print view…</p>;

  return (
    <div className="print-sheet">
      <div className="row no-print" style={{ justifyContent: "space-between", marginBottom: 16 }}>
        <a className="btn ghost" href={backHref}>Back</a>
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
          <div style={{ color: "#C9A227", fontWeight: 800 }}>{estimate || isEstimateKind(job.kind) ? "ESTIMATE" : "WORK ORDER"}</div>
          <h2 style={{ margin: 0 }}>{job.wo_number}</h2>
          {estimate ? null : <div>Status: {job.status.name}</div>}
          <div>Created: {job.date_created}</div>
          <div>Scheduled: {job.scheduled_date || "—"}</div>
        </div>
      </div>
      <div style={{ marginTop: 16 }}>
        <PartyHeader
          customerName={job.customer.name}
          customerPhone={job.customer.phone}
          customerEmail={job.customer.email}
          boatName={job.boat?.name}
          boatType={job.boat?.type}
          boatLocation={job.location || job.boat?.location}
        />
      </div>
      <h3>{job.title}</h3>
      <ScopeList scope={job.scope} />
      <table className="data">
        <thead>
          <tr>
            {estimate ? null : <th>Part #</th>}
            <th>Description</th>
            <th>Qty</th>
            <th>Price</th>
            <th>Total</th>
            {estimate ? null : <th>State</th>}
          </tr>
        </thead>
        <tbody>
          {job.line_items.map((item) => (
            <tr key={item.id}>
              {estimate ? null : <td>{item.part_number}</td>}
              <td>{item.description}</td>
              <td>{item.quantity}</td>
              <td>{money(item.unit_price)}</td>
              <td>{money(item.quantity * item.unit_price)}</td>
              {estimate ? null : <td>{LINE_ITEM_STATES.find((state) => state.value === item.state)?.label}</td>}
            </tr>
          ))}
        </tbody>
      </table>
      <h3>Labor</h3>
      <table className="data">
        <thead>
          <tr>
            {estimate ? null : <th>Date</th>}
            <th>Hours</th>
            <th>Rate</th>
            <th>Amount</th>
            <th>{estimate ? "Work to be performed" : "Work performed"}</th>
          </tr>
        </thead>
        <tbody>
          {job.labor_entries.map((entry) => (
            <tr key={entry.id}>
              {estimate ? null : <td>{entry.date}</td>}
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
