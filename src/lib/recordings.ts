import { randomUUID } from "crypto";
import fs from "fs";
import path from "path";
import { serializeActionItems } from "./action-items";
import { getDb } from "./db";
import { nowISO } from "./format";
import { RECORDINGS_DIR, ensureDataDirs } from "./paths";
import type { RecentCustomer, Recording, RecordingDetail, RecordingStatus } from "./types";

export const RECORDING_MAX_BYTES = 100 * 1024 * 1024;

const AUDIO_EXT = new Set([".mp3", ".m4a", ".wav", ".aac", ".ogg", ".webm", ".mp4", ".flac", ".caf", ".3gp"]);

export type RecordingInput = {
  title?: string | null;
  source?: string | null;
  externalId?: string | null;
  recordedAt?: string | null;
  durationSeconds?: number | string | null;
  audioUrl?: string | null;
  transcript?: string | null;
  summary?: string | null;
  actionItems?: unknown;
  customerId?: number | string | null;
  workOrderId?: number | string | null;
};

const DETAIL_SELECT = `
  SELECT r.*,
         c.name as customer_name,
         w.wo_number as wo_number,
         w.title as work_order_title,
         COALESCE(
           (SELECT b.name FROM boats b WHERE b.id = w.boat_id),
           (SELECT b2.name FROM boats b2 WHERE b2.customer_id = r.customer_id ORDER BY b2.id LIMIT 1)
         ) as boat_name
  FROM recordings r
  LEFT JOIN customers c ON c.id = r.customer_id
  LEFT JOIN work_orders w ON w.id = r.work_order_id
`;

function asDetail(row: RecordingDetail | undefined): RecordingDetail | null {
  if (!row) return null;
  return {
    ...row,
    action_items: row.action_items ?? null,
    has_audio: Boolean(row.audio_filename || row.audio_url),
  };
}

function optionalId(value: number | string | null | undefined) {
  if (value === undefined || value === null || value === "") return null;
  const id = Number(value);
  return Number.isInteger(id) && id > 0 ? id : null;
}

function optionalNumber(value: number | string | null | undefined) {
  if (value === undefined || value === null || value === "") return null;
  const n = Number(value);
  return Number.isFinite(n) ? n : null;
}

function cleanText(value: string | null | undefined) {
  const text = (value || "").trim();
  return text ? text : null;
}

const SAFE_AUDIO_MIME = new Set([
  "audio/mpeg",
  "audio/mp3",
  "audio/mp4",
  "audio/m4a",
  "audio/x-m4a",
  "audio/wav",
  "audio/wave",
  "audio/x-wav",
  "audio/aac",
  "audio/ogg",
  "audio/webm",
  "audio/flac",
  "audio/x-caf",
  "audio/3gpp",
  "video/webm",
  "video/mp4",
  "application/ogg",
]);

export function isAllowedAudio(file: { name: string; type: string }) {
  const mime = (file.type || "").toLowerCase();
  if (mime) return SAFE_AUDIO_MIME.has(mime);
  const ext = path.extname(file.name || "").toLowerCase();
  return AUDIO_EXT.has(ext);
}

export function safeAudioMime(mime: string | null | undefined, filename?: string | null) {
  const value = (mime || "").toLowerCase();
  if (SAFE_AUDIO_MIME.has(value)) return value;
  return guessMime(filename || "");
}

export function saveRecordingAudio(file: { name: string; type: string }, bytes: Buffer) {
  ensureDataDirs();
  const safeName = file.name.replace(/[^a-zA-Z0-9._-]/g, "_") || "recording";
  const stored = `${randomUUID()}-${safeName}`;
  fs.writeFileSync(path.join(RECORDINGS_DIR, stored), bytes);
  return {
    audio_filename: stored,
    audio_mime: safeAudioMime(file.type, file.name),
  };
}

export function deleteRecordingAudioFile(filename: string | null | undefined) {
  if (!filename) return;
  const filePath = recordingAudioPath(filename);
  if (fs.existsSync(filePath)) fs.unlinkSync(filePath);
}

function guessMime(name: string) {
  const ext = path.extname(name).toLowerCase();
  if (ext === ".mp3") return "audio/mpeg";
  if (ext === ".m4a" || ext === ".mp4") return "audio/mp4";
  if (ext === ".wav") return "audio/wav";
  if (ext === ".ogg") return "audio/ogg";
  if (ext === ".webm") return "audio/webm";
  if (ext === ".aac") return "audio/aac";
  if (ext === ".flac") return "audio/flac";
  if (ext === ".caf") return "audio/x-caf";
  if (ext === ".3gp") return "audio/3gpp";
  return "application/octet-stream";
}

export function recordingAudioPath(filename: string) {
  return path.join(RECORDINGS_DIR, filename);
}

export function getRecording(id: number) {
  const row = getDb().prepare(`${DETAIL_SELECT} WHERE r.id = ?`).get(id) as RecordingDetail | undefined;
  return asDetail(row);
}

export function findRecordingByExternalId(source: string, externalId: string) {
  const row = getDb()
    .prepare(`${DETAIL_SELECT} WHERE r.source = ? AND r.external_id = ?`)
    .get(source, externalId) as RecordingDetail | undefined;
  return asDetail(row);
}

export function listRecordings(filters: {
  status?: RecordingStatus | "";
  customerId?: number;
  workOrderId?: number;
} = {}) {
  const clauses: string[] = [];
  const params: (string | number)[] = [];
  if (filters.status) {
    clauses.push(`r.status = ?`);
    params.push(filters.status);
  }
  if (filters.customerId) {
    clauses.push(`r.customer_id = ?`);
    params.push(filters.customerId);
  }
  if (filters.workOrderId) {
    clauses.push(`r.work_order_id = ?`);
    params.push(filters.workOrderId);
  }
  const where = clauses.length ? `WHERE ${clauses.join(" AND ")}` : "";
  const rows = getDb()
    .prepare(`${DETAIL_SELECT} ${where} ORDER BY COALESCE(r.recorded_at, r.created_at) DESC, r.id DESC`)
    .all(...params) as RecordingDetail[];
  return rows.map((row) => asDetail(row)!);
}

export function countUnassignedRecordings() {
  return (getDb().prepare(`SELECT COUNT(*) as n FROM recordings WHERE status = 'unassigned'`).get() as { n: number }).n;
}

export function listRecentCustomers(limit = 8) {
  return getDb()
    .prepare(
      `SELECT c.id, c.name, c.email, c.phone,
              (SELECT b.name FROM boats b WHERE b.customer_id = c.id ORDER BY b.updated_at DESC, b.id DESC LIMIT 1) as boat_name,
              COALESCE(
                (SELECT MAX(w.updated_at) FROM work_orders w WHERE w.customer_id = c.id),
                c.updated_at
              ) as last_active_at
       FROM customers c
       ORDER BY last_active_at DESC, c.name
       LIMIT ?`
    )
    .all(limit) as RecentCustomer[];
}

function resolveLinks(customerId: number | null, workOrderId: number | null) {
  const db = getDb();
  if (workOrderId) {
    const job = db.prepare(`SELECT id, customer_id FROM work_orders WHERE id = ?`).get(workOrderId) as
      | { id: number; customer_id: number }
      | undefined;
    if (!job) throw new Error("Work order not found");
    if (customerId && customerId !== job.customer_id) {
      throw new Error("Work order does not belong to that customer");
    }
    return { customerId: job.customer_id, workOrderId: job.id };
  }
  if (customerId) {
    const customer = db.prepare(`SELECT id FROM customers WHERE id = ?`).get(customerId) as { id: number } | undefined;
    if (!customer) throw new Error("Customer not found");
    return { customerId, workOrderId: null };
  }
  return { customerId: null, workOrderId: null };
}

export function createRecording(
  input: RecordingInput,
  audio?: { audio_filename: string; audio_mime: string | null } | null
) {
  const source = cleanText(input.source) || "manual";
  const externalId = cleanText(input.externalId);
  if (externalId) {
    const existing = findRecordingByExternalId(source, externalId);
    if (existing) {
      const incomingActionItems = serializeActionItems(input.actionItems);
      const shouldAttachAudio = Boolean(audio?.audio_filename && !existing.audio_filename);
      const shouldBackfill =
        shouldAttachAudio ||
        (!existing.transcript && cleanText(input.transcript)) ||
        (!existing.summary && cleanText(input.summary)) ||
        (!existing.action_items && incomingActionItems);
      if (shouldBackfill) {
        getDb()
          .prepare(
            `UPDATE recordings
             SET audio_filename = COALESCE(audio_filename, ?),
                 audio_mime = COALESCE(audio_mime, ?),
                 transcript = COALESCE(NULLIF(transcript, ''), ?),
                 summary = COALESCE(NULLIF(summary, ''), ?),
                 action_items = COALESCE(NULLIF(action_items, ''), ?),
                 updated_at = ?
             WHERE id = ?`
          )
          .run(
            shouldAttachAudio ? audio?.audio_filename || null : null,
            shouldAttachAudio ? audio?.audio_mime || null : null,
            cleanText(input.transcript),
            cleanText(input.summary),
            incomingActionItems,
            nowISO(),
            existing.id
          );
        return {
          recording: getRecording(existing.id)!,
          duplicate: true,
          unusedAudio: shouldAttachAudio ? null : audio?.audio_filename || null,
        };
      }
      return { recording: existing, duplicate: true, unusedAudio: audio?.audio_filename || null };
    }
  }

  const links = resolveLinks(optionalId(input.customerId), optionalId(input.workOrderId));
  const status: RecordingStatus = links.customerId ? "assigned" : "unassigned";
  const ts = nowISO();
  const title =
    cleanText(input.title) ||
    (audio?.audio_filename ? "Untitled recording" : cleanText(input.transcript)?.slice(0, 80) || "Untitled recording");

  const result = getDb()
    .prepare(
      `INSERT INTO recordings (
         title, source, external_id, recorded_at, duration_seconds, audio_filename, audio_mime, audio_url,
         transcript, summary, action_items, status, customer_id, work_order_id, created_at, updated_at, archived_at
       ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, NULL)`
    )
    .run(
      title,
      source,
      externalId,
      cleanText(input.recordedAt) || ts,
      optionalNumber(input.durationSeconds),
      audio?.audio_filename || null,
      audio?.audio_mime || null,
      cleanText(input.audioUrl),
      cleanText(input.transcript),
      cleanText(input.summary),
      serializeActionItems(input.actionItems),
      status,
      links.customerId,
      links.workOrderId,
      ts,
      ts
    );
  return { recording: getRecording(Number(result.lastInsertRowid))!, duplicate: false };
}

export function assignRecording(id: number, customerId: number, workOrderId?: number | null) {
  const current = getRecording(id);
  if (!current) return null;
  const links = resolveLinks(customerId, workOrderId ?? null);
  getDb()
    .prepare(
      `UPDATE recordings
       SET customer_id = ?, work_order_id = ?, status = 'assigned', archived_at = NULL, updated_at = ?
       WHERE id = ?`
    )
    .run(links.customerId, links.workOrderId, nowISO(), id);
  getDb().prepare(`UPDATE customers SET updated_at = ? WHERE id = ?`).run(nowISO(), links.customerId);
  return getRecording(id);
}

export function archiveRecording(id: number) {
  const current = getRecording(id);
  if (!current) return null;
  const ts = nowISO();
  getDb()
    .prepare(`UPDATE recordings SET status = 'archived', archived_at = ?, updated_at = ? WHERE id = ?`)
    .run(ts, ts, id);
  return getRecording(id);
}

export function unarchiveRecording(id: number) {
  const current = getRecording(id);
  if (!current) return null;
  const status: RecordingStatus = current.customer_id ? "assigned" : "unassigned";
  getDb()
    .prepare(`UPDATE recordings SET status = ?, archived_at = NULL, updated_at = ? WHERE id = ?`)
    .run(status, nowISO(), id);
  return getRecording(id);
}

export function updateRecording(
  id: number,
  input: Partial<{
    title: string;
    transcript: string | null;
    summary: string | null;
    action_items: unknown;
    recorded_at: string | null;
  }>
) {
  const current = getDb().prepare(`SELECT * FROM recordings WHERE id = ?`).get(id) as Recording | undefined;
  if (!current) return null;
  getDb()
    .prepare(`UPDATE recordings SET title = ?, transcript = ?, summary = ?, action_items = ?, recorded_at = ?, updated_at = ? WHERE id = ?`)
    .run(
      input.title?.trim() || current.title,
      input.transcript === undefined ? current.transcript : cleanText(input.transcript),
      input.summary === undefined ? current.summary : cleanText(input.summary),
      input.action_items === undefined ? current.action_items : serializeActionItems(input.action_items),
      input.recorded_at === undefined ? current.recorded_at : cleanText(input.recorded_at),
      nowISO(),
      id
    );
  return getRecording(id);
}

export function deleteRecording(id: number) {
  const current = getDb().prepare(`SELECT * FROM recordings WHERE id = ?`).get(id) as Recording | undefined;
  if (!current) return false;
  deleteRecordingAudioFile(current.audio_filename);
  getDb().prepare(`DELETE FROM recordings WHERE id = ?`).run(id);
  return true;
}

export function unlinkRecordingsForCustomer(customerId: number) {
  getDb()
    .prepare(
      `UPDATE recordings
       SET customer_id = NULL,
           work_order_id = NULL,
           status = CASE WHEN status = 'archived' THEN 'archived' ELSE 'unassigned' END,
           updated_at = ?
       WHERE customer_id = ?`
    )
    .run(nowISO(), customerId);
}

export function unlinkRecordingsForWorkOrder(workOrderId: number) {
  getDb()
    .prepare(`UPDATE recordings SET work_order_id = NULL, updated_at = ? WHERE work_order_id = ?`)
    .run(nowISO(), workOrderId);
}

function readActionItems(source: Record<string, unknown> | FormData) {
  if (source instanceof FormData) {
    const values = [...source.getAll("actionItems"), ...source.getAll("action_items")].filter(
      (value): value is string => typeof value === "string" && Boolean(value.trim())
    );
    if (values.length > 1) return values;
    return values[0] || null;
  }
  if (source.actionItems !== undefined && source.actionItems !== null) return source.actionItems;
  if (source.action_items !== undefined && source.action_items !== null) return source.action_items;
  return null;
}

export function parseRecordingFields(source: Record<string, unknown> | FormData): RecordingInput {
  const read = (key: string) => {
    if (source instanceof FormData) {
      const value = source.get(key);
      return typeof value === "string" ? value : null;
    }
    const value = source[key];
    if (value === undefined || value === null) return null;
    return String(value);
  };
  return {
    title: read("title"),
    source: read("source"),
    externalId: read("externalId") || read("external_id"),
    recordedAt: read("recordedAt") || read("recorded_at"),
    durationSeconds: read("durationSeconds") || read("duration_seconds"),
    audioUrl: read("audioUrl") || read("audio_url"),
    transcript: read("transcript"),
    summary: read("summary"),
    actionItems: readActionItems(source),
    customerId: read("customerId") || read("customer_id"),
    workOrderId: read("workOrderId") || read("work_order_id"),
  };
}

export function recordingHasContent(input: RecordingInput, hasFile: boolean) {
  return Boolean(
    hasFile ||
      cleanText(input.transcript) ||
      cleanText(input.summary) ||
      serializeActionItems(input.actionItems) ||
      cleanText(input.audioUrl) ||
      cleanText(input.title)
  );
}
