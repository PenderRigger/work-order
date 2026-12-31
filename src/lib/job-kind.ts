export type JobKind = "work_order" | "estimate";

export function normalizeJobKind(value: string | null | undefined): JobKind {
  return value === "estimate" ? "estimate" : "work_order";
}

export function isEstimateKind(value: string | null | undefined) {
  return normalizeJobKind(value) === "estimate";
}

export function jobHref(job: { id: number; kind?: string | null }) {
  return isEstimateKind(job.kind) ? `/estimates/${job.id}` : `/work-orders/${job.id}`;
}

export function jobPrintHref(job: { id: number; kind?: string | null }) {
  return `${jobHref(job)}/print`;
}
