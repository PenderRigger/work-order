"use client";

import Link from "next/link";
import { useEffect, useMemo, useRef, useState } from "react";
import { RecordingAudio } from "@/components/RecordingAudio";
import { parseStoredActionItems } from "@/lib/action-items";
import { api, notifyRecordingsChanged } from "@/lib/client";
import { formatWhen } from "@/lib/format";
import type { RecordingDetail } from "@/lib/types";

type CustomerForm = {
  name: string;
  email: string;
  phone: string;
  address: string;
  notes: string;
  boat_name: string;
  boat_type: string;
  boat_location: string;
};

type Draft = {
  requestId: string;
  customerId?: number;
  skippedLink?: boolean;
  form: CustomerForm;
};

const EMPTY_FORM: CustomerForm = {
  name: "",
  email: "",
  phone: "",
  address: "",
  notes: "",
  boat_name: "",
  boat_type: "",
  boat_location: "",
};

function canLinkRecording(recording: RecordingDetail | null) {
  return Boolean(recording && recording.status === "unassigned" && !recording.customer_id);
}

function draftKey(recordingId: number | null) {
  return `new-customer-draft-${recordingId || "none"}`;
}

function newRequestId() {
  if (typeof crypto !== "undefined" && crypto.randomUUID) return crypto.randomUUID();
  return `req-${Date.now()}-${Math.random().toString(16).slice(2)}`;
}

function readDraft(recordingId: number | null): Draft | null {
  try {
    const raw = window.sessionStorage.getItem(draftKey(recordingId));
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Draft;
    if (!parsed?.requestId || !parsed.form) return null;
    return parsed;
  } catch {
    return null;
  }
}

function writeDraft(recordingId: number | null, draft: Draft) {
  window.sessionStorage.setItem(draftKey(recordingId), JSON.stringify(draft));
}

function clearDraft(recordingId: number | null) {
  window.sessionStorage.removeItem(draftKey(recordingId));
}

export default function NewCustomerPage() {
  const [recordingId, setRecordingId] = useState<number | null>(null);
  const [recording, setRecording] = useState<RecordingDetail | null>(null);
  const [createdCustomerId, setCreatedCustomerId] = useState<number | null>(null);
  const [requestId, setRequestId] = useState("");
  const [form, setForm] = useState<CustomerForm>(EMPTY_FORM);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [ready, setReady] = useState(false);
  const [recordingLoadFailed, setRecordingLoadFailed] = useState(false);
  const [skippedLink, setSkippedLink] = useState(false);
  const draftClosed = useRef(false);

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const id = Number(params.get("recordingId") || params.get("recording_id") || "");
    const name = (params.get("name") || "").trim();
    const nextRecordingId = Number.isInteger(id) && id > 0 ? id : null;
    const draft = readDraft(nextRecordingId);
    const nextRequestId = draft?.requestId || newRequestId();
    setRequestId(nextRequestId);
    setForm({
      ...EMPTY_FORM,
      ...(draft?.form || {}),
      name: draft?.form.name || name,
    });
    if (draft?.customerId) setCreatedCustomerId(draft.customerId);
    if (draft?.skippedLink) setSkippedLink(true);
    writeDraft(nextRecordingId, {
      requestId: nextRequestId,
      customerId: draft?.customerId,
      skippedLink: draft?.skippedLink,
      form: {
        ...EMPTY_FORM,
        ...(draft?.form || {}),
        name: draft?.form.name || name,
      },
    });
    if (nextRecordingId) {
      setRecordingId(nextRecordingId);
      api<RecordingDetail>(`/api/recordings/${nextRecordingId}`)
        .then(setRecording)
        .catch(() => {
          setRecording(null);
          setRecordingLoadFailed(true);
        })
        .finally(() => setReady(true));
      return;
    }
    setReady(true);
  }, []);

  useEffect(() => {
    if (!requestId || draftClosed.current) return;
    writeDraft(recordingId, {
      requestId,
      customerId: createdCustomerId || undefined,
      skippedLink,
      form,
    });
  }, [createdCustomerId, form, recordingId, requestId, skippedLink]);

  const preview = useMemo(() => recording?.summary || recording?.transcript || "", [recording]);
  const actionItems = useMemo(() => parseStoredActionItems(recording?.action_items), [recording]);
  const linkRecording = canLinkRecording(recording);

  async function loadRecording(id: number) {
    return api<RecordingDetail>(`/api/recordings/${id}`);
  }

  async function recordingLinkedToCustomer(id: number, customerId: number) {
    try {
      const latest = await loadRecording(id);
      setRecording(latest);
      return latest.customer_id === customerId;
    } catch {
      try {
        const data = await api<{ recordings: { id: number }[] }>(`/api/recordings?customerId=${customerId}`);
        return data.recordings.some((row) => row.id === id);
      } catch {
        return false;
      }
    }
  }

  async function createCustomerRecord(linkId: number | null) {
    return api<{ id: number }>("/api/customers", {
      method: "POST",
      body: JSON.stringify({
        name: form.name,
        email: form.email,
        phone: form.phone,
        address: form.address,
        notes: form.notes,
        recordingId: linkId || undefined,
        clientRequestId: requestId,
      }),
    });
  }

  return (
    <>
      <div className="topbar">
        <div>
          <h2>New customer</h2>
          <p className="muted">
            {linkRecording || (recordingId && !recordingLoadFailed && !recording)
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
        <p className="login-error">That recording could not be loaded. Saving will still try to link it if it is available.</p>
      ) : null}

      <form
        className="card"
        onSubmit={async (e) => {
          e.preventDefault();
          setError("");
          setBusy(true);
          let customerId = createdCustomerId;
          let nextSkippedLink = skippedLink;
          try {
            if (!customerId) {
              let shouldLink = Boolean(recordingId) && (linkRecording || recordingLoadFailed || !recording);
              if (recordingId) {
                try {
                  const latest = await loadRecording(recordingId);
                  setRecording(latest);
                  setRecordingLoadFailed(false);
                  shouldLink = canLinkRecording(latest);
                } catch (err) {
                  const missing = err instanceof Error && /not found/i.test(err.message);
                  shouldLink = Boolean(recordingId) && !missing;
                  if (missing) {
                    setRecording(null);
                    setRecordingLoadFailed(true);
                  }
                }
              }
              try {
                const created = await createCustomerRecord(shouldLink ? recordingId : null);
                customerId = created.id;
                if (shouldLink && recordingId) {
                  const linked = await recordingLinkedToCustomer(recordingId, customerId);
                  nextSkippedLink = !linked;
                  if (linked) notifyRecordingsChanged();
                } else if (recordingId) {
                  nextSkippedLink = true;
                }
              } catch (err) {
                if (!shouldLink || !recordingId) throw err;
                try {
                  const created = await createCustomerRecord(recordingId);
                  customerId = created.id;
                  const linked = await recordingLinkedToCustomer(recordingId, customerId);
                  nextSkippedLink = !linked;
                  if (linked) notifyRecordingsChanged();
                } catch (retryErr) {
                  let latest: RecordingDetail | null = null;
                  try {
                    latest = await loadRecording(recordingId);
                    setRecording(latest);
                  } catch {
                    latest = null;
                  }
                  if (canLinkRecording(latest)) throw retryErr;
                  const created = await createCustomerRecord(null);
                  customerId = created.id;
                  const linked = await recordingLinkedToCustomer(recordingId, customerId);
                  nextSkippedLink = !linked;
                  if (linked) notifyRecordingsChanged();
                }
              }
              setCreatedCustomerId(customerId);
              setSkippedLink(nextSkippedLink);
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
            draftClosed.current = true;
            clearDraft(recordingId);
            window.location.href = nextSkippedLink
              ? `/customers/${customerId}?recordingLink=skipped`
              : `/customers/${customerId}`;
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
        <div className="field"><label htmlFor="new-customer-address">Address</label><input id="new-customer-address" value={form.address} onChange={(e) => setForm({ ...form, address: e.target.value })} disabled={Boolean(createdCustomerId)} /></div>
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
