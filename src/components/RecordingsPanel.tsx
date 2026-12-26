"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { RecordingCard } from "@/components/RecordingCard";
import { api } from "@/lib/client";
import type { RecordingDetail } from "@/lib/types";

export function RecordingsPanel({
  customerId,
  workOrderId,
}: {
  customerId?: number;
  workOrderId?: number;
}) {
  const [recordings, setRecordings] = useState<RecordingDetail[]>([]);
  const [error, setError] = useState("");

  async function load() {
    const params = new URLSearchParams();
    if (workOrderId) params.set("workOrderId", String(workOrderId));
    else if (customerId) params.set("customerId", String(customerId));
    const data = await api<{ recordings: RecordingDetail[] }>(`/api/recordings?${params.toString()}`);
    setRecordings(data.recordings.filter((item) => item.status !== "archived"));
  }

  useEffect(() => {
    load().catch((err) => setError(err.message));
  }, [customerId, workOrderId]);

  return (
    <div className="card">
      <div className="row" style={{ justifyContent: "space-between", marginBottom: 10 }}>
        <h3 style={{ margin: 0 }}>Recordings & transcriptions</h3>
        <Link className="btn ghost small" href="/recordings">Open Recordings</Link>
      </div>
      {error ? <p>{error}</p> : null}
      {recordings.length === 0 ? <p className="muted">No linked recordings yet.</p> : null}
      {recordings.map((recording) => (
        <RecordingCard key={recording.id} recording={recording} onChange={load} />
      ))}
    </div>
  );
}
