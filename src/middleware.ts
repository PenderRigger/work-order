import { NextResponse } from "next/server";
import type { NextRequest } from "next/server";
import {
  SESSION_COOKIE,
  getSessionSecret,
  isAuthRequired,
  isDevAuthBypass,
  isPublicPath,
  safeNextPath,
  verifySessionToken,
} from "@/lib/session";

function botImportToken(request: NextRequest) {
  const header = request.headers.get("authorization") || "";
  if (header.toLowerCase().startsWith("bearer ")) return header.slice(7).trim();
  return (request.headers.get("x-bot-api-key") || "").trim();
}

const globalAuth = globalThis as typeof globalThis & { __pssAuthBypassWarned?: boolean };

function warnDevBypass() {
  if (globalAuth.__pssAuthBypassWarned) return;
  globalAuth.__pssAuthBypassWarned = true;
  console.warn(
    "[auth] APP_PASSWORD is not set. Local development is running without login protection. Set APP_PASSWORD and SESSION_SECRET in .env.local before deploying.",
  );
}

function unauthorizedApi() {
  return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
}

function loginRedirect(request: NextRequest) {
  const loginUrl = request.nextUrl.clone();
  loginUrl.pathname = "/login";
  const next = `${request.nextUrl.pathname}${request.nextUrl.search}`;
  loginUrl.search = "";
  if (next && next !== "/") {
    loginUrl.searchParams.set("next", safeNextPath(next));
  }
  return NextResponse.redirect(loginUrl);
}

export async function middleware(request: NextRequest) {
  const { pathname } = request.nextUrl;

  if (isDevAuthBypass()) {
    warnDevBypass();
    if (pathname === "/login") {
      return NextResponse.redirect(new URL("/", request.url));
    }
    return NextResponse.next();
  }

  if (isPublicPath(pathname)) {
    if (pathname === "/login") {
      const secret = getSessionSecret();
      const token = request.cookies.get(SESSION_COOKIE)?.value;
      if (secret && (await verifySessionToken(token, secret))) {
        const next = safeNextPath(request.nextUrl.searchParams.get("next"));
        return NextResponse.redirect(new URL(next, request.url));
      }
    }
    return NextResponse.next();
  }

  if (!isAuthRequired()) {
    return NextResponse.next();
  }

  const secret = getSessionSecret();
  const token = request.cookies.get(SESSION_COOKIE)?.value;
  const authenticated = Boolean(secret && (await verifySessionToken(token, secret)));

  if (authenticated) {
    return NextResponse.next();
  }

  if (pathname === "/api/recordings/import" && botImportToken(request)) {
    return NextResponse.next();
  }

  if (pathname.startsWith("/api/")) {
    return unauthorizedApi();
  }

  return loginRedirect(request);
}

export const config = {
  matcher: ["/((?!_next/static|_next/image).*)"],
};
