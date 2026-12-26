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
