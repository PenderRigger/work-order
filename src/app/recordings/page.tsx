"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { AssignRecordingModal } from "@/components/AssignRecordingModal";
import { BotImportSetup } from "@/components/BotImportSetup";
import { RecordingCard } from "@/components/RecordingCard";
import { api, notifyRecordingsChanged } from "@/lib/client";
import type { RecentCustomer, RecordingDetail, RecordingStatus } from "@/lib/types";

type Tab = RecordingStatus;

export default function RecordingsPage() {
  const [tab, setTab] = useState<Tab>("unassigned");
  const [recordings, setRecordings] = useState<RecordingDetail[]>([]);
  const [unassigned, setUnassigned] = useState<RecordingDetail[]>([]);
  const [recentCustomers, setRecentCustomers] = useState<RecentCustomer[]>([]);
  const [assigning, setAssigning] = useState<RecordingDetail | null>(null);
  const [uploadOpen, setUploadOpen] = useState(false);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [form, setForm] = useState({ title: "", transcript: "", summary: "", actionItems: "" });
  const [file, setFile] = useState<File | null>(null);
  const [uploadError, setUploadError] = useState("");
  const tabRequest = useRef(0);

  async function load(nextTab = tab) {
    const requestId = ++tabRequest.current;
    const inbox = await api<{ recordings: RecordingDetail[]; recentCustomers: RecentCustomer[]; unassignedCount: number }>(
      "/api/recordings/inbox"
    );
    const data = await api<{ recordings: RecordingDetail[] }>(`/api/recordings?status=${nextTab}`);
    if (requestId !== tabRequest.current) return inbox;
    setUnassigned(inbox.recordings);
    setRecentCustomers(inbox.recentCustomers);
    setRecordings(data.recordings);
    return inbox;
  }

  useEffect(() => {
    load("unassigned")
      .then((inbox) => {
        const params = new URLSearchParams(window.location.search);
        if (inbox.recordings[0] && (params.get("assign") === "1" || inbox.unassignedCount > 0)) {
          setAssigning(inbox.recordings[0]);
        }
      })
      .catch((err) => setError(err.message));
  }, []);

  const counts = useMemo(
    () => ({
      unassigned: unassigned.length,
    }),
    [unassigned.length]
  );

  async function changeTab(next: Tab) {
    setTab(next);
    const requestId = ++tabRequest.current;
    const data = await api<{ recordings: RecordingDetail[] }>(`/api/recordings?status=${next}`);
    if (requestId !== tabRequest.current) return;
    setRecordings(data.recordings);
  }

  async function refreshAfterAssign() {
    setAssigning(null);
    const inbox = await load(tab);
    if (inbox.recordings[0] && tab === "unassigned") {
      setAssigning(inbox.recordings[0]);
    }
  }

  return (
    <>
      <div className="topbar">
        <div>
          <h2>Recordings & Transcriptions</h2>
          <p className="muted">Import calls, assign them to a customer, and archive handled notes.</p>
        </div>
        <button
          className="btn gold"
          type="button"
          onClick={() => {
            setUploadError("");
            setUploadOpen(true);
          }}
        >
          Upload Recording
        </button>
      </div>
      {error ? <p>{error}</p> : null}

      {unassigned.length ? (
        <div className="recording-banner">
          <strong>
            {unassigned.length} new recording{unassigned.length === 1 ? "" : "s"} need{unassigned.length === 1 ? "s" : ""} a customer
          </strong>
          <button className="btn gold small" type="button" onClick={() => setAssigning(unassigned[0])}>
            Assign now
          </button>
        </div>
      ) : null}

      <div className="row recording-tabs">
        {([
          ["unassigned", "Inbox (Unassigned)"],
          ["assigned", "Assigned"],
          ["archived", "Archive"],
        ] as Array<[Tab, string]>).map(([value, label]) => (
          <button
            key={value}
            className={`btn ${tab === value ? "gold" : "ghost"}`}
            type="button"
            onClick={() => changeTab(value).catch((err) => setError(err.message))}
          >
            {label}
            {value === "unassigned" && counts.unassigned ? ` (${counts.unassigned})` : ""}
          </button>
        ))}
      </div>

      <div className="recording-list">
        {recordings.length === 0 ? <p className="muted">No recordings in this tab.</p> : null}
        {recordings.map((recording) => (
          <RecordingCard
            key={recording.id}
            recording={recording}
            onAssign={recording.status === "archived" ? undefined : setAssigning}
            onChange={() => load(tab).catch((err) => setError(err.message))}
          />
        ))}
      </div>

      <div style={{ marginTop: 16 }}>
        <BotImportSetup collapsible />
      </div>

      {uploadOpen ? (
        <div className="modal-backdrop" role="dialog" aria-modal="true">
          <form
            className="modal-card"
            onSubmit={async (e) => {
              e.preventDefault();
              setBusy(true);
              setError("");
              setUploadError("");
              try {
                const body = new FormData();
                if (file) body.append("audio", file);
                body.append("title", form.title);
                body.append("transcript", form.transcript);
                body.append("summary", form.summary);
                body.append("actionItems", form.actionItems);
                body.append("source", "manual");
                const created = await api<RecordingDetail>("/api/recordings", { method: "POST", body });
                setUploadOpen(false);
                setForm({ title: "", transcript: "", summary: "", actionItems: "" });
                setFile(null);
                setTab("unassigned");
                await load("unassigned");
                notifyRecordingsChanged();
                setAssigning(created);
              } catch (err) {
                setUploadError(err instanceof Error ? err.message : "Upload failed");
              } finally {
                setBusy(false);
              }
            }}
          >
            <h3>Upload recording</h3>
            {uploadError ? <p className="login-error">{uploadError}</p> : null}
            <div className="field">
              <label>Audio file</label>
              <input type="file" accept="audio/*,.m4a,.mp3,.wav,.webm,.ogg,.aac" onChange={(e) => setFile(e.target.files?.[0] || null)} />
            </div>
            <div className="field">
              <label>Title</label>
              <input value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} placeholder="Customer call" />
            </div>
            <div className="field">
              <label>Summary</label>
              <textarea value={form.summary} onChange={(e) => setForm({ ...form, summary: e.target.value })} />
            </div>
            <div className="field">
              <label>Transcript</label>
              <textarea value={form.transcript} onChange={(e) => setForm({ ...form, transcript: e.target.value })} />
            </div>
            <div className="field">
              <label>Action items</label>
              <textarea
                value={form.actionItems}
                onChange={(e) => setForm({ ...form, actionItems: e.target.value })}
                placeholder="One action item per line"
              />
            </div>
            <div className="row">
              <button className="btn gold" type="submit" disabled={busy}>Save and assign</button>
              <button className="btn ghost" type="button" onClick={() => setUploadOpen(false)}>Cancel</button>
            </div>
          </form>
        </div>
      ) : null}

      {assigning ? (
        <AssignRecordingModal
          recording={assigning}
          recentCustomers={recentCustomers}
          onClose={() => setAssigning(null)}
          onAssigned={() => refreshAfterAssign().catch((err) => setError(err.message))}
        />
      ) : null}
    </>
  );
}
