import { NextResponse } from "next/server";
import {
  SESSION_COOKIE,
  createSessionToken,
  getAppPassword,
  getSessionSecret,
  isAuthConfigured,
  isDevAuthBypass,
  isProduction,
  passwordsMatch,
  safeNextPath,
  sessionCookieOptions,
} from "@/lib/session";
import {
  clearLoginFailures,
  clientKey,
  loginAllowed,
  recordLoginFailure,
  retryAfterSeconds,
} from "@/lib/login-limit";

export const runtime = "nodejs";

export async function POST(request: Request) {
  if (isDevAuthBypass()) {
    return NextResponse.json({ ok: true, redirect: "/" });
  }

  if (!isAuthConfigured()) {
    const message = isProduction()
      ? "Login is not configured. Set APP_PASSWORD and SESSION_SECRET on the server."
      : "Set APP_PASSWORD in .env.local to enable login.";
    return NextResponse.json({ error: message }, { status: 503 });
  }

  const key = clientKey(request);
  if (!loginAllowed(key)) {
    return NextResponse.json(
      { error: "Too many sign-in attempts. Try again later." },
      { status: 429, headers: { "Retry-After": String(retryAfterSeconds(key)) } },
    );
  }

  let password = "";
  let next = "/";
  const contentType = request.headers.get("content-type") || "";
  try {
    if (contentType.includes("application/json")) {
      const body = (await request.json()) as { password?: unknown; next?: unknown };
      password = typeof body.password === "string" ? body.password : "";
      next = typeof body.next === "string" ? body.next : "/";
    } else {
      const form = await request.formData();
      password = String(form.get("password") || "");
      next = String(form.get("next") || "/");
    }
  } catch {
    return NextResponse.json({ error: "Invalid login request" }, { status: 400 });
  }

  const expected = getAppPassword();
  const secret = getSessionSecret();
  if (!expected || !secret) {
    return NextResponse.json({ error: "Login is not configured." }, { status: 503 });
  }

  const matched = await passwordsMatch(password, expected);
  if (!matched) {
    recordLoginFailure(key);
    return NextResponse.json({ error: "Incorrect password" }, { status: 401 });
  }

  clearLoginFailures(key);
  const redirect = safeNextPath(next);
  const response = NextResponse.json({ ok: true, redirect });
  response.cookies.set(SESSION_COOKIE, await createSessionToken(secret), sessionCookieOptions(request));
  return response;
}
