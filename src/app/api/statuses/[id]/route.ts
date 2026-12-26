import { badRequest, json, notFound, parseId, readJson } from "@/lib/api";
import { getDb } from "@/lib/db";

export const runtime = "nodejs";

export async function PATCH(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const id = parseId((await params).id);
  if (!id) return badRequest("Invalid status");
  const db = getDb();
  const current = db.prepare(`SELECT * FROM statuses WHERE id = ?`).get(id) as
    | { name: string; color: string; sort_order: number }
    | undefined;
  if (!current) return notFound("Status not found");
  const body = await readJson<{ name?: string; color?: string; sort_order?: number }>(request);
  db.prepare(`UPDATE statuses SET name = ?, color = ?, sort_order = ? WHERE id = ?`).run(
    body.name ?? current.name,
    body.color ?? current.color,
    body.sort_order ?? current.sort_order,
    id
  );
  return json(db.prepare(`SELECT * FROM statuses WHERE id = ?`).get(id));
}

export async function DELETE(_: Request, { params }: { params: Promise<{ id: string }> }) {
  const id = parseId((await params).id);
  if (!id) return badRequest("Invalid status");
  const db = getDb();
  const current = db.prepare(`SELECT * FROM statuses WHERE id = ?`).get(id) as { is_system: number } | undefined;
  if (!current) return notFound("Status not found");
  if (current.is_system) return badRequest("Built-in statuses cannot be deleted");
  const used = db.prepare(`SELECT COUNT(*) as n FROM work_orders WHERE status_id = ?`).get(id) as { n: number };
  if (used.n) return badRequest("Move work orders off this status before deleting it");
  db.prepare(`DELETE FROM statuses WHERE id = ?`).run(id);
  return json({ ok: true });
}
