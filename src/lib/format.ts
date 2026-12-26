export function money(value: number | null | undefined) {
  const n = Number(value || 0);
  return n.toLocaleString("en-US", { style: "currency", currency: "USD" });
}

export function hoursLabel(value: number | null | undefined) {
  const n = Number(value || 0);
  return `${n.toFixed(2)} hr`;
}

export function todayISO() {
  return new Date().toISOString().slice(0, 10);
}

export function nowISO() {
  return new Date().toISOString();
}

export function formatWhen(value: string | null | undefined) {
  if (!value) return "";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return value;
  return date.toLocaleString("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
    hour: "numeric",
    minute: "2-digit",
  });
}

export function slugify(value: string) {
  return value
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/(^-|-$)/g, "")
    .slice(0, 48);
}

export function digitsOnly(phone: string | null | undefined) {
  return (phone || "").replace(/[^\d+]/g, "");
}

export function lineTotal(quantity: number, unitPrice: number) {
  return roundMoney(Number(quantity || 0) * Number(unitPrice || 0));
}

export function roundMoney(value: number) {
  return Math.round((Number(value) + Number.EPSILON) * 100) / 100;
}

export function roundHours(value: number) {
  return Math.round((Number(value) + Number.EPSILON) * 100) / 100;
}

export const LINE_ITEM_STATES = [
  { value: "to_be_used", label: "To Be Used" },
  { value: "ordered", label: "Ordered" },
  { value: "used", label: "Used" },
] as const;
