function itemText(value: unknown): string | null {
  if (typeof value === "string") {
    const text = value.trim();
    return text ? text : null;
  }
  if (typeof value === "number" && Number.isFinite(value)) return String(value);
  if (!value || typeof value !== "object") return null;
  const row = value as Record<string, unknown>;
  for (const key of ["text", "title", "item", "task", "description", "action", "name"]) {
    const candidate = row[key];
    if (typeof candidate === "string" && candidate.trim()) return candidate.trim();
  }
  return null;
}

function splitPlainText(value: string) {
  return value
    .split(/\r?\n|;/)
    .map((part) => part.replace(/^\s*(?:[-*]|\d+[.)])\s*/, "").trim())
    .filter(Boolean);
}

export function normalizeActionItems(value: unknown): string[] {
  if (value === undefined || value === null || value === "") return [];
  if (Array.isArray(value)) {
    return value.map(itemText).filter((item): item is string => Boolean(item));
  }
  if (typeof value === "object") {
    const row = value as Record<string, unknown>;
    if (Array.isArray(row.items)) return normalizeActionItems(row.items);
    if (Array.isArray(row.actionItems)) return normalizeActionItems(row.actionItems);
    if (Array.isArray(row.action_items)) return normalizeActionItems(row.action_items);
    const single = itemText(value);
    return single ? [single] : [];
  }
  if (typeof value !== "string") return [];
  const text = value.trim();
  if (!text) return [];
  if ((text.startsWith("[") && text.endsWith("]")) || (text.startsWith("{") && text.endsWith("}"))) {
    try {
      return normalizeActionItems(JSON.parse(text));
    } catch {
      /* fall through to plain text */
    }
  }
  return splitPlainText(text);
}

export function serializeActionItems(value: unknown) {
  const items = normalizeActionItems(value);
  return items.length ? JSON.stringify(items) : null;
}

export function parseStoredActionItems(value: string | null | undefined) {
  return normalizeActionItems(value);
}
