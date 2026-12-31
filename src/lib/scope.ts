const LEADING_BULLET = /^[-–—*•]\s*/;

export function formatScopeLines(scope: string | null | undefined): string[] {
  if (!scope) return [];
  return scope
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean)
    .map((line) => `- ${line.replace(LEADING_BULLET, "").trim()}`)
    .filter((line) => line !== "- ");
}

export function formatScopeText(scope: string | null | undefined): string {
  return formatScopeLines(scope).join("\n");
}
