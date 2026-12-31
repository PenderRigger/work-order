"use client";

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { ClickableTableRow } from "@/components/ClickableTableRow";
import { ListSelectBar } from "@/components/ListSelectBar";
import { StatusBadge } from "@/components/StatusBadge";
import { api } from "@/lib/client";
import { useListSelection } from "@/lib/list-selection";

type Estimate = {
  id: number;
  wo_number: string;
  title: string;
  customer_name: string;
  boat_name: string | null;
  boat_location: string | null;
  location: string | null;
  scheduled_date: string | null;
  status_name: string;
  status_color: string;
  converted_work_order_id: number | null;
};

export default function EstimatesPage() {
  const [jobs, setJobs] = useState<Estimate[]>([]);
  const [q, setQ] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const ids = useMemo(() => jobs.map((job) => job.id), [jobs]);
  const selection = useListSelection(ids);

  async function load() {
    const params = new URLSearchParams();
    if (q) params.set("q", q);
    setJobs(await api<Estimate[]>(`/api/estimates?${params.toString()}`));
  }

  useEffect(() => {
    load().catch((err) => setError(err.message));
  }, []);

  async function deleteSelected() {
    if (selection.selected.length === 0) return;
    if (!confirm(`Delete ${selection.selected.length} estimate${selection.selected.length === 1 ? "" : "s"}?`)) return;
    setBusy(true);
    setError("");
    try {
      const results = await Promise.allSettled(selection.selected.map((id) => api(`/api/estimates/${id}`, { method: "DELETE" })));
      const failed = results.filter((result) => result.status === "rejected").length;
      await load();
      if (failed) {
        setError(`Could not delete ${failed} estimate${failed === 1 ? "" : "s"}. The list was reloaded.`);
      } else {
        selection.cancel();
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not delete estimates");
      await load().catch(() => undefined);
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
      <div className="topbar">
        <div>
          <h2>Estimates</h2>
          <p className="muted">New estimates go to Estimate Sent. Approve one to create the matching work order.</p>
        </div>
        <Link className="btn gold" href="/estimates/new">New Estimate</Link>
      </div>
      <div className="card" style={{ marginBottom: 14 }}>
        <div className="row">
          <input
            className="search"
            placeholder="Search estimate #, customer, boat, or scope"
            value={q}
            onChange={(e) => {
              const value = e.target.value;
              setQ(value);
              api<Estimate[]>(`/api/estimates?q=${encodeURIComponent(value)}`).then(setJobs);
            }}
          />
          <button className="btn" type="button" onClick={load}>Filter</button>
        </div>
      </div>
      {error ? <p style={{ color: "var(--danger)" }}>{error}</p> : null}
      <ListSelectBar
        selecting={selection.selecting}
        selectedCount={selection.selected.length}
        totalCount={jobs.length}
        onStart={selection.start}
        onCancel={selection.cancel}
        onToggleAll={selection.toggleAll}
      >
        <button className="btn danger" type="button" onClick={deleteSelected} disabled={busy || selection.selected.length === 0}>
          Delete
        </button>
      </ListSelectBar>
      <div className="card table-wrap">
        <table className="data">
          <thead>
            <tr>
              {selection.selecting ? <th>Select</th> : null}
              <th>Estimate #</th>
              <th>Job</th>
              <th>Customer / Boat</th>
              <th>Status</th>
            </tr>
          </thead>
          <tbody>
            {jobs.map((job) => (
              <ClickableTableRow
                key={job.id}
                href={`/estimates/${job.id}`}
                selecting={selection.selecting}
                selected={selection.selectedSet.has(job.id)}
                onToggle={() => selection.toggle(job.id)}
              >
                <td>
                  {selection.selecting ? <strong>{job.wo_number}</strong> : <Link href={`/estimates/${job.id}`}><strong>{job.wo_number}</strong></Link>}
                </td>
                <td>{job.title}</td>
                <td>
                  {job.customer_name}
                  <div className="muted">{job.boat_name || "No boat"}{(job.location || job.boat_location) ? ` · ${job.location || job.boat_location}` : ""}</div>
                </td>
                <td>
                  <StatusBadge name={job.converted_work_order_id ? "Approved" : job.status_name} color={job.status_color} />
                </td>
              </ClickableTableRow>
            ))}
          </tbody>
        </table>
      </div>
    </>
  );
}
