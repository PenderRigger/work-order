const WINDOW_MS = 15 * 60 * 1000;
const MAX_FAILURES = 8;

type Attempt = { failures: number; resetAt: number };

const attempts = new Map<string, Attempt>();

function prune(now: number) {
  for (const [key, value] of attempts) {
    if (value.resetAt <= now) attempts.delete(key);
  }
}

export function clientKey(request: Request) {
  const forwarded = request.headers.get("x-forwarded-for");
  if (forwarded) return forwarded.split(",")[0]?.trim() || "unknown";
  return request.headers.get("x-real-ip")?.trim() || "unknown";
}

export function loginAllowed(key: string, now = Date.now()) {
  prune(now);
  const current = attempts.get(key);
  if (!current) return true;
  return current.failures < MAX_FAILURES;
}

export function recordLoginFailure(key: string, now = Date.now()) {
  prune(now);
  const current = attempts.get(key);
  if (!current || current.resetAt <= now) {
    attempts.set(key, { failures: 1, resetAt: now + WINDOW_MS });
    return;
  }
  current.failures += 1;
}

export function clearLoginFailures(key: string) {
  attempts.delete(key);
}

export function retryAfterSeconds(key: string, now = Date.now()) {
  const current = attempts.get(key);
  if (!current) return 0;
  return Math.max(1, Math.ceil((current.resetAt - now) / 1000));
}
