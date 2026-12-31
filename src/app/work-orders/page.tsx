"use client";

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { ClickableTableRow } from "@/components/ClickableTableRow";
import { ListSelectBar } from "@/components/ListSelectBar";
import { SearchableCombobox } from "@/components/SearchableCombobox";
import { StatusBadge } from "@/components/StatusBadge";
import { api } from "@/lib/client";
import { useListSelection } from "@/lib/list-selection";
import type { Status } from "@/lib/types";

type Job = {
  id: number;
  wo_number: string;
  title: string;
  customer_name: string;
  boat_name: string | null;
  boat_location: string | null;
  location: string | null;
  scheduled_date: string | null;
  status_id: number;
  status_name: string;
  status_color: string;
};

export default function WorkOrdersPage() {
  const [jobs, setJobs] = useState<Job[]>([]);
  const [statuses, setStatuses] = useState<Status[]>([]);
  const [statusId, setStatusId] = useState("");
  const [q, setQ] = useState("");
  const [bulkStatus, setBulkStatus] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const ids = useMemo(() => jobs.map((job) => job.id), [jobs]);
  const selection = useListSelection(ids);

  async function load() {
    const params = new URLSearchParams();
    if (statusId) params.set("statusId", statusId);
    if (q) params.set("q", q);
    setJobs(await api<Job[]>(`/api/work-orders?${params.toString()}`));
  }

  useEffect(() => {
    api<Status[]>("/api/statuses").then(setStatuses);
    load();
  }, []);

  async function applyStatus() {
    if (!bulkStatus || selection.selected.length === 0) return;
    setBusy(true);
    setError("");
    try {
      const results = await Promise.allSettled(
        selection.selected.map((id) =>
          api(`/api/work-orders/${id}`, { method: "PATCH", body: JSON.stringify({ status_id: Number(bulkStatus) }) })
        )
      );
      const failed = results.filter((result) => result.status === "rejected").length;
      await load();
      if (failed) {
        setError(`Could not update ${failed} work order${failed === 1 ? "" : "s"}. The list was reloaded.`);
      } else {
        selection.cancel();
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not update status");
      await load().catch(() => undefined);
    } finally {
      setBusy(false);
    }
  }

  async function deleteSelected() {
    if (selection.selected.length === 0) return;
    if (!confirm(`Delete ${selection.selected.length} work order${selection.selected.length === 1 ? "" : "s"}?`)) return;
    setBusy(true);
    setError("");
    try {
      const results = await Promise.allSettled(selection.selected.map((id) => api(`/api/work-orders/${id}`, { method: "DELETE" })));
      const failed = results.filter((result) => result.status === "rejected").length;
      await load();
      if (failed) {
        setError(`Could not delete ${failed} work order${failed === 1 ? "" : "s"}. The list was reloaded.`);
      } else {
        selection.cancel();
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not delete work orders");
      await load().catch(() => undefined);
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
      <div className="topbar">
        <div>
          <h2>Work Orders</h2>
          <p className="muted">Dated jobs with status, boat, and field notes.</p>
        </div>
        <Link className="btn gold" href="/work-orders/new">New Work Order</Link>
      </div>
      <div className="card" style={{ marginBottom: 14 }}>
        <div className="row">
          <input
            className="search"
            placeholder="Search WO #, customer, boat, or scope"
            value={q}
            onChange={(e) => {
              const value = e.target.value;
              setQ(value);
              const params = new URLSearchParams();
              if (statusId) params.set("statusId", statusId);
              if (value) params.set("q", value);
              api<Job[]>(`/api/work-orders?${params.toString()}`).then(setJobs);
            }}
          />
          <SearchableCombobox
            ariaLabel="Filter by status"
            value={statusId}
            placeholder="All statuses"
            emptyMessage="No statuses match that search."
            className="status-filter"
            options={[
              { value: "", label: "All statuses", pinned: true },
              ...statuses.map((status) => ({
                value: String(status.id),
                key: `status-${status.id}`,
                label: status.name,
              })),
            ]}
            onChange={setStatusId}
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
        <SearchableCombobox
          ariaLabel="Status for selected work orders"
          value={bulkStatus}
          placeholder="Change status"
          emptyMessage="No statuses match that search."
          className="status-filter"
          options={[
            { value: "", label: "Change status", pinned: true },
            ...statuses.map((status) => ({
              value: String(status.id),
              key: `bulk-status-${status.id}`,
              label: status.name,
            })),
          ]}
          onChange={setBulkStatus}
        />
        <button className="btn" type="button" onClick={applyStatus} disabled={busy || !bulkStatus || selection.selected.length === 0}>
          Apply status
        </button>
        <button className="btn danger" type="button" onClick={deleteSelected} disabled={busy || selection.selected.length === 0}>
          Delete
        </button>
      </ListSelectBar>
      <div className="card table-wrap">
        <table className="data">
          <thead>
            <tr>
              {selection.selecting ? <th>Select</th> : null}
              <th>WO #</th>
              <th>Job</th>
              <th>Customer / Boat</th>
              <th>Scheduled</th>
              <th>Status</th>
            </tr>
          </thead>
          <tbody>
            {jobs.map((job) => (
              <ClickableTableRow
                key={job.id}
                href={`/work-orders/${job.id}`}
                selecting={selection.selecting}
                selected={selection.selectedSet.has(job.id)}
                onToggle={() => selection.toggle(job.id)}
              >
                <td>
                  {selection.selecting ? <strong>{job.wo_number}</strong> : <Link href={`/work-orders/${job.id}`}><strong>{job.wo_number}</strong></Link>}
                </td>
                <td>{job.title}</td>
                <td>
                  {job.customer_name}
                  <div className="muted">{job.boat_name || "No boat"}{(job.location || job.boat_location) ? ` · ${job.location || job.boat_location}` : ""}</div>
                </td>
                <td>{job.scheduled_date || "—"}</td>
                <td><StatusBadge name={job.status_name} color={job.status_color} /></td>
              </ClickableTableRow>
            ))}
          </tbody>
        </table>
      </div>
    </>
  );
}
