import { NextResponse } from "next/server";
import { exchangeGoogleCode } from "@/lib/google-calendar";

export const runtime = "nodejs";

export async function GET(request: Request) {
  const url = new URL(request.url);
  const code = url.searchParams.get("code");
  if (!code) return NextResponse.redirect(`${url.origin}/calendar?google=error`);
  try {
    await exchangeGoogleCode(url.origin, code);
    return NextResponse.redirect(`${url.origin}/calendar?google=connected`);
  } catch {
    return NextResponse.redirect(`${url.origin}/calendar?google=error`);
  }
}
