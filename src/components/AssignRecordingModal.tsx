"use client";

import { useRouter } from "next/navigation";
import { useEffect, useMemo, useState } from "react";
import { RecordingAudio } from "@/components/RecordingAudio";
import { SearchableCombobox } from "@/components/SearchableCombobox";
import { parseStoredActionItems } from "@/lib/action-items";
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

function newCustomerHref(recordingId: number, query: string) {
  const params = new URLSearchParams();
  params.set("recordingId", String(recordingId));
  const name = query.trim();
  if (name) params.set("name", name);
  return `/customers/new?${params.toString()}`;
}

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
  const router = useRouter();
  const [query, setQuery] = useState("");
  const [hits, setHits] = useState<CustomerHit[]>([]);
  const [searched, setSearched] = useState(false);
  const [searchError, setSearchError] = useState("");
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
      setSearched(false);
      setSearchError("");
      return;
    }
    let cancelled = false;
    const handle = window.setTimeout(() => {
      api<CustomerHit[]>(`/api/customers?q=${encodeURIComponent(query.trim())}`)
        .then((rows) => {
          if (!cancelled) {
            setHits(rows);
            setSearched(true);
            setSearchError("");
          }
        })
        .catch((err) => {
          if (!cancelled) {
            setHits([]);
            setSearched(true);
            setSearchError(err instanceof Error ? err.message : "Could not search customers");
          }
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
  const actionItems = useMemo(() => parseStoredActionItems(recording.action_items), [recording.action_items]);
  const addCustomerHref = newCustomerHref(recording.id, query);

  function goToNewCustomer() {
    router.push(addCustomerHref);
  }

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
        {actionItems.length ? (
          <div className="recording-preview">
            <strong>Action items</strong>
            <ul className="action-item-list">
              {actionItems.map((item, index) => (
                <li key={`${index}-${item}`}>{item}</li>
              ))}
            </ul>
          </div>
        ) : null}

        <div className="row assign-new-customer">
          <div>
            <h4 style={{ marginBottom: 4 }}>Customer</h4>
            <p className="muted" style={{ margin: 0 }}>Pick a recent customer, search, or add a new one.</p>
          </div>
          <button className="btn gold small" type="button" onClick={goToNewCustomer}>
            Add New Customer
          </button>
        </div>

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
          <button className="customer-pick add-customer-pick" type="button" onClick={goToNewCustomer}>
            <strong>Add New Customer</strong>
            <span>{query.trim() ? `Use “${query.trim()}”` : "Create a customer and link this recording"}</span>
          </button>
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
                  setSearched(false);
                  setSearchError("");
                }}
              >
                <strong>{customer.name}</strong>
                <span>{customer.boat_name || customer.email || customer.phone || "Customer"}</span>
              </button>
            ))}
            <button className="customer-pick add-customer-pick" type="button" onClick={goToNewCustomer}>
              <strong>Add New Customer</strong>
              <span>{query.trim() ? `Create “${query.trim()}” and link this recording` : "Create a customer and link this recording"}</span>
            </button>
          </div>
        ) : null}
        {query.trim() && searched && searchError ? (
          <div className="customer-pick-list">
            <p className="login-error">{searchError}. You can still add a new customer.</p>
            <button className="customer-pick add-customer-pick" type="button" onClick={goToNewCustomer}>
              <strong>Add New Customer</strong>
              <span>Create “{query.trim()}” and link this recording</span>
            </button>
          </div>
        ) : null}
        {query.trim() && searched && !searchError && hits.length === 0 ? (
          <div className="customer-pick-list">
            <p className="muted">No matching customers for “{query.trim()}”.</p>
            <button className="customer-pick add-customer-pick" type="button" onClick={goToNewCustomer}>
              <strong>Add New Customer</strong>
              <span>Create “{query.trim()}” and link this recording</span>
            </button>
          </div>
        ) : null}

        {selected ? (
          <SearchableCombobox
            label={`Work order for ${selected.name} (optional)`}
            value={workOrderId === "" ? "" : String(workOrderId)}
            placeholder="Link to customer only"
            emptyMessage="No work orders match that search."
            options={[
              { value: "", label: "Link to customer only", pinned: true },
              ...jobs.map((job) => ({
                value: String(job.id),
                key: `job-${job.id}`,
                label: `${job.wo_number} · ${job.title}`,
                description: [job.boat_name, job.status_name].filter(Boolean).join(" · ") || undefined,
                keywords: [job.wo_number, job.title, job.boat_name, job.status_name],
              })),
            ]}
            onChange={(next) => setWorkOrderId(next ? Number(next) : "")}
          />
        ) : (
          <p className="muted">Select a recent customer, search, or add a new customer for this recording.</p>
        )}

        {error ? <p className="login-error">{error}</p> : null}
        <div className="row">
          <button className="btn gold" type="button" onClick={linkCustomer} disabled={busy || !selected}>
            Link to Customer
          </button>
          <button className="btn" type="button" onClick={goToNewCustomer}>
            Add New Customer
          </button>
          <button className="btn ghost" type="button" onClick={archive} disabled={busy}>
            Archive
          </button>
        </div>
      </div>
    </div>
  );
}
