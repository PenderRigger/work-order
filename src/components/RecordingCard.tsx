"use client";

import Link from "next/link";
import { useState } from "react";
import { RecordingAudio } from "@/components/RecordingAudio";
import { parseStoredActionItems } from "@/lib/action-items";
import { api, notifyRecordingsChanged } from "@/lib/client";
import { formatWhen } from "@/lib/format";
import type { RecordingDetail } from "@/lib/types";

export function RecordingCard({
  recording,
  onAssign,
  onChange,
}: {
  recording: RecordingDetail;
  onAssign?: (recording: RecordingDetail) => void;
  onChange: () => void;
}) {
  const [open, setOpen] = useState(false);
  const transcript = recording.transcript || "";
  const actionItems = parseStoredActionItems(recording.action_items);

  return (
    <article className="card recording-card">
      <button
        className="list-hit stacked recording-hit"
        type="button"
        onClick={() => onAssign?.(recording)}
        disabled={!onAssign}
      >
        <span className="row" style={{ justifyContent: "space-between", width: "100%" }}>
          <span>
            <strong>{recording.title}</strong>
            <span className="muted" style={{ display: "block" }}>
              {recording.source} · {formatWhen(recording.recorded_at || recording.created_at)}
              {recording.duration_seconds ? ` · ${Math.round(recording.duration_seconds)}s` : ""}
            </span>
          </span>
          <span className={`badge recording-status ${recording.status}`}>{recording.status}</span>
        </span>
      </button>
      <div className="row" style={{ margin: "10px 0" }}>
        {recording.customer_id ? (
          <Link className="badge" style={{ background: "#0A1B2E" }} href={`/customers/${recording.customer_id}`}>
            {recording.customer_name}
            {recording.boat_name ? ` · ${recording.boat_name}` : ""}
          </Link>
        ) : (
          <span className="badge" style={{ background: "#C9A227", color: "#0A1B2E" }}>Needs customer</span>
        )}
        {recording.work_order_id ? (
          <Link className="badge" style={{ background: "#1B3654" }} href={`/work-orders/${recording.work_order_id}`}>
            {recording.wo_number} {recording.work_order_title}
          </Link>
        ) : null}
      </div>
      <RecordingAudio recording={recording} />
      {recording.summary ? <p>{recording.summary}</p> : null}
      {actionItems.length ? (
        <div className="recording-action-items">
          <strong>Action items</strong>
          <ul className="action-item-list">
            {actionItems.map((item, index) => (
              <li key={`${index}-${item}`}>{item}</li>
            ))}
          </ul>
        </div>
      ) : null}
      {transcript ? (
        <div>
          <p className="recording-transcript">{open ? transcript : `${transcript.slice(0, 220)}${transcript.length > 220 ? "…" : ""}`}</p>
          {transcript.length > 220 ? (
            <button className="btn ghost small" type="button" onClick={() => setOpen((value) => !value)}>
              {open ? "Hide transcript" : "Show full transcript"}
            </button>
          ) : null}
        </div>
      ) : (
        <p className="muted">No transcript yet.</p>
      )}
      <div className="row" style={{ marginTop: 12 }}>
        {onAssign ? (
          <button className="btn gold small" type="button" onClick={() => onAssign(recording)}>
            {recording.status === "unassigned" ? "Assign" : "Reassign"}
          </button>
        ) : null}
        {recording.status === "archived" ? (
          <button
            className="btn ghost small"
            type="button"
            onClick={async () => {
              await api(`/api/recordings/${recording.id}`, { method: "PATCH", body: JSON.stringify({ action: "unarchive" }) });
              notifyRecordingsChanged();
              onChange();
            }}
          >
            Unarchive
          </button>
        ) : (
          <button
            className="btn ghost small"
            type="button"
            onClick={async () => {
              await api(`/api/recordings/${recording.id}`, { method: "PATCH", body: JSON.stringify({ action: "archive" }) });
              notifyRecordingsChanged();
              onChange();
            }}
          >
            Archive
          </button>
        )}
        <button
          className="btn danger small"
          type="button"
          onClick={async () => {
            if (!confirm("Delete this recording?")) return;
            await api(`/api/recordings/${recording.id}`, { method: "DELETE" });
            notifyRecordingsChanged();
            onChange();
          }}
        >
          Delete
        </button>
      </div>
    </article>
  );
}
