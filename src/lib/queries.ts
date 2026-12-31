import { randomUUID } from "crypto";
import fs from "fs";
import path from "path";
import { getDb, getSetting, nextEstimateNumber, nextWorkOrderNumber, touchWorkOrder } from "./db";
import { normalizeJobKind, type JobKind } from "./job-kind";
import { unlinkRecordingsForCustomer, unlinkRecordingsForWorkOrder } from "./recordings";
import { nowISO, todayISO } from "./format";
import { UPLOADS_DIR, ensureDataDirs } from "./paths";
import { calculateTotals } from "./totals";
import type {
  Boat,
  CatalogItem,
  Customer,
  LaborEntry,
  LineItem,
  PriceList,
  Status,
  StoredFile,
  WorkOrder,
  WorkOrderDetail,
  Yard,
} from "./types";
import type { CalendarJob } from "./ics";

export function listStatuses(options: { includeInactive?: boolean } = {}) {
  if (options.includeInactive) {
    return getDb()
      .prepare(`SELECT * FROM statuses ORDER BY sort_order, name`)
      .all() as Status[];
  }
  return getDb()
    .prepare(`SELECT * FROM statuses WHERE IFNULL(is_active, 1) = 1 ORDER BY sort_order, name`)
    .all() as Status[];
}

export function statusIdBySlug(slug: string) {
  const row = getDb().prepare(`SELECT id FROM statuses WHERE slug = ?`).get(slug) as { id: number } | undefined;
  return row?.id ?? null;
}

export function listCustomers(search = "") {
  const q = `%${search.trim()}%`;
  if (!search.trim()) {
    return getDb()
      .prepare(
        `SELECT c.*,
          (SELECT COUNT(*) FROM boats b WHERE b.customer_id = c.id) as boat_count,
          (SELECT COUNT(*) FROM work_orders w WHERE w.customer_id = c.id AND IFNULL(w.kind, 'work_order') = 'work_order') as work_order_count,
          (SELECT b.name FROM boats b WHERE b.customer_id = c.id ORDER BY b.id LIMIT 1) as boat_name
         FROM customers c
         ORDER BY c.name`
      )
      .all();
  }
  return getDb()
    .prepare(
      `SELECT c.*,
        (SELECT COUNT(*) FROM boats b WHERE b.customer_id = c.id) as boat_count,
        (SELECT COUNT(*) FROM work_orders w WHERE w.customer_id = c.id AND IFNULL(w.kind, 'work_order') = 'work_order') as work_order_count,
        (SELECT b.name FROM boats b WHERE b.customer_id = c.id ORDER BY b.id LIMIT 1) as boat_name
       FROM customers c
       WHERE c.name LIKE ? OR IFNULL(c.email,'') LIKE ? OR IFNULL(c.phone,'') LIKE ?
          OR EXISTS (
            SELECT 1 FROM boats b
            WHERE b.customer_id = c.id
              AND (b.name LIKE ? OR IFNULL(b.type,'') LIKE ? OR IFNULL(b.location,'') LIKE ?)
          )
       ORDER BY c.name`
    )
    .all(q, q, q, q, q, q);
}

export function getCustomer(id: number) {
  const customer = getDb().prepare(`SELECT * FROM customers WHERE id = ?`).get(id) as Customer | undefined;
  if (!customer) return null;
  const boats = getDb()
    .prepare(`SELECT * FROM boats WHERE customer_id = ? ORDER BY name`)
    .all(id) as Boat[];
  const workOrders = listWorkOrders({ customerId: id, kind: "all" });
  const files = getDb()
    .prepare(`SELECT * FROM files WHERE customer_id = ? OR boat_id IN (SELECT id FROM boats WHERE customer_id = ?) ORDER BY created_at DESC`)
    .all(id, id) as StoredFile[];
  return { ...customer, boats, work_orders: workOrders, files };
}

export function getCustomerIdByCreateRequest(requestId: string) {
  const row = getDb()
    .prepare(`SELECT customer_id FROM customer_create_requests WHERE request_id = ?`)
    .get(requestId) as { customer_id: number } | undefined;
  return row?.customer_id ?? null;
}

export function rememberCustomerCreateRequest(requestId: string, customerId: number) {
  getDb()
    .prepare(
      `INSERT INTO customer_create_requests (request_id, customer_id, created_at)
       VALUES (?, ?, ?)
       ON CONFLICT(request_id) DO NOTHING`
    )
    .run(requestId, customerId, nowISO());
}

export function createCustomer(input: { name: string; email?: string; phone?: string; address?: string; notes?: string }) {
  const ts = nowISO();
  const result = getDb()
    .prepare(
      `INSERT INTO customers (name, email, phone, address, notes, is_sample, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, 0, ?, ?)`
    )
    .run(input.name.trim(), input.email || null, input.phone || null, input.address || null, input.notes || null, ts, ts);
  return getCustomer(Number(result.lastInsertRowid));
}

export function updateCustomer(
  id: number,
  input: { name?: string; email?: string; phone?: string; address?: string; notes?: string }
) {
  const current = getDb().prepare(`SELECT * FROM customers WHERE id = ?`).get(id) as Customer | undefined;
  if (!current) return null;
  getDb()
    .prepare(
      `UPDATE customers SET name = ?, email = ?, phone = ?, address = ?, notes = ?, is_sample = 0, updated_at = ? WHERE id = ?`
    )
    .run(
      input.name ?? current.name,
      input.email ?? current.email,
      input.phone ?? current.phone,
      input.address === undefined ? current.address : input.address || null,
      input.notes ?? current.notes,
      nowISO(),
      id
    );
  return getCustomer(id);
}

export function yardLocationText(yard: Pick<Yard, "name" | "address">) {
  const address = yard.address?.trim();
  return address ? `${yard.name}, ${address}` : yard.name;
}

export function listYards() {
  return getDb()
    .prepare(`SELECT * FROM yards ORDER BY name COLLATE NOCASE, id`)
    .all() as Yard[];
}

export function getYard(id: number) {
  return (getDb().prepare(`SELECT * FROM yards WHERE id = ?`).get(id) as Yard | undefined) ?? null;
}

function cleanYardKind(value: string | undefined) {
  return value === "marina" ? "marina" : "boatyard";
}

export function createYard(input: {
  name: string;
  kind?: string;
  address?: string;
  phone?: string;
  email?: string;
  website?: string;
  poc_name?: string;
  poc_role?: string;
  poc_phone?: string;
  poc_email?: string;
  notes?: string;
}) {
  const ts = nowISO();
  const result = getDb()
    .prepare(
      `INSERT INTO yards
        (name, kind, address, phone, email, website, poc_name, poc_role, poc_phone, poc_email, notes, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    )
    .run(
      input.name.trim(),
      cleanYardKind(input.kind),
      input.address?.trim() || null,
      input.phone?.trim() || null,
      input.email?.trim() || null,
      input.website?.trim() || null,
      input.poc_name?.trim() || null,
      input.poc_role?.trim() || null,
      input.poc_phone?.trim() || null,
      input.poc_email?.trim() || null,
      input.notes?.trim() || null,
      ts,
      ts
    );
  return getYard(Number(result.lastInsertRowid));
}

export function updateYard(
  id: number,
  input: Partial<{
    name: string;
    kind: string;
    address: string | null;
    phone: string | null;
    email: string | null;
    website: string | null;
    poc_name: string | null;
    poc_role: string | null;
    poc_phone: string | null;
    poc_email: string | null;
    notes: string | null;
  }>
) {
  const current = getYard(id);
  if (!current) return null;
  getDb()
    .prepare(
      `UPDATE yards SET
        name = ?, kind = ?, address = ?, phone = ?, email = ?, website = ?,
        poc_name = ?, poc_role = ?, poc_phone = ?, poc_email = ?, notes = ?, updated_at = ?
       WHERE id = ?`
    )
    .run(
      input.name?.trim() || current.name,
      input.kind === undefined ? current.kind : cleanYardKind(input.kind),
      input.address === undefined ? current.address : input.address?.trim() || null,
      input.phone === undefined ? current.phone : input.phone?.trim() || null,
      input.email === undefined ? current.email : input.email?.trim() || null,
      input.website === undefined ? current.website : input.website?.trim() || null,
      input.poc_name === undefined ? current.poc_name : input.poc_name?.trim() || null,
      input.poc_role === undefined ? current.poc_role : input.poc_role?.trim() || null,
      input.poc_phone === undefined ? current.poc_phone : input.poc_phone?.trim() || null,
      input.poc_email === undefined ? current.poc_email : input.poc_email?.trim() || null,
      input.notes === undefined ? current.notes : input.notes?.trim() || null,
      nowISO(),
      id
    );
  return getYard(id);
}

export function deleteYard(id: number) {
  const db = getDb();
  const tx = db.transaction(() => {
    db.prepare(`UPDATE work_orders SET yard_id = NULL WHERE yard_id = ?`).run(id);
    db.prepare(`DELETE FROM yards WHERE id = ?`).run(id);
  });
  tx();
}

export function deleteCustomer(id: number) {
  const db = getDb();
  const tx = db.transaction(() => {
    db.prepare(`DELETE FROM files WHERE customer_id = ? OR boat_id IN (SELECT id FROM boats WHERE customer_id = ?) OR work_order_id IN (SELECT id FROM work_orders WHERE customer_id = ?)`).run(id, id, id);
    db.prepare(`DELETE FROM line_items WHERE work_order_id IN (SELECT id FROM work_orders WHERE customer_id = ?)`).run(id);
    db.prepare(`DELETE FROM labor_entries WHERE work_order_id IN (SELECT id FROM work_orders WHERE customer_id = ?)`).run(id);
    unlinkRecordingsForCustomer(id);
    db.prepare(`DELETE FROM work_orders WHERE customer_id = ?`).run(id);
    db.prepare(`DELETE FROM boats WHERE customer_id = ?`).run(id);
    db.prepare(`DELETE FROM customers WHERE id = ?`).run(id);
  });
  tx();
}

export function createBoat(input: {
  customer_id: number;
  name: string;
  type?: string;
  location?: string;
  notes?: string;
}) {
  const ts = nowISO();
  const result = getDb()
    .prepare(
      `INSERT INTO boats (customer_id, name, type, location, notes, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?)`
    )
    .run(input.customer_id, input.name.trim(), input.type || null, input.location || null, input.notes || null, ts, ts);
  return getDb().prepare(`SELECT * FROM boats WHERE id = ?`).get(Number(result.lastInsertRowid)) as Boat;
}

export function updateBoat(
  id: number,
  input: { name?: string; type?: string; location?: string; notes?: string }
) {
  const current = getDb().prepare(`SELECT * FROM boats WHERE id = ?`).get(id) as Boat | undefined;
  if (!current) return null;
  getDb()
    .prepare(`UPDATE boats SET name = ?, type = ?, location = ?, notes = ?, updated_at = ? WHERE id = ?`)
    .run(
      input.name ?? current.name,
      input.type ?? current.type,
      input.location ?? current.location,
      input.notes ?? current.notes,
      nowISO(),
      id
    );
  return getDb().prepare(`SELECT * FROM boats WHERE id = ?`).get(id) as Boat;
}

export function deleteBoat(id: number) {
  getDb().prepare(`UPDATE work_orders SET boat_id = NULL WHERE boat_id = ?`).run(id);
  getDb().prepare(`DELETE FROM files WHERE boat_id = ?`).run(id);
  getDb().prepare(`DELETE FROM boats WHERE id = ?`).run(id);
}

export function listWorkOrders(filters: { statusId?: number; customerId?: number; search?: string; kind?: JobKind | "all" } = {}) {
  const clauses: string[] = [];
  const params: (string | number)[] = [];
  const kind = filters.kind ?? "work_order";
  if (kind !== "all") {
    clauses.push(`IFNULL(w.kind, 'work_order') = ?`);
    params.push(kind);
  }
  if (filters.statusId) {
    clauses.push(`w.status_id = ?`);
    params.push(filters.statusId);
  }
  if (filters.customerId) {
    clauses.push(`w.customer_id = ?`);
    params.push(filters.customerId);
  }
  if (filters.search?.trim()) {
    clauses.push(
      `(w.wo_number LIKE ? OR w.title LIKE ? OR c.name LIKE ? OR IFNULL(b.name,'') LIKE ? OR IFNULL(w.scope,'') LIKE ? OR IFNULL(w.location,'') LIKE ? OR IFNULL(b.location,'') LIKE ?)`
    );
    const q = `%${filters.search.trim()}%`;
    params.push(q, q, q, q, q, q, q);
  }
  const where = clauses.length ? `WHERE ${clauses.join(" AND ")}` : "";
  return getDb()
    .prepare(
      `SELECT w.*, c.name as customer_name, c.phone as customer_phone, c.email as customer_email,
              b.name as boat_name, b.type as boat_type, b.location as boat_location,
              s.name as status_name, s.slug as status_slug, s.color as status_color
       FROM work_orders w
       JOIN customers c ON c.id = w.customer_id
       LEFT JOIN boats b ON b.id = w.boat_id
       JOIN statuses s ON s.id = w.status_id
       ${where}
       ORDER BY COALESCE(w.scheduled_date, w.date_created) DESC, w.id DESC`
    )
    .all(...params);
}

export function getWorkOrder(id: number): WorkOrderDetail | null {
  const job = getDb().prepare(`SELECT * FROM work_orders WHERE id = ?`).get(id) as WorkOrder | undefined;
  if (!job) return null;
  const customer = getDb().prepare(`SELECT * FROM customers WHERE id = ?`).get(job.customer_id) as Customer;
  const boat = job.boat_id
    ? ((getDb().prepare(`SELECT * FROM boats WHERE id = ?`).get(job.boat_id) as Boat | undefined) ?? null)
    : null;
  const yard = job.yard_id ? getYard(job.yard_id) : null;
  const status = getDb().prepare(`SELECT * FROM statuses WHERE id = ?`).get(job.status_id) as Status;
  const line_items = getDb()
    .prepare(`SELECT * FROM line_items WHERE work_order_id = ? ORDER BY sort_order, id`)
    .all(id) as LineItem[];
  const labor_entries = getDb()
    .prepare(`SELECT * FROM labor_entries WHERE work_order_id = ? ORDER BY date DESC, id DESC`)
    .all(id) as LaborEntry[];
  const files = getDb()
    .prepare(`SELECT * FROM files WHERE work_order_id = ? ORDER BY created_at DESC`)
    .all(id) as StoredFile[];
  const taxRate = job.tax_rate ?? Number(getSetting("default_tax_rate", "5.3"));
  const sourceEstimate = job.source_estimate_id
    ? (getDb().prepare(`SELECT wo_number FROM work_orders WHERE id = ?`).get(job.source_estimate_id) as { wo_number: string } | undefined)
    : undefined;
  const converted = job.converted_work_order_id
    ? (getDb().prepare(`SELECT wo_number FROM work_orders WHERE id = ?`).get(job.converted_work_order_id) as { wo_number: string } | undefined)
    : undefined;
  return {
    ...job,
    kind: normalizeJobKind(job.kind),
    customer,
    boat,
    yard,
    status,
    line_items,
    labor_entries,
    files,
    totals: calculateTotals(line_items, labor_entries, taxRate),
    source_estimate_number: sourceEstimate?.wo_number ?? null,
    converted_work_order_number: converted?.wo_number ?? null,
  };
}

export function getJobOfKind(id: number, kind: JobKind) {
  const job = getWorkOrder(id);
  if (!job) return null;
  if (normalizeJobKind(job.kind) !== kind) return null;
  return job;
}

export function createWorkOrder(input: {
  customer_id: number;
  boat_id?: number | null;
  title: string;
  scope?: string;
  status_id?: number;
  scheduled_date?: string | null;
  due_date?: string | null;
  notes?: string;
  location?: string | null;
  yard_id?: number | null;
  kind?: JobKind;
}) {
  const ts = nowISO();
  const kind = normalizeJobKind(input.kind);
  const statusId =
    kind === "estimate"
      ? (statusIdBySlug("estimate-sent") as number)
      : input.status_id ||
        ((getDb().prepare(`SELECT id FROM statuses WHERE slug = 'lead'`).get() as { id: number }).id);
  const boatLocation = input.boat_id
    ? ((getDb().prepare(`SELECT location FROM boats WHERE id = ?`).get(input.boat_id) as { location: string | null } | undefined)?.location ?? null)
    : null;
  const yard = input.yard_id ? getYard(input.yard_id) : null;
  const location = input.location?.trim() || (yard ? yardLocationText(yard) : "") || boatLocation || null;
  const result = getDb()
    .prepare(
      `INSERT INTO work_orders
        (wo_number, customer_id, boat_id, title, scope, status_id, date_created, scheduled_date, due_date, tax_rate, notes, location, yard_id, kind, is_sample, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0, ?, ?)`
    )
    .run(
      kind === "estimate" ? nextEstimateNumber() : nextWorkOrderNumber(),
      input.customer_id,
      input.boat_id || null,
      input.title.trim(),
      input.scope || null,
      statusId,
      todayISO(),
      input.scheduled_date || null,
      input.due_date || null,
      Number(getSetting("default_tax_rate", "5.3")),
      input.notes || null,
      location,
      yard?.id ?? null,
      kind,
      ts,
      ts
    );
  return getWorkOrder(Number(result.lastInsertRowid));
}

export function updateWorkOrder(
  id: number,
  input: Partial<{
    customer_id: number;
    boat_id: number | null;
    title: string;
    scope: string | null;
    status_id: number;
    scheduled_date: string | null;
    due_date: string | null;
    tax_rate: number | null;
    notes: string | null;
    date_created: string;
    location: string | null;
    yard_id: number | null;
  }>
) {
  const current = getDb().prepare(`SELECT * FROM work_orders WHERE id = ?`).get(id) as WorkOrder | undefined;
  if (!current) return null;
  let nextYardId = input.yard_id === undefined ? current.yard_id : input.yard_id;
  let yard = nextYardId ? getYard(nextYardId) : null;
  const nextLocation =
    input.location === undefined
      ? current.location
      : input.location;
  if (input.location !== undefined && input.yard_id === undefined && yard) {
    const yardText = yardLocationText(yard);
    const typed = (nextLocation || "").trim();
    if (typed !== yardText && typed !== yard.name) {
      yard = null;
      nextYardId = null;
    }
  }
  if (input.yard_id && !yard) {
    nextYardId = null;
  }
  const resolvedLocation = (nextLocation || "").trim() || (yard ? yardLocationText(yard) : nextLocation);
  const locationChanged = (resolvedLocation || "") !== (current.location || "");
  const yardChanged = (yard?.id ?? null) !== (current.yard_id ?? null);
  const placeChanged = locationChanged || yardChanged;
  getDb()
    .prepare(
      `UPDATE work_orders SET
        customer_id = ?, boat_id = ?, title = ?, scope = ?, status_id = ?, date_created = ?,
        scheduled_date = ?, due_date = ?, tax_rate = ?, notes = ?, location = ?, yard_id = ?,
        latitude = ?, longitude = ?, is_sample = 0, updated_at = ?
       WHERE id = ?`
    )
    .run(
      input.customer_id ?? current.customer_id,
      input.boat_id === undefined ? current.boat_id : input.boat_id,
      input.title ?? current.title,
      input.scope === undefined ? current.scope : input.scope,
      input.status_id ?? current.status_id,
      input.date_created ?? current.date_created,
      input.scheduled_date === undefined ? current.scheduled_date : input.scheduled_date,
      input.due_date === undefined ? current.due_date : input.due_date,
      input.tax_rate === undefined ? current.tax_rate : input.tax_rate,
      input.notes === undefined ? current.notes : input.notes,
      resolvedLocation,
      yard?.id ?? null,
      placeChanged ? null : current.latitude,
      placeChanged ? null : current.longitude,
      nowISO(),
      id
    );
  return getWorkOrder(id);
}

export function saveWorkOrderPlace(
  id: number,
  place: { location: string; latitude: number | null; longitude: number | null; fillLocation: boolean }
) {
  const current = getDb().prepare(`SELECT location FROM work_orders WHERE id = ?`).get(id) as
    | { location: string | null }
    | undefined;
  if (!current) return;
  const location = place.fillLocation && !(current.location || "").trim() ? place.location : current.location;
  getDb()
    .prepare(
      `UPDATE work_orders SET location = ?, latitude = ?, longitude = ?, updated_at = ? WHERE id = ?`
    )
    .run(location, place.latitude, place.longitude, nowISO(), id);
}

export type MapJobRow = {
  id: number;
  wo_number: string;
  title: string;
  location: string | null;
  latitude: number | null;
  longitude: number | null;
  scheduled_date: string | null;
  customer_id: number;
  boat_id: number | null;
  yard_id: number | null;
  yard_address: string | null;
  customer_name: string;
  boat_name: string | null;
  boat_location: string | null;
  status_name: string;
  status_slug: string;
  status_color: string;
};

export function listMapJobs() {
  return getDb()
    .prepare(
      `SELECT w.id, w.wo_number, w.title, w.location, w.latitude, w.longitude, w.scheduled_date,
              w.customer_id, w.boat_id, w.yard_id, y.address as yard_address, c.name as customer_name,
              b.name as boat_name, b.location as boat_location,
              s.name as status_name, s.slug as status_slug, s.color as status_color
       FROM work_orders w
       JOIN customers c ON c.id = w.customer_id
       LEFT JOIN boats b ON b.id = w.boat_id
       LEFT JOIN yards y ON y.id = w.yard_id
       JOIN statuses s ON s.id = w.status_id
       WHERE IFNULL(w.kind, 'work_order') = 'work_order'
       ORDER BY COALESCE(w.scheduled_date, w.date_created) DESC, w.id DESC`
    )
    .all() as MapJobRow[];
}

export function listJobsNeedingGeocode() {
  return getDb()
    .prepare(
      `SELECT id, location, yard_id, latitude, longitude
       FROM work_orders
       WHERE IFNULL(kind, 'work_order') = 'work_order'
         AND (latitude IS NULL OR longitude IS NULL)
         AND (
           (location IS NOT NULL AND TRIM(location) != '')
           OR yard_id IS NOT NULL
         )`
    )
    .all() as Array<{ id: number; location: string | null; yard_id: number | null; latitude: number | null; longitude: number | null }>;
}

export function customerBoatLocations(customerId: number) {
  return getDb()
    .prepare(
      `SELECT name, location FROM boats
       WHERE customer_id = ? AND location IS NOT NULL AND TRIM(location) != ''
       ORDER BY id`
    )
    .all(customerId) as { name: string; location: string }[];
}

export function deleteWorkOrder(id: number) {
  const db = getDb();
  const current = db.prepare(`SELECT kind, source_estimate_id FROM work_orders WHERE id = ?`).get(id) as
    | { kind: string | null; source_estimate_id: number | null }
    | undefined;
  if (current?.source_estimate_id) {
    db.prepare(`UPDATE recordings SET work_order_id = ?, updated_at = ? WHERE work_order_id = ?`).run(
      current.source_estimate_id,
      nowISO(),
      id
    );
  } else {
    unlinkRecordingsForWorkOrder(id);
  }
  db.prepare(`UPDATE work_orders SET source_estimate_id = NULL WHERE source_estimate_id = ?`).run(id);
  db.prepare(`UPDATE work_orders SET converted_work_order_id = NULL WHERE converted_work_order_id = ?`).run(id);
  db.prepare(`DELETE FROM files WHERE work_order_id = ?`).run(id);
  db.prepare(`DELETE FROM line_items WHERE work_order_id = ?`).run(id);
  db.prepare(`DELETE FROM labor_entries WHERE work_order_id = ?`).run(id);
  db.prepare(`DELETE FROM work_orders WHERE id = ?`).run(id);
}

export function convertEstimateToWorkOrder(estimateId: number) {
  const db = getDb();
  const estimate = getJobOfKind(estimateId, "estimate");
  if (!estimate) return null;
  if (estimate.converted_work_order_id) {
    const existing = getJobOfKind(estimate.converted_work_order_id, "work_order");
    if (existing) return existing;
  }
  const linked = db
    .prepare(`SELECT id FROM work_orders WHERE source_estimate_id = ? AND IFNULL(kind, 'work_order') = 'work_order'`)
    .get(estimateId) as { id: number } | undefined;
  if (linked) {
    db.prepare(`UPDATE work_orders SET converted_work_order_id = ? WHERE id = ?`).run(linked.id, estimateId);
    return getWorkOrder(linked.id);
  }

  const openId = statusIdBySlug("open");
  if (!openId) throw new Error("Open status is missing");
  const ts = nowISO();
  const tx = db.transaction(() => {
    const result = db
      .prepare(
        `INSERT INTO work_orders
          (wo_number, customer_id, boat_id, title, scope, status_id, date_created, scheduled_date, due_date, tax_rate, notes, location, yard_id, latitude, longitude, kind, source_estimate_id, is_sample, created_at, updated_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'work_order', ?, 0, ?, ?)`
      )
      .run(
        nextWorkOrderNumber(),
        estimate.customer_id,
        estimate.boat_id,
        estimate.title,
        estimate.scope,
        openId,
        todayISO(),
        estimate.scheduled_date,
        estimate.due_date,
        estimate.tax_rate,
        estimate.notes,
        estimate.location,
        estimate.yard_id,
        estimate.latitude,
        estimate.longitude,
        estimate.id,
        ts,
        ts
      );
    const workOrderId = Number(result.lastInsertRowid);
    const items = db.prepare(`SELECT * FROM line_items WHERE work_order_id = ? ORDER BY sort_order, id`).all(estimate.id) as LineItem[];
    const insertItem = db.prepare(
      `INSERT INTO line_items (work_order_id, catalog_item_id, part_number, description, quantity, unit_price, state, sort_order)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)`
    );
    for (const item of items) {
      insertItem.run(workOrderId, item.catalog_item_id, item.part_number, item.description, item.quantity, item.unit_price, item.state, item.sort_order);
    }
    const labor = db.prepare(`SELECT * FROM labor_entries WHERE work_order_id = ? ORDER BY id`).all(estimate.id) as LaborEntry[];
    const insertLabor = db.prepare(
      `INSERT INTO labor_entries (work_order_id, date, hours, hourly_rate, notes, started_at, ended_at)
       VALUES (?, ?, ?, ?, ?, ?, ?)`
    );
    for (const entry of labor) {
      insertLabor.run(workOrderId, entry.date, entry.hours, entry.hourly_rate, entry.notes, entry.started_at, entry.ended_at);
    }
    const files = db.prepare(`SELECT * FROM files WHERE work_order_id = ?`).all(estimate.id) as StoredFile[];
    const insertFileRow = db.prepare(
      `INSERT INTO files (customer_id, boat_id, work_order_id, stored_name, original_name, mime_type, size, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)`
    );
    ensureDataDirs();
    for (const file of files) {
      const copiedName = copyStoredUpload(file.stored_name);
      insertFileRow.run(file.customer_id, file.boat_id, workOrderId, copiedName, file.original_name, file.mime_type, file.size, file.created_at);
    }
    db.prepare(`UPDATE recordings SET work_order_id = ?, updated_at = ? WHERE work_order_id = ?`).run(workOrderId, ts, estimate.id);
    db.prepare(`UPDATE work_orders SET converted_work_order_id = ?, updated_at = ? WHERE id = ?`).run(workOrderId, ts, estimate.id);
    return workOrderId;
  });
  return getWorkOrder(tx());
}

export function addLineItem(
  workOrderId: number,
  input: {
    catalog_item_id?: number | null;
    part_number?: string | null;
    description: string;
    quantity?: number;
    unit_price?: number;
    state?: string;
  }
) {
  const description = input.description.trim() || input.part_number?.trim() || "Catalog part";
  const max = getDb()
    .prepare(`SELECT COALESCE(MAX(sort_order), 0) as n FROM line_items WHERE work_order_id = ?`)
    .get(workOrderId) as { n: number };
  getDb()
    .prepare(
      `INSERT INTO line_items (work_order_id, catalog_item_id, part_number, description, quantity, unit_price, state, sort_order)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)`
    )
    .run(
      workOrderId,
      input.catalog_item_id || null,
      input.part_number || null,
      description,
      input.quantity ?? 1,
      input.unit_price ?? 0,
      input.state || "to_be_used",
      max.n + 1
    );
  touchWorkOrder(workOrderId);
  return getWorkOrder(workOrderId);
}

export function updateLineItem(
  id: number,
  input: Partial<{
    part_number: string | null;
    description: string;
    quantity: number;
    unit_price: number;
    state: string;
    catalog_item_id: number | null;
  }>
) {
  const current = getDb().prepare(`SELECT * FROM line_items WHERE id = ?`).get(id) as LineItem | undefined;
  if (!current) return null;
  getDb()
    .prepare(
      `UPDATE line_items SET catalog_item_id = ?, part_number = ?, description = ?, quantity = ?, unit_price = ?, state = ? WHERE id = ?`
    )
    .run(
      input.catalog_item_id === undefined ? current.catalog_item_id : input.catalog_item_id,
      input.part_number === undefined ? current.part_number : input.part_number,
      input.description ?? current.description,
      input.quantity ?? current.quantity,
      input.unit_price ?? current.unit_price,
      input.state ?? current.state,
      id
    );
  touchWorkOrder(current.work_order_id);
  return getWorkOrder(current.work_order_id);
}

export function deleteLineItem(id: number) {
  const current = getDb().prepare(`SELECT * FROM line_items WHERE id = ?`).get(id) as LineItem | undefined;
  if (!current) return null;
  getDb().prepare(`DELETE FROM line_items WHERE id = ?`).run(id);
  touchWorkOrder(current.work_order_id);
  return getWorkOrder(current.work_order_id);
}

export function addLabor(
  workOrderId: number,
  input: {
    date?: string;
    hours: number;
    hourly_rate?: number;
    notes?: string;
    started_at?: string | null;
    ended_at?: string | null;
  }
) {
  const rate = input.hourly_rate ?? Number(getSetting("default_hourly_rate", "95"));
  getDb()
    .prepare(
      `INSERT INTO labor_entries (work_order_id, date, hours, hourly_rate, notes, started_at, ended_at)
       VALUES (?, ?, ?, ?, ?, ?, ?)`
    )
    .run(
      workOrderId,
      input.date || todayISO(),
      input.hours,
      rate,
      input.notes || null,
      input.started_at || null,
      input.ended_at || null
    );
  touchWorkOrder(workOrderId);
  return getWorkOrder(workOrderId);
}

export function updateLabor(
  id: number,
  input: Partial<{ date: string; hours: number; hourly_rate: number; notes: string | null }>
) {
  const current = getDb().prepare(`SELECT * FROM labor_entries WHERE id = ?`).get(id) as LaborEntry | undefined;
  if (!current) return null;
  getDb()
    .prepare(`UPDATE labor_entries SET date = ?, hours = ?, hourly_rate = ?, notes = ? WHERE id = ?`)
    .run(
      input.date ?? current.date,
      input.hours ?? current.hours,
      input.hourly_rate ?? current.hourly_rate,
      input.notes === undefined ? current.notes : input.notes,
      id
    );
  touchWorkOrder(current.work_order_id);
  return getWorkOrder(current.work_order_id);
}

export function deleteLabor(id: number) {
  const current = getDb().prepare(`SELECT * FROM labor_entries WHERE id = ?`).get(id) as LaborEntry | undefined;
  if (!current) return null;
  getDb().prepare(`DELETE FROM labor_entries WHERE id = ?`).run(id);
  touchWorkOrder(current.work_order_id);
  return getWorkOrder(current.work_order_id);
}

export function listFiles(filters: { customerId?: number; boatId?: number; workOrderId?: number }) {
  if (filters.workOrderId) {
    return getDb()
      .prepare(`SELECT * FROM files WHERE work_order_id = ? ORDER BY created_at DESC`)
      .all(filters.workOrderId) as StoredFile[];
  }
  if (filters.boatId) {
    return getDb()
      .prepare(`SELECT * FROM files WHERE boat_id = ? ORDER BY created_at DESC`)
      .all(filters.boatId) as StoredFile[];
  }
  if (filters.customerId) {
    return getDb()
      .prepare(
        `SELECT * FROM files WHERE customer_id = ? OR boat_id IN (SELECT id FROM boats WHERE customer_id = ?) ORDER BY created_at DESC`
      )
      .all(filters.customerId, filters.customerId) as StoredFile[];
  }
  return getDb().prepare(`SELECT * FROM files ORDER BY created_at DESC`).all() as StoredFile[];
}

export function insertFile(input: {
  customer_id?: number | null;
  boat_id?: number | null;
  work_order_id?: number | null;
  stored_name: string;
  original_name: string;
  mime_type?: string | null;
  size?: number | null;
}) {
  const result = getDb()
    .prepare(
      `INSERT INTO files (customer_id, boat_id, work_order_id, stored_name, original_name, mime_type, size, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)`
    )
    .run(
      input.customer_id || null,
      input.boat_id || null,
      input.work_order_id || null,
      input.stored_name,
      input.original_name,
      input.mime_type || null,
      input.size || null,
      nowISO()
    );
  return getDb().prepare(`SELECT * FROM files WHERE id = ?`).get(Number(result.lastInsertRowid)) as StoredFile;
}

export function getFile(id: number) {
  return (getDb().prepare(`SELECT * FROM files WHERE id = ?`).get(id) as StoredFile | undefined) ?? null;
}

export function deleteFileRecord(id: number) {
  getDb().prepare(`DELETE FROM files WHERE id = ?`).run(id);
}

export function storedFileRefCount(storedName: string) {
  return (getDb().prepare(`SELECT COUNT(*) as n FROM files WHERE stored_name = ?`).get(storedName) as { n: number }).n;
}

function copyStoredUpload(storedName: string) {
  const source = path.join(UPLOADS_DIR, storedName);
  if (!fs.existsSync(source)) return storedName;
  const suffix = storedName.replace(/^[0-9a-f-]{36}-/i, "") || "file";
  const copied = `${randomUUID()}-${suffix}`;
  fs.copyFileSync(source, path.join(UPLOADS_DIR, copied));
  return copied;
}

export function dashboardData() {
  const workOrders = listWorkOrders({ kind: "work_order" }) as Array<Record<string, unknown>>;
  const estimates = (listWorkOrders({ kind: "estimate" }) as Array<Record<string, unknown>>).filter(
    (job) => !job.converted_work_order_id
  );
  const jobs = [...estimates, ...workOrders];
  const active = listStatuses();
  const leftover = listStatuses({ includeInactive: true }).filter(
    (status) => !status.is_active && jobs.some((job) => job.status_id === status.id)
  );
  const statuses = [...active, ...leftover];
  const counts = statuses.map((status) => ({
    ...status,
    count: jobs.filter((job) => job.status_id === status.id).length,
  }));
  const upcoming = (workOrders as Array<{ scheduled_date: string | null; status_slug: string }>)
    .filter((job) => job.scheduled_date && !["completed", "invoiced"].includes(job.status_slug))
    .slice(0, 8);
  const totals = {
    customers: (getDb().prepare(`SELECT COUNT(*) as n FROM customers`).get() as { n: number }).n,
    boats: (getDb().prepare(`SELECT COUNT(*) as n FROM boats`).get() as { n: number }).n,
    workOrders: workOrders.length,
    estimates: estimates.length,
    openJobs: workOrders.filter((job) => !["completed", "invoiced"].includes(String(job.status_slug))).length,
    catalogItems: (getDb().prepare(`SELECT COUNT(*) as n FROM catalog_items`).get() as { n: number }).n,
  };
  return { statuses: counts, jobs, upcoming, totals };
}

export function calendarJobs(): CalendarJob[] {
  return getDb()
    .prepare(
      `SELECT w.*, c.name as customer_name, b.name as boat_name, b.location as boat_location, s.name as status_name
       FROM work_orders w
       JOIN customers c ON c.id = w.customer_id
       LEFT JOIN boats b ON b.id = w.boat_id
       JOIN statuses s ON s.id = w.status_id
       WHERE IFNULL(w.kind, 'work_order') = 'work_order'
         AND (w.scheduled_date IS NOT NULL OR w.due_date IS NOT NULL)
       ORDER BY COALESCE(w.scheduled_date, w.due_date)`
    )
    .all() as CalendarJob[];
}

export function listPriceLists() {
  return getDb()
    .prepare(`SELECT * FROM price_lists ORDER BY updated_at DESC`)
    .all() as PriceList[];
}

export function searchCatalog(filters: {
  q?: string;
  distributor?: string;
  brand?: string;
  priceListId?: number;
}) {
  const clauses: string[] = [];
  const params: (string | number)[] = [];
  if (filters.q?.trim()) {
    clauses.push(
      `(IFNULL(i.part_number,'') LIKE ? OR IFNULL(i.description,'') LIKE ? OR IFNULL(i.brand,'') LIKE ? OR IFNULL(i.category,'') LIKE ? OR p.distributor LIKE ?)`
    );
    const q = `%${filters.q.trim()}%`;
    params.push(q, q, q, q, q);
  }
  if (filters.distributor) {
    clauses.push(`p.distributor = ?`);
    params.push(filters.distributor);
  }
  if (filters.brand) {
    clauses.push(`i.brand = ?`);
    params.push(filters.brand);
  }
  if (filters.priceListId) {
    clauses.push(`i.price_list_id = ?`);
    params.push(filters.priceListId);
  }
  const where = clauses.length ? `WHERE ${clauses.join(" AND ")}` : "";
  return getDb()
    .prepare(
      `SELECT i.*, p.distributor
       FROM catalog_items i
       JOIN price_lists p ON p.id = i.price_list_id
       ${where}
       ORDER BY p.distributor, i.part_number, i.description
       LIMIT 250`
    )
    .all(...params) as CatalogItem[];
}

export function catalogFacets() {
  const distributors = getDb()
    .prepare(`SELECT DISTINCT distributor FROM price_lists ORDER BY distributor`)
    .all() as { distributor: string }[];
  const brands = getDb()
    .prepare(`SELECT DISTINCT brand FROM catalog_items WHERE brand IS NOT NULL AND brand != '' ORDER BY brand`)
    .all() as { brand: string }[];
  return {
    distributors: distributors.map((row) => row.distributor),
    brands: brands.map((row) => row.brand),
  };
}

export function updateCatalogItem(
  id: number,
  input: Partial<{
    part_number: string | null;
    description: string | null;
    brand: string | null;
    category: string | null;
    unit: string | null;
    cost: number | null;
    list_price: number | null;
    markup_percent: number | null;
    sell_price: number | null;
  }>
) {
  const current = getDb().prepare(`SELECT * FROM catalog_items WHERE id = ?`).get(id) as CatalogItem | undefined;
  if (!current) return null;
  const cost = input.cost === undefined ? current.cost : input.cost;
  const markup = input.markup_percent === undefined ? current.markup_percent : input.markup_percent;
  let sell = input.sell_price === undefined ? current.sell_price : input.sell_price;
  if (input.sell_price === undefined && (input.cost !== undefined || input.markup_percent !== undefined)) {
    if (cost != null && markup != null) sell = Math.round(cost * (1 + markup / 100) * 100) / 100;
  }
  getDb()
    .prepare(
      `UPDATE catalog_items SET part_number = ?, description = ?, brand = ?, category = ?, unit = ?, cost = ?, list_price = ?, markup_percent = ?, sell_price = ? WHERE id = ?`
    )
    .run(
      input.part_number === undefined ? current.part_number : input.part_number,
      input.description === undefined ? current.description : input.description,
      input.brand === undefined ? current.brand : input.brand,
      input.category === undefined ? current.category : input.category,
      input.unit === undefined ? current.unit : input.unit,
      cost,
      input.list_price === undefined ? current.list_price : input.list_price,
      markup,
      sell,
      id
    );
  return getDb()
    .prepare(
      `SELECT i.*, p.distributor FROM catalog_items i JOIN price_lists p ON p.id = i.price_list_id WHERE i.id = ?`
    )
    .get(id) as CatalogItem;
}

export function exportRows() {
  const db = getDb();
  const workOrders = db
    .prepare(
      `SELECT w.wo_number, w.date_created, w.scheduled_date, w.due_date, s.name as status, c.name as customer,
              b.name as boat_name, b.type as boat_type, COALESCE(NULLIF(TRIM(w.location), ''), b.location) as location, w.title, w.scope, w.id
       FROM work_orders w
       JOIN customers c ON c.id = w.customer_id
       LEFT JOIN boats b ON b.id = w.boat_id
       JOIN statuses s ON s.id = w.status_id
       WHERE IFNULL(w.kind, 'work_order') = 'work_order'
       ORDER BY w.wo_number`
    )
    .all() as Array<Record<string, unknown>>;
  const customers = db
    .prepare(
      `SELECT c.name as customer, c.email, c.phone, c.notes as customer_notes,
              b.name as boat_name, b.type as boat_type, b.location as boat_location, b.notes as boat_notes
       FROM customers c
       LEFT JOIN boats b ON b.customer_id = c.id
       ORDER BY c.name, b.name`
    )
    .all();
  const lineItems = db
    .prepare(
      `SELECT w.wo_number, i.part_number, i.description, i.quantity, i.unit_price,
              ROUND(i.quantity * i.unit_price, 2) as line_total, i.state
       FROM line_items i
       JOIN work_orders w ON w.id = i.work_order_id
       WHERE IFNULL(w.kind, 'work_order') = 'work_order'
       ORDER BY w.wo_number, i.sort_order, i.id`
    )
    .all();
  const labor = db
    .prepare(
      `SELECT w.wo_number, l.date, l.hours, l.hourly_rate, ROUND(l.hours * l.hourly_rate, 2) as labor_total, l.notes
       FROM labor_entries l
       JOIN work_orders w ON w.id = l.work_order_id
       WHERE IFNULL(w.kind, 'work_order') = 'work_order'
       ORDER BY w.wo_number, l.date, l.id`
    )
    .all();
  const catalog = db
    .prepare(
      `SELECT p.distributor, i.part_number, i.description, i.brand, i.category, i.unit, i.cost, i.list_price, i.markup_percent, i.sell_price, i.sheet_name
       FROM catalog_items i
       JOIN price_lists p ON p.id = i.price_list_id
       ORDER BY p.distributor, i.part_number`
    )
    .all();
  return { workOrders, customers, lineItems, labor, catalog };
}
