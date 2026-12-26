import * as XLSX from "xlsx";
import type { ColumnMapping, SheetPreview } from "./types";

const FIELD_ALIASES: Record<keyof ColumnMapping, string[]> = {
  part_number: [
    "part number",
    "part #",
    "part no",
    "part no.",
    "partnum",
    "part",
    "sku",
    "item number",
    "item #",
    "item no",
    "catalog number",
    "catalog #",
    "mfg part",
    "mfr part",
    "pn",
    "p/n",
  ],
  description: [
    "description",
    "item name",
    "item description",
    "product",
    "product name",
    "name",
    "title",
    "desc",
  ],
  brand: ["brand", "manufacturer", "mfr", "mfg", "make", "vendor brand"],
  category: ["category", "type", "group", "class", "product category", "family"],
  cost: [
    "cost",
    "distributor price",
    "dealer price",
    "dealer cost",
    "net",
    "net price",
    "wholesale",
    "your price",
    "unit cost",
    "buy price",
    "purchase price",
  ],
  list_price: [
    "retail",
    "list price",
    "msrp",
    "list",
    "retail price",
    "sell price",
    "map",
    "suggested retail",
  ],
  unit: ["unit", "uom", "unit of measure", "each", "pack", "um"],
};

function normalizeHeader(value: string) {
  return value.toLowerCase().replace(/[_./\\-]+/g, " ").replace(/\s+/g, " ").trim();
}

function scoreHeader(header: string, aliases: string[]) {
  const normalized = normalizeHeader(header);
  if (!normalized) return 0;
  if (aliases.includes(normalized)) return 100;
  for (const alias of aliases) {
    if (normalized === alias) return 100;
    if (normalized.includes(alias) || alias.includes(normalized)) return 70;
  }
  return 0;
}

export function suggestMapping(headers: string[]): ColumnMapping {
  const mapping: ColumnMapping = {
    part_number: null,
    description: null,
    brand: null,
    category: null,
    cost: null,
    list_price: null,
    unit: null,
  };
  const used = new Set<string>();
  (Object.keys(FIELD_ALIASES) as (keyof ColumnMapping)[]).forEach((field) => {
    let best: { header: string; score: number } | null = null;
    for (const header of headers) {
      if (used.has(header)) continue;
      const score = scoreHeader(header, FIELD_ALIASES[field]);
      if (score > 0 && (!best || score > best.score)) best = { header, score };
    }
    if (best) {
      mapping[field] = best.header;
      used.add(best.header);
    }
  });
  return mapping;
}

function cellText(value: unknown) {
  if (value == null) return "";
  if (value instanceof Date) return value.toISOString().slice(0, 10);
  return String(value).trim();
}

function findHeaderRow(rows: unknown[][]) {
  let bestIndex = 0;
  let bestScore = -1;
  const limit = Math.min(rows.length, 15);
  for (let i = 0; i < limit; i++) {
    const cells = (rows[i] || []).map(cellText).filter(Boolean);
    if (cells.length < 2) continue;
    const mapping = suggestMapping(cells);
    const score =
      cells.length +
      (mapping.part_number ? 5 : 0) +
      (mapping.description ? 5 : 0) +
      (mapping.cost || mapping.list_price ? 4 : 0);
    if (score > bestScore) {
      bestScore = score;
      bestIndex = i;
    }
  }
  return bestIndex;
}

function uniqueHeaders(raw: string[]) {
  const seen = new Map<string, number>();
  return raw.map((header, index) => {
    const base = header || `Column ${index + 1}`;
    const count = seen.get(base) || 0;
    seen.set(base, count + 1);
    return count === 0 ? base : `${base} (${count + 1})`;
  });
}

export function parseWorkbook(buffer: Buffer) {
  const workbook = XLSX.read(buffer, { type: "buffer", cellDates: true, raw: false });
  const sheets: SheetPreview[] = [];
  const sheetData: Record<string, Record<string, string>[]> = {};

  for (const name of workbook.SheetNames) {
    const sheet = workbook.Sheets[name];
    const rows = XLSX.utils.sheet_to_json<(string | number | Date | null)[]>(sheet, {
      header: 1,
      defval: "",
      raw: false,
    }) as unknown[][];
    if (!rows.length) {
      sheets.push({
        name,
        headers: [],
        sampleRows: [],
        rowCount: 0,
        suggestedMapping: suggestMapping([]),
      });
      sheetData[name] = [];
      continue;
    }
    const headerIndex = findHeaderRow(rows);
    const headers = uniqueHeaders((rows[headerIndex] || []).map(cellText));
    const records: Record<string, string>[] = [];
    for (let i = headerIndex + 1; i < rows.length; i++) {
      const row = rows[i] || [];
      const record: Record<string, string> = {};
      let empty = true;
      headers.forEach((header, col) => {
        const value = cellText(row[col]);
        record[header] = value;
        if (value) empty = false;
      });
      if (!empty) records.push(record);
    }
    sheetData[name] = records;
    sheets.push({
      name,
      headers,
      sampleRows: records.slice(0, 8),
      rowCount: records.length,
      suggestedMapping: suggestMapping(headers),
    });
  }

  return { sheets, sheetData };
}

export function parseMoney(value: string | null | undefined) {
  if (!value) return null;
  const cleaned = String(value).replace(/[^0-9.-]/g, "");
  if (!cleaned || cleaned === "-" || cleaned === ".") return null;
  const n = Number(cleaned);
  return Number.isFinite(n) ? n : null;
}

export function mappedValue(row: Record<string, string>, column: string | null) {
  if (!column) return "";
  return (row[column] || "").trim();
}
