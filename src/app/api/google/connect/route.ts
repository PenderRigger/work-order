import { NextResponse } from "next/server";
import { getSetting } from "@/lib/db";
import { googleAuthUrl } from "@/lib/google-calendar";

export const runtime = "nodejs";

export async function GET(request: Request) {
  if (!getSetting("google_client_id") || !getSetting("google_client_secret")) {
    return NextResponse.json({ error: "Add a Google OAuth client ID and secret in Settings first" }, { status: 400 });
  }
  const origin = new URL(request.url).origin;
  return NextResponse.redirect(googleAuthUrl(origin));
}
