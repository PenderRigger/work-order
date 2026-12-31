import Database from "better-sqlite3";
import { randomBytes } from "crypto";
import { DB_PATH, ensureDataDirs } from "./paths";
import { nowISO } from "./format";
import { seedIfEmpty } from "./seed";

const DEFAULT_STATUSES = [
  { name: "Lead", slug: "lead", color: "#64748B", sort_order: 1 },
  { name: "Initial Contact", slug: "initial-contact", color: "#2563EB", sort_order: 2 },
  { name: "Estimate Sent", slug: "estimate-sent", color: "#7C3AED", sort_order: 3 },
  { name: "WTHB", slug: "wthb", color: "#C9A227", sort_order: 4 },
  { name: "Open", slug: "open", color: "#0F766E", sort_order: 5 },
  { name: "In Progress", slug: "in-progress", color: "#EA580C", sort_order: 6 },
  { name: "Completed", slug: "completed", color: "#15803D", sort_order: 7 },
  { name: "Invoiced", slug: "invoiced", color: "#1D4ED8", sort_order: 8 },
  { name: "Other", slug: "other", color: "#6B7280", sort_order: 9 },
];

const DEFAULT_SETTINGS: Record<string, string> = {
  company_name: "Penders Sailing Solutions",
  company_owner: "Jake Pender",
  company_phone: "",
  company_email: "",
  company_address: "",
  shop_location: "",
  local_radius_miles: "45",
  default_hourly_rate: "95",
  default_tax_rate: "5.3",
  default_markup_percent: "35",
  google_email: "",
  apple_id: "",
  calendar_token: "",
  calendar_feed_public: "1",
  google_client_id: "",
  google_client_secret: "",
  google_refresh_token: "",
  google_calendar_id: "primary",
  bot_import_token: "",
};

declare global {
  var __pendersDb: Database.Database | undefined;
}

function createSchema(db: Database.Database) {
  db.exec(`
    PRAGMA foreign_keys = ON;
    PRAGMA journal_mode = WAL;

    CREATE TABLE IF NOT EXISTS settings (
      key TEXT PRIMARY KEY,
      value TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS statuses (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL UNIQUE,
      slug TEXT NOT NULL UNIQUE,
      color TEXT NOT NULL,
      sort_order INTEGER NOT NULL,
      is_system INTEGER NOT NULL DEFAULT 0,
      is_active INTEGER NOT NULL DEFAULT 1
    );

    CREATE TABLE IF NOT EXISTS customers (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL,
      email TEXT,
      phone TEXT,
      address TEXT,
      notes TEXT,
      is_sample INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS boats (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      customer_id INTEGER NOT NULL REFERENCES customers(id) ON DELETE CASCADE,
      name TEXT NOT NULL,
      type TEXT,
      location TEXT,
      notes TEXT,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS work_orders (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      wo_number TEXT NOT NULL UNIQUE,
      customer_id INTEGER NOT NULL REFERENCES customers(id),
      boat_id INTEGER REFERENCES boats(id) ON DELETE SET NULL,
      title TEXT NOT NULL,
      scope TEXT,
      status_id INTEGER NOT NULL REFERENCES statuses(id),
      date_created TEXT NOT NULL,
      scheduled_date TEXT,
      due_date TEXT,
      tax_rate REAL,
      notes TEXT,
      location TEXT,
      yard_id INTEGER,
      kind TEXT NOT NULL DEFAULT 'work_order',
      source_estimate_id INTEGER,
      converted_work_order_id INTEGER,
      is_sample INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS yards (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL,
      kind TEXT NOT NULL DEFAULT 'boatyard',
      address TEXT,
      phone TEXT,
      email TEXT,
      website TEXT,
      poc_name TEXT,
      poc_role TEXT,
      poc_phone TEXT,
      poc_email TEXT,
      notes TEXT,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS price_lists (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      distributor TEXT NOT NULL,
      original_filename TEXT NOT NULL,
      stored_filename TEXT,
      sheet_names TEXT,
      item_count INTEGER NOT NULL DEFAULT 0,
      is_sample INTEGER NOT NULL DEFAULT 0,
      uploaded_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS catalog_items (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      price_list_id INTEGER NOT NULL REFERENCES price_lists(id) ON DELETE CASCADE,
      part_number TEXT,
      description TEXT,
      brand TEXT,
      category TEXT,
      unit TEXT,
      cost REAL,
      list_price REAL,
      markup_percent REAL,
      sell_price REAL,
      sheet_name TEXT,
      extra_json TEXT
    );

    CREATE TABLE IF NOT EXISTS line_items (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      work_order_id INTEGER NOT NULL REFERENCES work_orders(id) ON DELETE CASCADE,
      catalog_item_id INTEGER REFERENCES catalog_items(id) ON DELETE SET NULL,
      part_number TEXT,
      description TEXT NOT NULL,
      quantity REAL NOT NULL DEFAULT 1,
      unit_price REAL NOT NULL DEFAULT 0,
      state TEXT NOT NULL DEFAULT 'to_be_used',
      sort_order INTEGER NOT NULL DEFAULT 0
    );

    CREATE TABLE IF NOT EXISTS labor_entries (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      work_order_id INTEGER NOT NULL REFERENCES work_orders(id) ON DELETE CASCADE,
      date TEXT NOT NULL,
      hours REAL NOT NULL,
      hourly_rate REAL NOT NULL,
      notes TEXT,
      started_at TEXT,
      ended_at TEXT
    );

    CREATE TABLE IF NOT EXISTS files (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      customer_id INTEGER REFERENCES customers(id) ON DELETE CASCADE,
      boat_id INTEGER REFERENCES boats(id) ON DELETE CASCADE,
      work_order_id INTEGER REFERENCES work_orders(id) ON DELETE CASCADE,
      stored_name TEXT NOT NULL,
      original_name TEXT NOT NULL,
      mime_type TEXT,
      size INTEGER,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS counters (
      name TEXT PRIMARY KEY,
      value INTEGER NOT NULL
    );

    CREATE INDEX IF NOT EXISTS idx_boats_customer ON boats(customer_id);
    CREATE INDEX IF NOT EXISTS idx_wo_customer ON work_orders(customer_id);
    CREATE INDEX IF NOT EXISTS idx_wo_status ON work_orders(status_id);
    CREATE INDEX IF NOT EXISTS idx_line_wo ON line_items(work_order_id);
    CREATE INDEX IF NOT EXISTS idx_labor_wo ON labor_entries(work_order_id);
    CREATE INDEX IF NOT EXISTS idx_files_customer ON files(customer_id);
    CREATE INDEX IF NOT EXISTS idx_files_wo ON files(work_order_id);
    CREATE INDEX IF NOT EXISTS idx_catalog_part ON catalog_items(part_number);
    CREATE INDEX IF NOT EXISTS idx_catalog_desc ON catalog_items(description);

    CREATE TABLE IF NOT EXISTS geocode_cache (
      query TEXT PRIMARY KEY,
      latitude REAL,
      longitude REAL,
      label TEXT,
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS customer_create_requests (
      request_id TEXT PRIMARY KEY,
      customer_id INTEGER NOT NULL REFERENCES customers(id) ON DELETE CASCADE,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS recordings (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      title TEXT NOT NULL,
      source TEXT NOT NULL DEFAULT 'manual',
      external_id TEXT,
      recorded_at TEXT,
      duration_seconds REAL,
      audio_filename TEXT,
      audio_mime TEXT,
      audio_url TEXT,
      transcript TEXT,
      summary TEXT,
      action_items TEXT,
      status TEXT NOT NULL DEFAULT 'unassigned',
      customer_id INTEGER REFERENCES customers(id) ON DELETE SET NULL,
      work_order_id INTEGER REFERENCES work_orders(id) ON DELETE SET NULL,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL,
      archived_at TEXT
    );

    CREATE INDEX IF NOT EXISTS idx_yards_name ON yards(name);
    CREATE INDEX IF NOT EXISTS idx_recordings_status ON recordings(status);
    CREATE INDEX IF NOT EXISTS idx_recordings_customer ON recordings(customer_id);
    CREATE INDEX IF NOT EXISTS idx_recordings_wo ON recordings(work_order_id);
    CREATE UNIQUE INDEX IF NOT EXISTS idx_recordings_source_external
      ON recordings(source, external_id)
      WHERE external_id IS NOT NULL AND TRIM(external_id) != '';
  `);
}

function ensureColumn(db: Database.Database, table: string, column: string, definition: string) {
  const columns = db.prepare(`PRAGMA table_info(${table})`).all() as { name: string }[];
  if (!columns.some((item) => item.name === column)) {
    db.exec(`ALTER TABLE ${table} ADD COLUMN ${column} ${definition}`);
  }
}

function migrateSchema(db: Database.Database) {
  ensureColumn(db, "work_orders", "location", "TEXT");
  ensureColumn(db, "work_orders", "latitude", "REAL");
  ensureColumn(db, "work_orders", "longitude", "REAL");
  ensureColumn(db, "work_orders", "yard_id", "INTEGER");
  ensureColumn(db, "work_orders", "kind", "TEXT NOT NULL DEFAULT 'work_order'");
  ensureColumn(db, "work_orders", "source_estimate_id", "INTEGER");
  ensureColumn(db, "work_orders", "converted_work_order_id", "INTEGER");
  ensureColumn(db, "customers", "address", "TEXT");
  ensureColumn(db, "recordings", "action_items", "TEXT");
  ensureColumn(db, "statuses", "is_active", "INTEGER NOT NULL DEFAULT 1");
  db.exec(`
    UPDATE work_orders SET kind = 'work_order' WHERE kind IS NULL OR TRIM(kind) = '';
    UPDATE statuses SET is_active = 0
      WHERE slug IN ('initial-contact', 'wthb', 'in-progress', 'other');
    UPDATE statuses SET is_active = 1
      WHERE slug IN ('lead', 'estimate-sent', 'open', 'completed', 'invoiced');
    CREATE INDEX IF NOT EXISTS idx_wo_kind ON work_orders(kind);
    CREATE INDEX IF NOT EXISTS idx_wo_source_estimate ON work_orders(source_estimate_id);
    CREATE INDEX IF NOT EXISTS idx_wo_converted ON work_orders(converted_work_order_id);
  `);
  db.exec(`
    CREATE TABLE IF NOT EXISTS yards (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL,
      kind TEXT NOT NULL DEFAULT 'boatyard',
      address TEXT,
      phone TEXT,
      email TEXT,
      website TEXT,
      poc_name TEXT,
      poc_role TEXT,
      poc_phone TEXT,
      poc_email TEXT,
      notes TEXT,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );
    CREATE INDEX IF NOT EXISTS idx_yards_name ON yards(name);
    CREATE INDEX IF NOT EXISTS idx_wo_yard ON work_orders(yard_id);
  `);
  db.exec(`
    CREATE TABLE IF NOT EXISTS customer_create_requests (
      request_id TEXT PRIMARY KEY,
      customer_id INTEGER NOT NULL REFERENCES customers(id) ON DELETE CASCADE,
      created_at TEXT NOT NULL
    )
  `);
  db.exec(`
    UPDATE work_orders
    SET location = (
      SELECT boats.location FROM boats WHERE boats.id = work_orders.boat_id
    )
    WHERE (location IS NULL OR TRIM(location) = '')
      AND boat_id IS NOT NULL
      AND EXISTS (
        SELECT 1 FROM boats
        WHERE boats.id = work_orders.boat_id
          AND boats.location IS NOT NULL
          AND TRIM(boats.location) != ''
      )
  `);
}

function seedDefaults(db: Database.Database) {
  const insertStatus = db.prepare(
    `INSERT OR IGNORE INTO statuses (name, slug, color, sort_order, is_system, is_active)
     VALUES (@name, @slug, @color, @sort_order, 1, @is_active)`
  );
  const retired = new Set(["initial-contact", "wthb", "in-progress", "other"]);
  for (const status of DEFAULT_STATUSES) {
    insertStatus.run({ ...status, is_active: retired.has(status.slug) ? 0 : 1 });
  }
  db.exec(`
    UPDATE statuses SET is_active = 0
      WHERE slug IN ('initial-contact', 'wthb', 'in-progress', 'other');
    UPDATE statuses SET is_active = 1
      WHERE slug IN ('lead', 'estimate-sent', 'open', 'completed', 'invoiced');
  `);

  const insertSetting = db.prepare(
    `INSERT OR IGNORE INTO settings (key, value) VALUES (?, ?)`
  );
  for (const [key, value] of Object.entries(DEFAULT_SETTINGS)) {
    insertSetting.run(key, value);
  }

  const token = db.prepare(`SELECT value FROM settings WHERE key = 'calendar_token'`).get() as
    | { value: string }
    | undefined;
  if (!token?.value) {
    db.prepare(`UPDATE settings SET value = ? WHERE key = 'calendar_token'`).run(
      randomBytes(16).toString("hex")
    );
  }

  const botToken = db.prepare(`SELECT value FROM settings WHERE key = 'bot_import_token'`).get() as
    | { value: string }
    | undefined;
  if (!botToken?.value) {
    db.prepare(
      `INSERT INTO settings (key, value) VALUES ('bot_import_token', ?)
       ON CONFLICT(key) DO UPDATE SET value = excluded.value`
    ).run(randomBytes(24).toString("hex"));
  }

  const taxMigrated = db.prepare(`SELECT value FROM settings WHERE key = 'default_tax_rate_migrated_5_3'`).get() as
    | { value: string }
    | undefined;
  if (!taxMigrated) {
    const taxRate = db.prepare(`SELECT value FROM settings WHERE key = 'default_tax_rate'`).get() as
      | { value: string }
      | undefined;
    if (!taxRate || taxRate.value === "" || taxRate.value === "0") {
      db.prepare(
        `INSERT INTO settings (key, value) VALUES ('default_tax_rate', '5.3')
         ON CONFLICT(key) DO UPDATE SET value = excluded.value`
      ).run();
    }
    db.prepare(`INSERT OR IGNORE INTO settings (key, value) VALUES ('default_tax_rate_migrated_5_3', '1')`).run();
  }

  db.prepare(`INSERT OR IGNORE INTO counters (name, value) VALUES ('work_order', 1000)`).run();
  db.prepare(`INSERT OR IGNORE INTO counters (name, value) VALUES ('estimate', 1000)`).run();
}

export function getDb() {
  if (global.__pendersDb) return global.__pendersDb;
  ensureDataDirs();
  const db = new Database(DB_PATH);
  createSchema(db);
  migrateSchema(db);
  seedDefaults(db);
  seedIfEmpty(db);
  global.__pendersDb = db;
  void import("./geo").then((geo) => geo.scheduleGeoHeal()).catch(() => undefined);
  return db;
}

export function getSetting(key: string, fallback = "") {
  const row = getDb().prepare(`SELECT value FROM settings WHERE key = ?`).get(key) as
    | { value: string }
    | undefined;
  return row?.value ?? fallback;
}

export function getSettings() {
  const rows = getDb().prepare(`SELECT key, value FROM settings`).all() as {
    key: string;
    value: string;
  }[];
  return Object.fromEntries(rows.map((row) => [row.key, row.value]));
}

export function setSetting(key: string, value: string) {
  getDb()
    .prepare(
      `INSERT INTO settings (key, value) VALUES (?, ?)
       ON CONFLICT(key) DO UPDATE SET value = excluded.value`
    )
    .run(key, value);
}

function nextCounter(name: "work_order" | "estimate", prefix: string) {
  const db = getDb();
  const tx = db.transaction(() => {
    db.prepare(`INSERT OR IGNORE INTO counters (name, value) VALUES (?, 1000)`).run(name);
    db.prepare(`UPDATE counters SET value = value + 1 WHERE name = ?`).run(name);
    const row = db.prepare(`SELECT value FROM counters WHERE name = ?`).get(name) as {
      value: number;
    };
    return `${prefix}-${row.value}`;
  });
  return tx();
}

export function nextWorkOrderNumber() {
  return nextCounter("work_order", "WO");
}

export function nextEstimateNumber() {
  return nextCounter("estimate", "EST");
}

export function touchWorkOrder(id: number) {
  getDb()
    .prepare(`UPDATE work_orders SET updated_at = ? WHERE id = ?`)
    .run(nowISO(), id);
}
