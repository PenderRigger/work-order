import fs from "fs";
import path from "path";
import { randomUUID } from "crypto";
import { getDb, getSetting } from "./db";
import { nowISO } from "./format";
import { TMP_DIR, UPLOADS_DIR, ensureDataDirs } from "./paths";
import { mappedValue, parseMoney, parseWorkbook } from "./catalog-parse";
import type { ColumnMapping } from "./types";

type PendingImport = {
  token: string;
  originalName: string;
  storedPath: string;
  createdAt: number;
};

function pendingPath(token: string) {
  return path.join(TMP_DIR, `${token}.json`);
}

export function savePendingUpload(buffer: Buffer, originalName: string) {
  ensureDataDirs();
  const token = randomUUID();
  const storedPath = path.join(TMP_DIR, `${token}-${originalName.replace(/[^a-zA-Z0-9._-]/g, "_")}`);
  fs.writeFileSync(storedPath, buffer);
  const pending: PendingImport = {
    token,
    originalName,
    storedPath,
    createdAt: Date.now(),
  };
  fs.writeFileSync(pendingPath(token), JSON.stringify(pending));
  const parsed = parseWorkbook(buffer);
  return { token, originalName, sheets: parsed.sheets };
}

export function loadPending(token: string) {
  const metaFile = pendingPath(token);
  if (!fs.existsSync(metaFile)) return null;
  const pending = JSON.parse(fs.readFileSync(metaFile, "utf8")) as PendingImport;
  if (!fs.existsSync(pending.storedPath)) return null;
  const buffer = fs.readFileSync(pending.storedPath);
  return { pending, parsed: parseWorkbook(buffer), buffer };
}

function computeSellPrice(cost: number | null, listPrice: number | null, markup: number) {
  if (listPrice != null) return listPrice;
  if (cost != null) return Math.round(cost * (1 + markup / 100) * 100) / 100;
  return null;
}

export function importCatalog(opts: {
  token: string;
  distributor: string;
  sheets: string[];
  mapping: ColumnMapping;
  priceListId?: number;
}) {
  const loaded = loadPending(opts.token);
  if (!loaded) throw new Error("Upload expired. Please choose the workbook again.");
  const markup = Number(getSetting("default_markup_percent", "35"));
  const db = getDb();
  const ts = nowISO();
  const selected = opts.sheets.length ? opts.sheets : loaded.parsed.sheets.map((sheet) => sheet.name);

  const storedName = `${randomUUID()}-${loaded.pending.originalName.replace(/[^a-zA-Z0-9._-]/g, "_")}`;
  const storedPath = path.join(UPLOADS_DIR, storedName);
  fs.copyFileSync(loaded.pending.storedPath, storedPath);

  const tx = db.transaction(() => {
    let priceListId = opts.priceListId;
    if (priceListId) {
      db.prepare(`DELETE FROM catalog_items WHERE price_list_id = ?`).run(priceListId);
      db.prepare(
        `UPDATE price_lists SET distributor = ?, original_filename = ?, stored_filename = ?, sheet_names = ?, is_sample = 0, updated_at = ? WHERE id = ?`
      ).run(opts.distributor, loaded.pending.originalName, storedName, selected.join(", "), ts, priceListId);
    } else {
      const result = db
        .prepare(
          `INSERT INTO price_lists (distributor, original_filename, stored_filename, sheet_names, item_count, is_sample, uploaded_at, updated_at)
           VALUES (?, ?, ?, ?, 0, 0, ?, ?)`
        )
        .run(opts.distributor, loaded.pending.originalName, storedName, selected.join(", "), ts, ts);
      priceListId = Number(result.lastInsertRowid);
    }

    const insert = db.prepare(
      `INSERT INTO catalog_items
        (price_list_id, part_number, description, brand, category, unit, cost, list_price, markup_percent, sell_price, sheet_name, extra_json)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    );

    let count = 0;
    for (const sheetName of selected) {
      const rows = loaded.parsed.sheetData[sheetName] || [];
      for (const row of rows) {
        const part = mappedValue(row, opts.mapping.part_number);
        const description = mappedValue(row, opts.mapping.description);
        if (!part && !description) continue;
        const cost = parseMoney(mappedValue(row, opts.mapping.cost));
        const listPrice = parseMoney(mappedValue(row, opts.mapping.list_price));
        insert.run(
          priceListId,
          part || null,
          description || part,
          mappedValue(row, opts.mapping.brand) || opts.distributor,
          mappedValue(row, opts.mapping.category) || null,
          mappedValue(row, opts.mapping.unit) || "EA",
          cost,
          listPrice,
          markup,
          computeSellPrice(cost, listPrice, markup),
          sheetName,
          JSON.stringify(row)
        );
        count += 1;
      }
    }
    db.prepare(`UPDATE price_lists SET item_count = ?, updated_at = ? WHERE id = ?`).run(count, ts, priceListId);
    applyKingfisherRetailFromNewEngland(db);
    return priceListId;
  });

  const priceListId = tx();
  try {
    fs.unlinkSync(loaded.pending.storedPath);
    fs.unlinkSync(pendingPath(opts.token));
  } catch {
    // leftover temp files are harmless
  }
  return db.prepare(`SELECT * FROM price_lists WHERE id = ?`).get(priceListId);
}

export function deletePriceList(id: number) {
  const db = getDb();
  const list = db.prepare(`SELECT * FROM price_lists WHERE id = ?`).get(id) as
    | { stored_filename: string | null }
    | undefined;
  if (!list) return false;
  db.prepare(`DELETE FROM catalog_items WHERE price_list_id = ?`).run(id);
  db.prepare(`DELETE FROM price_lists WHERE id = ?`).run(id);
  if (list.stored_filename) {
    const filePath = path.join(UPLOADS_DIR, list.stored_filename);
    if (fs.existsSync(filePath)) fs.unlinkSync(filePath);
  }
  return true;
}

const ROPE_LINES = ["sta-set", "sta set", "staset", "viper", "endura"];

const NOMINAL_INCH_MM: Record<string, number> = {
  "1/8": 3,
  "3/16": 5,
  "1/4": 6,
  "5/16": 8,
  "3/8": 10,
  "7/16": 11,
  "1/2": 12,
  "9/16": 14,
  "5/8": 16,
  "3/4": 18,
  "7/8": 22,
  "1/1": 25,
};

function ropeLine(text: string) {
  const lower = text.toLowerCase();
  for (const line of ROPE_LINES) {
    if (lower.includes(line)) return line.replace(/[ -]/g, "");
  }
  return null;
}

function canonicalMm(value: number) {
  const rounded = Math.round(value);
  if (rounded === 13) return 12;
  if (rounded === 19) return 18;
  return rounded;
}

function ropeDiameterMm(text: string) {
  const inch = text.match(/(\d+)\s*\/\s*(\d+)\s*(?:"|in\b|inch)/i) || text.match(/\b(\d+)\s*\/\s*(\d+)\b/);
  if (inch) {
    const nominal = NOMINAL_INCH_MM[`${Number(inch[1])}/${Number(inch[2])}`];
    if (nominal != null) return nominal;
    return canonicalMm((Number(inch[1]) / Number(inch[2])) * 25.4);
  }
  const mm = text.match(/(\d+(?:\.\d+)?)\s*mm\b/i);
  if (mm) return canonicalMm(Number(mm[1]));
  return null;
}

function normalizeUnit(unit: string | null) {
  const value = (unit || "").trim().toLowerCase();
  if (!value) return "";
  if (/^(ft|foot|feet|lf|per foot|\/ft)$/.test(value)) return "ft";
  if (/^(ea|each|pc|pcs|piece)$/.test(value)) return "";
  if (/(spool|reel|coil)/.test(value)) return "spool";
  if (/^(m|meter|metre|meters|metres)$/.test(value)) return "m";
  return value;
}

function inferUnit(unit: string | null, description: string | null) {
  const normalized = normalizeUnit(unit);
  if (normalized) return normalized;
  const text = (description || "").toLowerCase();
  if (/(spool|reel|coil)/.test(text)) return "spool";
  if (/\b(ft|foot|feet|per foot)\b/.test(text)) return "ft";
  return "";
}

function defaultMarkedUpPrice(cost: number | null, markup: number | null) {
  if (cost == null) return null;
  return Math.round(cost * (1 + (markup ?? 35) / 100) * 100) / 100;
}

function ropePriceKey(line: string, diameterMm: number, unit: string) {
  return `${line}|${diameterMm}|${unit}`;
}

function lookupRopePrice(
  prices: Map<string, number>,
  pricesBySize: Map<string, { unit: string; price: number }[]>,
  line: string,
  diameterMm: number,
  unit: string
) {
  if (unit) {
    const exact = prices.get(ropePriceKey(line, diameterMm, unit));
    if (exact != null) return exact;
  }
  const candidates = pricesBySize.get(`${line}|${diameterMm}`) || [];
  if (!candidates.length) return null;
  if (!unit) {
    const unique = [...new Set(candidates.map((item) => item.price))];
    if (unique.length === 1) return unique[0];
    return candidates.find((item) => item.unit === "ft")?.price ?? candidates[0].price;
  }
  const unspecified = candidates.find((item) => !item.unit);
  return unspecified?.price ?? null;
}

/**
 * Kingfisher wholesale lists carry cost but no retail price. Jake wants Kingfisher retail
 * set to the same price as the matching New England Ropes line, so copy the New England
 * sell price onto Kingfisher items with the same rope line (Sta-Set, Viper, Endura) and diameter.
 */
export function applyKingfisherRetailFromNewEngland(db = getDb()) {
  const kingfisher = db
    .prepare(
      `SELECT i.id, i.part_number, i.description, i.cost, i.list_price, i.sell_price, i.markup_percent, i.unit
       FROM catalog_items i JOIN price_lists p ON p.id = i.price_list_id
       WHERE (lower(p.distributor) LIKE '%kingfisher%' OR lower(coalesce(i.brand, '')) LIKE '%kingfisher%')
         AND lower(p.distributor) LIKE '%kingfisher%'`
    )
    .all() as {
    id: number;
    part_number: string | null;
    description: string | null;
    cost: number | null;
    list_price: number | null;
    sell_price: number | null;
    markup_percent: number | null;
    unit: string | null;
  }[];
  if (!kingfisher.length) return 0;
  const ner = db
    .prepare(
      `SELECT i.description, i.part_number, i.sell_price, i.list_price, i.unit
       FROM catalog_items i JOIN price_lists p ON p.id = i.price_list_id
       WHERE (lower(p.distributor) LIKE '%new england%' OR lower(coalesce(i.brand, '')) LIKE '%new england%')
         AND lower(p.distributor) NOT LIKE '%kingfisher%'`
    )
    .all() as { description: string | null; part_number: string | null; sell_price: number | null; list_price: number | null; unit: string | null }[];
  const nerPrices = new Map<string, number>();
  const nerPricesBySize = new Map<string, { unit: string; price: number }[]>();
  for (const row of ner) {
    const text = `${row.description || ""} ${row.part_number || ""}`;
    const line = ropeLine(text);
    const dia = ropeDiameterMm(row.description || "");
    const price = row.sell_price ?? row.list_price;
    if (!line || dia == null || price == null) continue;
    const unit = inferUnit(row.unit, row.description);
    const key = ropePriceKey(line, dia, unit);
    if (!nerPrices.has(key)) nerPrices.set(key, price);
    const sizeKey = `${line}|${dia}`;
    const bucket = nerPricesBySize.get(sizeKey) || [];
    bucket.push({ unit, price });
    nerPricesBySize.set(sizeKey, bucket);
  }
  const update = db.prepare(`UPDATE catalog_items SET list_price = ?, sell_price = ? WHERE id = ?`);
  let matched = 0;
  for (const row of kingfisher) {
    if (row.list_price != null) continue;
    if (row.sell_price != null) {
      const autoPrice = defaultMarkedUpPrice(row.cost, row.markup_percent);
      if (autoPrice == null || row.sell_price !== autoPrice) continue;
    }
    const text = `${row.description || ""} ${row.part_number || ""}`;
    const line = ropeLine(text);
    const dia = ropeDiameterMm(row.description || "");
    if (!line || dia == null) continue;
    const price = lookupRopePrice(nerPrices, nerPricesBySize, line, dia, inferUnit(row.unit, row.description));
    if (price == null) continue;
    update.run(price, price, row.id);
    matched += 1;
  }
  return matched;
}
