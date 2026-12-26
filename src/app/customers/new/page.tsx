"use client";

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { RecordingAudio } from "@/components/RecordingAudio";
import { parseStoredActionItems } from "@/lib/action-items";
import { api, notifyRecordingsChanged } from "@/lib/client";
import { formatWhen } from "@/lib/format";
import type { RecordingDetail } from "@/lib/types";

function canLinkRecording(recording: RecordingDetail | null) {
  return Boolean(recording && recording.status === "unassigned" && !recording.customer_id);
}

export default function NewCustomerPage() {
  const [recordingId, setRecordingId] = useState<number | null>(null);
  const [recording, setRecording] = useState<RecordingDetail | null>(null);
  const [createdCustomerId, setCreatedCustomerId] = useState<number | null>(null);
  const [form, setForm] = useState({
    name: "",
    email: "",
    phone: "",
    notes: "",
    boat_name: "",
    boat_type: "",
    boat_location: "",
  });
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [ready, setReady] = useState(false);
  const [recordingLoadFailed, setRecordingLoadFailed] = useState(false);

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const id = Number(params.get("recordingId") || params.get("recording_id") || "");
    const name = (params.get("name") || "").trim();
    if (name) setForm((current) => ({ ...current, name }));
    if (Number.isInteger(id) && id > 0) {
      setRecordingId(id);
      api<RecordingDetail>(`/api/recordings/${id}`)
        .then(setRecording)
        .catch(() => {
          setRecording(null);
          setRecordingId(null);
          setRecordingLoadFailed(true);
        })
        .finally(() => setReady(true));
      return;
    }
    setReady(true);
  }, []);

  const preview = useMemo(() => recording?.summary || recording?.transcript || "", [recording]);
  const actionItems = useMemo(() => parseStoredActionItems(recording?.action_items), [recording]);
  const linkRecording = canLinkRecording(recording);

  return (
    <>
      <div className="topbar">
        <div>
          <h2>New customer</h2>
          <p className="muted">
            {linkRecording
              ? "Save this customer and the recording will be linked automatically."
              : "Add a customer, boat, and notes."}
          </p>
        </div>
        <Link className="btn ghost" href="/customers">Back to customers</Link>
      </div>

      {recording && linkRecording ? (
        <div className="card pending-recording-card">
          <p className="muted" style={{ marginTop: 0 }}>This recording will be linked when you save</p>
          <h3 style={{ marginTop: 0 }}>{recording.title}</h3>
          <p className="muted">
            {recording.source} · {formatWhen(recording.recorded_at || recording.created_at)}
          </p>
          <RecordingAudio recording={recording} />
          {preview ? (
            <div className="recording-preview">
              <strong>{recording.summary ? "Summary" : "Transcript"}</strong>
              <p>{preview.length > 280 ? `${preview.slice(0, 280)}…` : preview}</p>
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
        </div>
      ) : null}
      {recording && !linkRecording ? (
        <p className="login-error">
          {recording.status === "archived"
            ? "That recording is archived, so it will not be linked. You can still create the customer."
            : `That recording is already assigned${recording.customer_name ? ` to ${recording.customer_name}` : ""}, so it will not be moved. You can still create the customer.`}
        </p>
      ) : null}
      {recordingLoadFailed ? (
        <p className="login-error">That recording could not be loaded. You can still create the customer without linking a recording.</p>
      ) : null}

      <form
        className="card"
        onSubmit={async (e) => {
          e.preventDefault();
          setError("");
          setBusy(true);
          let customerId = createdCustomerId;
          try {
            if (!customerId) {
              const created = await api<{ id: number }>("/api/customers", {
                method: "POST",
                body: JSON.stringify({
                  name: form.name,
                  email: form.email,
                  phone: form.phone,
                  notes: form.notes,
                  recordingId: linkRecording ? recordingId || undefined : undefined,
                }),
              });
              customerId = created.id;
              setCreatedCustomerId(customerId);
              if (linkRecording) notifyRecordingsChanged();
            }
            if (form.boat_name.trim()) {
              await api(`/api/customers/${customerId}/boats`, {
                method: "POST",
                body: JSON.stringify({
                  name: form.boat_name,
                  type: form.boat_type,
                  location: form.boat_location,
                }),
              });
            }
            window.location.href = `/customers/${customerId}`;
          } catch (err) {
            setError(
              customerId
                ? `${err instanceof Error ? err.message : "Could not save the boat"}. The customer is already saved; retry to add the boat.`
                : err instanceof Error
                  ? err.message
                  : "Could not save"
            );
            setBusy(false);
          }
        }}
      >
        <h3>Customer details</h3>
        {error ? <p className="login-error">{error}</p> : null}
        <div className="field"><label htmlFor="new-customer-name">Customer name</label><input id="new-customer-name" required value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} disabled={Boolean(createdCustomerId)} /></div>
        <div className="field"><label htmlFor="new-customer-email">Email</label><input id="new-customer-email" type="email" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} disabled={Boolean(createdCustomerId)} /></div>
        <div className="field"><label htmlFor="new-customer-phone">Phone</label><input id="new-customer-phone" value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} disabled={Boolean(createdCustomerId)} /></div>
        <div className="field"><label htmlFor="new-customer-boat-name">Boat name</label><input id="new-customer-boat-name" value={form.boat_name} onChange={(e) => setForm({ ...form, boat_name: e.target.value })} /></div>
        <div className="field"><label htmlFor="new-customer-boat-type">Boat type</label><input id="new-customer-boat-type" value={form.boat_type} onChange={(e) => setForm({ ...form, boat_type: e.target.value })} /></div>
        <div className="field"><label htmlFor="new-customer-boat-location">Boat location</label><input id="new-customer-boat-location" value={form.boat_location} onChange={(e) => setForm({ ...form, boat_location: e.target.value })} /></div>
        <div className="field"><label htmlFor="new-customer-notes">Notes</label><textarea id="new-customer-notes" value={form.notes} onChange={(e) => setForm({ ...form, notes: e.target.value })} disabled={Boolean(createdCustomerId)} /></div>
        <button className="btn gold" type="submit" disabled={busy || !ready}>
          {createdCustomerId
            ? "Retry boat and open customer"
            : linkRecording
              ? "Save customer and link recording"
              : "Save customer"}
        </button>
      </form>
    </>
  );
}
