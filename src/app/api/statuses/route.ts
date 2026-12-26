import { badRequest, json, readJson } from "@/lib/api";
import { getDb } from "@/lib/db";
import { slugify } from "@/lib/format";
import { listStatuses } from "@/lib/queries";

export const runtime = "nodejs";

export async function GET() {
  return json(listStatuses());
}

export async function POST(request: Request) {
  const body = await readJson<{ name?: string; color?: string }>(request);
  if (!body.name?.trim()) return badRequest("Status name is required");
  const db = getDb();
  const max = db.prepare(`SELECT COALESCE(MAX(sort_order), 0) as n FROM statuses`).get() as { n: number };
  const slugBase = slugify(body.name) || "status";
  let slug = slugBase;
  let i = 2;
  while (db.prepare(`SELECT id FROM statuses WHERE slug = ?`).get(slug)) {
    slug = `${slugBase}-${i++}`;
  }
  const result = db
    .prepare(`INSERT INTO statuses (name, slug, color, sort_order, is_system) VALUES (?, ?, ?, ?, 0)`)
    .run(body.name.trim(), slug, body.color || "#6B7280", max.n + 1);
  return json(db.prepare(`SELECT * FROM statuses WHERE id = ?`).get(Number(result.lastInsertRowid)), 201);
}
