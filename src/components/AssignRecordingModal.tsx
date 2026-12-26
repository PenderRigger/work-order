"use client";

import { useEffect, useMemo, useState } from "react";
import { RecordingAudio } from "@/components/RecordingAudio";
import { api, notifyRecordingsChanged } from "@/lib/client";
import { formatWhen } from "@/lib/format";
import type { RecentCustomer, RecordingDetail } from "@/lib/types";

type CustomerHit = {
  id: number;
  name: string;
  email: string | null;
  phone: string | null;
  boat_count?: number;
  boat_name?: string | null;
};

type WorkOrderHit = {
  id: number;
  wo_number: string;
  title: string;
  boat_name: string | null;
  status_name: string;
};

export function AssignRecordingModal({
  recording,
  recentCustomers,
  onClose,
  onAssigned,
}: {
  recording: RecordingDetail;
  recentCustomers: RecentCustomer[];
  onClose: () => void;
  onAssigned: () => void;
}) {
  const [query, setQuery] = useState("");
  const [hits, setHits] = useState<CustomerHit[]>([]);
  const [selected, setSelected] = useState<RecentCustomer | CustomerHit | null>(
    recording.customer_id
      ? { id: recording.customer_id, name: recording.customer_name || "Customer", email: null, phone: null, boat_name: recording.boat_name }
      : null
  );
  const [jobs, setJobs] = useState<WorkOrderHit[]>([]);
  const [workOrderId, setWorkOrderId] = useState<number | "">(recording.work_order_id || "");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [showTranscript, setShowTranscript] = useState(false);

  useEffect(() => {
    if (!query.trim()) {
      setHits([]);
      return;
    }
    let cancelled = false;
    const handle = window.setTimeout(() => {
      api<CustomerHit[]>(`/api/customers?q=${encodeURIComponent(query.trim())}`)
        .then((rows) => {
          if (!cancelled) setHits(rows);
        })
        .catch(() => {
          if (!cancelled) setHits([]);
        });
    }, 160);
    return () => {
      cancelled = true;
      window.clearTimeout(handle);
    };
  }, [query]);

  useEffect(() => {
    if (!selected) {
      setJobs([]);
      return;
    }
    let cancelled = false;
    api<WorkOrderHit[]>(`/api/work-orders?customerId=${selected.id}`)
      .then((rows) => {
        if (!cancelled) setJobs(rows);
      })
      .catch(() => {
        if (!cancelled) setJobs([]);
      });
    return () => {
      cancelled = true;
    };
  }, [selected]);

  const preview = useMemo(() => recording.summary || recording.transcript || "", [recording]);

  async function linkCustomer() {
    if (!selected) {
      setError("Choose a customer first.");
      return;
    }
    setBusy(true);
    setError("");
    try {
      await api(`/api/recordings/${recording.id}`, {
        method: "PATCH",
        body: JSON.stringify({
          action: "assign",
          customerId: selected.id,
          workOrderId: workOrderId || null,
        }),
      });
      notifyRecordingsChanged();
      onAssigned();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not assign recording");
    } finally {
      setBusy(false);
    }
  }

  async function archive() {
    setBusy(true);
    setError("");
    try {
      await api(`/api/recordings/${recording.id}`, {
        method: "PATCH",
        body: JSON.stringify({ action: "archive" }),
      });
      notifyRecordingsChanged();
      onAssigned();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not archive recording");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="modal-backdrop" role="dialog" aria-modal="true" aria-labelledby="assign-recording-title">
      <div className="modal-card assign-modal">
        <div className="row" style={{ justifyContent: "space-between", marginBottom: 8 }}>
          <h3 id="assign-recording-title" style={{ margin: 0 }}>Assign recording</h3>
          <button className="btn ghost small" type="button" onClick={onClose}>Close</button>
        </div>
        <p className="muted" style={{ marginTop: 0 }}>
          {recording.source} · {formatWhen(recording.recorded_at || recording.created_at)}
        </p>
        <h4 className="assign-title">{recording.title}</h4>
        <RecordingAudio recording={recording} />
        {preview ? (
          <div className="recording-preview">
            <strong>{recording.summary ? "Summary" : "Transcript"}</strong>
            <p>{showTranscript || preview.length < 280 ? preview : `${preview.slice(0, 280)}…`}</p>
            {preview.length >= 280 ? (
              <button className="btn ghost small" type="button" onClick={() => setShowTranscript((value) => !value)}>
                {showTranscript ? "Show less" : "Show more"}
              </button>
            ) : null}
          </div>
        ) : null}

        <h4>Recent customers</h4>
        <div className="customer-pick-list">
          {recentCustomers.length === 0 ? <p className="muted">No recent customers yet.</p> : null}
          {recentCustomers.map((customer) => (
            <button
              key={customer.id}
              type="button"
              className={`customer-pick ${selected?.id === customer.id ? "selected" : ""}`}
              onClick={() => {
                setSelected(customer);
                setWorkOrderId("");
              }}
            >
              <strong>{customer.name}</strong>
              <span>{customer.boat_name || "No boat listed"}</span>
            </button>
          ))}
        </div>

        <div className="field">
          <label htmlFor="customer-search">Search customers</label>
          <input
            id="customer-search"
            className="search"
            placeholder="Name, boat, email, or phone"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
          />
        </div>
        {hits.length ? (
          <div className="customer-pick-list">
            {hits.map((customer) => (
              <button
                key={customer.id}
                type="button"
                className={`customer-pick ${selected?.id === customer.id ? "selected" : ""}`}
                onClick={() => {
                  setSelected(customer);
                  setWorkOrderId("");
                  setQuery("");
                  setHits([]);
                }}
              >
                <strong>{customer.name}</strong>
                <span>{customer.boat_name || customer.email || customer.phone || "Customer"}</span>
              </button>
            ))}
          </div>
        ) : null}

        {selected ? (
          <div className="field">
            <label>Work order for {selected.name} (optional)</label>
            <select value={workOrderId} onChange={(e) => setWorkOrderId(e.target.value ? Number(e.target.value) : "")}>
              <option value="">Link to customer only</option>
              {jobs.map((job) => (
                <option key={job.id} value={job.id}>
                  {job.wo_number} · {job.title}{job.boat_name ? ` · ${job.boat_name}` : ""}
                </option>
              ))}
            </select>
          </div>
        ) : (
          <p className="muted">Select a recent customer or search, then tap the matching name.</p>
        )}

        {error ? <p className="login-error">{error}</p> : null}
        <div className="row">
          <button className="btn gold" type="button" onClick={linkCustomer} disabled={busy || !selected}>
            Link to Customer
          </button>
          <button className="btn ghost" type="button" onClick={archive} disabled={busy}>
            Archive
          </button>
        </div>
      </div>
    </div>
  );
}
