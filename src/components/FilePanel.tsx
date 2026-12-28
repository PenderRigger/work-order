"use client";

import { useRef, useState } from "react";
import { api } from "@/lib/client";
import type { StoredFile } from "@/lib/types";

export function FilePanel({
  files,
  customerId,
  boatId,
  workOrderId,
  onChange,
}: {
  files: StoredFile[];
  customerId?: number;
  boatId?: number;
  workOrderId?: number;
  onChange: () => void;
}) {
  const cameraRef = useRef<HTMLInputElement>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function upload(list: FileList | null) {
    if (!list?.length) return;
    setBusy(true);
    setError("");
    try {
      for (const file of Array.from(list)) {
        const form = new FormData();
        form.append("file", file);
        if (customerId) form.append("customerId", String(customerId));
        if (boatId) form.append("boatId", String(boatId));
        if (workOrderId) form.append("workOrderId", String(workOrderId));
        await api("/api/files", { method: "POST", body: form });
      }
      onChange();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Upload failed");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="card">
      <div className="row" style={{ justifyContent: "space-between", marginBottom: 12 }}>
        <h3 style={{ margin: 0 }}>Files & Photos</h3>
        <div className="row">
          <button className="btn gold small" type="button" onClick={() => cameraRef.current?.click()} disabled={busy}>
            Camera
          </button>
          <button className="btn ghost small" type="button" onClick={() => fileRef.current?.click()} disabled={busy}>
            Upload
          </button>
        </div>
      </div>
      <input
        ref={cameraRef}
        type="file"
        accept="image/*"
        capture="environment"
        hidden
        onChange={(e) => upload(e.target.files)}
      />
      <input
        ref={fileRef}
        type="file"
        accept="image/*,.pdf,.doc,.docx,.xls,.xlsx,.csv,.txt"
        multiple
        hidden
        onChange={(e) => upload(e.target.files)}
      />
      {error ? <p style={{ color: "var(--danger)" }}>{error}</p> : null}
      {files.length === 0 ? <p className="muted">No photos or documents yet.</p> : null}
      <div className="file-grid">
        {files.map((file) => {
          const isImage = (file.mime_type || "").startsWith("image/");
          return (
            <div className="file-tile" key={file.id}>
              <a className="file-open" href={`/api/files/${file.id}`} target="_blank" rel="noreferrer">
                {isImage ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={`/api/files/${file.id}`} alt={file.original_name} />
                ) : (
                  <div className="file-doc">DOC</div>
                )}
                <div className="meta-name">{file.original_name}</div>
              </a>
              <div className="meta">
                <div className="row" style={{ marginTop: 6 }}>
                  <a className="btn ghost small" href={`/api/files/${file.id}?download=1`}>
                    Download
                  </a>
                  <button
                    className="btn danger small"
                    type="button"
                    onClick={async () => {
                      await api(`/api/files/${file.id}`, { method: "DELETE" });
                      onChange();
                    }}
                  >
                    Delete
                  </button>
                </div>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
