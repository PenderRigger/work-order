import { timingSafeEqual } from "crypto";
import { getSetting } from "./db";
import {
  SESSION_COOKIE,
  getSessionSecret,
  isDevAuthBypass,
  readCookie,
  verifySessionToken,
} from "./session";

export function extractBotToken(request: Request) {
  const header = request.headers.get("authorization") || "";
  if (header.toLowerCase().startsWith("bearer ")) {
    return header.slice(7).trim();
  }
  return (request.headers.get("x-bot-api-key") || "").trim();
}

export function hasBotTokenHeader(request: Request) {
  return Boolean(extractBotToken(request));
}

function tokensMatch(provided: string, expected: string) {
  if (!provided || !expected) return false;
  const left = Buffer.from(provided);
  const right = Buffer.from(expected);
  if (left.length !== right.length) return false;
  return timingSafeEqual(left, right);
}

export function botTokenMatches(provided: string) {
  if (!provided) return false;
  const envToken = process.env.BOT_IMPORT_TOKEN?.trim() || "";
  const stored = getSetting("bot_import_token");
  return tokensMatch(provided, envToken) || tokensMatch(provided, stored);
}

export async function hasValidSession(request: Request) {
  if (isDevAuthBypass()) return true;
  const secret = getSessionSecret();
  if (!secret) return false;
  const token = readCookie(request.headers.get("cookie"), SESSION_COOKIE);
  return verifySessionToken(token, secret);
}

export async function authorizeRecordingImport(request: Request) {
  if (await hasValidSession(request)) return true;
  return botTokenMatches(extractBotToken(request));
}

export function getBotImportToken() {
  return getSetting("bot_import_token");
}
