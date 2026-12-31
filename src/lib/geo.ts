import { getDb, getSetting, setSetting } from "./db";
import { nowISO } from "./format";

const USER_AGENT = "PendersSailingSolutions/1.0 (job map for a marine service shop)";
export const SHOP_FALLBACK = { latitude: 37.5409, longitude: -76.3419, label: "Deltaville, VA" };
const FAIL_TTL_MS = 6 * 60 * 60 * 1000;
const GEOCODE_VERSION = "4";
const VIEWBOX = "-78.6,38.6,-75.2,36.4";

const STATE_NAMES: Record<string, string> = {
  alabama: "AL", alaska: "AK", arizona: "AZ", arkansas: "AR", california: "CA", colorado: "CO",
  connecticut: "CT", delaware: "DE", florida: "FL", georgia: "GA", hawaii: "HI", idaho: "ID",
  illinois: "IL", indiana: "IN", iowa: "IA", kansas: "KS", kentucky: "KY", louisiana: "LA",
  maine: "ME", maryland: "MD", massachusetts: "MA", michigan: "MI", minnesota: "MN",
  mississippi: "MS", missouri: "MO", montana: "MT", nebraska: "NE", nevada: "NV",
  "new hampshire": "NH", "new jersey": "NJ", "new mexico": "NM", "new york": "NY",
  "north carolina": "NC", "north dakota": "ND", ohio: "OH", oklahoma: "OK", oregon: "OR",
  pennsylvania: "PA", "rhode island": "RI", "south carolina": "SC", "south dakota": "SD",
  tennessee: "TN", texas: "TX", utah: "UT", vermont: "VT", virginia: "VA", washington: "WA",
  "west virginia": "WV", wisconsin: "WI", wyoming: "WY", "district of columbia": "DC",
};

const STATE_ABBR = new Set(Object.values(STATE_NAMES));

export type GeoPoint = { latitude: number; longitude: number; label: string; state?: string | null };

type CacheRow = {
  latitude: number | null;
  longitude: number | null;
  label: string | null;
  updated_at: string;
};

type NominatimHit = {
  lat: string;
  lon: string;
  display_name: string;
  address?: {
    state?: string;
    "ISO3166-2-lvl4"?: string;
    town?: string;
    city?: string;
    village?: string;
    hamlet?: string;
    county?: string;
  };
};

function cacheGet(query: string) {
  return getDb()
    .prepare(`SELECT latitude, longitude, label, updated_at FROM geocode_cache WHERE query = ?`)
    .get(query) as CacheRow | undefined;
}

function cacheSet(query: string, point: GeoPoint | null) {
  getDb()
    .prepare(
      `INSERT INTO geocode_cache (query, latitude, longitude, label, updated_at)
       VALUES (?, ?, ?, ?, ?)
       ON CONFLICT(query) DO UPDATE SET
         latitude = excluded.latitude,
         longitude = excluded.longitude,
         label = excluded.label,
         updated_at = excluded.updated_at`
    )
    .run(query, point?.latitude ?? null, point?.longitude ?? null, point?.label ?? null, nowISO());
}

function cacheFresh(row: CacheRow) {
  if (row.latitude != null && row.longitude != null) return true;
  const updated = Date.parse(row.updated_at);
  if (!Number.isFinite(updated)) return false;
  return Date.now() - updated < FAIL_TTL_MS;
}

export function milesBetween(a: { latitude: number; longitude: number }, b: { latitude: number; longitude: number }) {
  const toRad = (value: number) => (value * Math.PI) / 180;
  const dLat = toRad(b.latitude - a.latitude);
  const dLon = toRad(b.longitude - a.longitude);
  const lat1 = toRad(a.latitude);
  const lat2 = toRad(b.latitude);
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(lat1) * Math.cos(lat2) * Math.sin(dLon / 2) ** 2;
  return 3958.8 * 2 * Math.atan2(Math.sqrt(h), Math.sqrt(1 - h));
}

export function namedState(text: string): string | null {
  const value = text.trim();
  if (!value) return null;
  const abbr = value.match(/\b([A-Z]{2})\b(?:\s+\d{5}(?:-\d{4})?)?\s*$/);
  if (abbr && STATE_ABBR.has(abbr[1])) return abbr[1];
  const lower = value.toLowerCase();
  const names = Object.entries(STATE_NAMES).sort((a, b) => b[0].length - a[0].length);
  for (const [name, code] of names) {
    const pattern = new RegExp(`\\b${name.replace(" ", "\\s+")}\\b`);
    if (pattern.test(lower)) return code;
  }
  const anyAbbr = value.match(/\b([A-Z]{2})\b/g) || [];
  for (const code of anyAbbr) {
    if (STATE_ABBR.has(code)) return code;
  }
  return null;
}

function resultState(hit: NominatimHit): string | null {
  const iso = hit.address?.["ISO3166-2-lvl4"];
  if (iso?.startsWith("US-") && iso.length === 5) return iso.slice(3);
  const state = hit.address?.state?.trim();
  if (!state) return namedState(hit.display_name);
  if (STATE_ABBR.has(state.toUpperCase())) return state.toUpperCase();
  return STATE_NAMES[state.toLowerCase()] || namedState(state);
}

function looksLikeSlip(part: string) {
  if (/\b(st|street|rd|road|dr|drive|ln|lane|ave|avenue|blvd|hwy|highway|way|ct|court|pkwy|pike|pl|place|cir|circle|trl|trail)\b/i.test(part)) {
    return false;
  }
  return /\b(slip|dock|berth|mooring|pier|row)\b/i.test(part);
}

function looksLikeStreet(part: string) {
  if (looksLikeSlip(part)) return false;
  return /\d/.test(part) || /\b(st|street|rd|road|dr|drive|ln|lane|ave|avenue|blvd|hwy|highway|way|ct|court|pkwy|pike|pl|place|cir|circle|trl|trail)\b/i.test(part);
}

export function addressPortion(location: string) {
  const trimmed = location.trim();
  if (!trimmed) return "";
  const parts = trimmed.split(",").map((part) => part.trim()).filter(Boolean);
  if (parts.length <= 1) return trimmed;
  const first = parts[0];
  const rest = parts.slice(1).join(", ");
  const restLooksLikeAddress = looksLikeStreet(rest) || Boolean(zipOf(rest)) || Boolean(namedState(rest));
  if (!looksLikeStreet(first) && rest && restLooksLikeAddress) return rest;
  return trimmed;
}

export function dropSuite(address: string) {
  return address
    .replace(/,?\s*(?:ste|suite|unit|apt|apartment|#)\s*[A-Z0-9-]+/gi, "")
    .replace(/\s+/g, " ")
    .replace(/\s+,/g, ",")
    .replace(/,+/g, ",")
    .replace(/^[,\s]+|[,\s]+$/g, "")
    .trim();
}

function zipOf(text: string) {
  return text.match(/\b(\d{5})(?:-\d{4})?\b/)?.[1] || "";
}

function townAndState(text: string) {
  const zip = zipOf(text);
  const state = namedState(text);
  const withoutZip = text.replace(/\b\d{5}(?:-\d{4})?\b/g, " ").replace(/\s+/g, " ").trim();
  const parts = withoutZip.split(",").map((part) => part.trim()).filter(Boolean);
  let town = "";
  if (parts.length >= 2) {
    const last = parts[parts.length - 1];
    const lastState = namedState(last);
    town = lastState ? parts[parts.length - 2] : last;
  } else if (parts.length === 1) {
    town = parts[0].replace(new RegExp(`\\b${state || ""}\\b`, "i"), "").trim();
  }
  town = town.replace(/\([^)]*\)/g, " ").replace(/\s+/g, " ").trim();
  const parenTown = text.match(/\(([A-Za-z .'-]+)\)/)?.[1]?.trim();
  return { town, state, zip, parenTown };
}

function streetTownState(text: string) {
  const { town, state } = townAndState(text);
  const parts = dropSuite(text).split(",").map((part) => part.trim()).filter(Boolean);
  const street = parts.find((part) => looksLikeStreet(part)) || "";
  if (street && town && state) return `${street}, ${town}, ${state}`;
  if (street && town) return `${street}, ${town}`;
  return "";
}

export function geocodeQueries(raw: string, yardAddress?: string | null) {
  const source = (yardAddress || "").trim() || addressPortion(raw);
  if (!source) return [];
  const queries: string[] = [];
  const push = (value: string) => {
    const next = value.replace(/\s+/g, " ").trim();
    if (next.length >= 3 && !queries.includes(next)) queries.push(next);
  };
  push(source);
  const noSuite = dropSuite(source);
  push(noSuite);
  push(streetTownState(source));
  const { town, state, zip, parenTown } = townAndState(source);
  if (town && zip) push(`${town}, ${zip}`);
  if (town && state) push(`${town}, ${state}`);
  if (parenTown && state) push(`${parenTown}, ${state}`);
  if (zip) push(zip);
  const bareName = raw.split(",")[0]?.trim().toLowerCase() || "";
  return queries.filter((query) => {
    if (raw.includes(",") && query.toLowerCase() === bareName && !looksLikeStreet(query) && !zipOf(query) && !namedState(query)) {
      return false;
    }
    return true;
  });
}

function parsedCoord(value: string) {
  if (!value.trim()) return null;
  const n = Number(value);
  return Number.isFinite(n) ? n : null;
}

function shopOrigin() {
  const lat = parsedCoord(getSetting("shop_latitude"));
  const lng = parsedCoord(getSetting("shop_longitude"));
  if (lat != null && lng != null) return { latitude: lat, longitude: lng };
  return SHOP_FALLBACK;
}

export function isPlausiblePoint(query: string, point: { latitude: number; longitude: number; state?: string | null }) {
  if (!Number.isFinite(point.latitude) || !Number.isFinite(point.longitude)) return false;
  const expected = namedState(query);
  const actual = point.state || null;
  if (expected && actual && expected !== actual) return false;
  const miles = milesBetween(shopOrigin(), point);
  if (expected && actual && expected !== actual) return false;
  if (expected && !actual && miles > 400) return false;
  if (expected && miles > 1200) return false;
  if (!expected && miles > 900) return false;
  return true;
}

class GeocodeUnavailable extends Error {}

const GEOCODER_COOLDOWN_MS = 60_000;
let geocoderUnavailableUntil = 0;

export function isGeocoderCoolingDown() {
  return Date.now() < geocoderUnavailableUntil;
}

function markGeocoderUnavailable() {
  geocoderUnavailableUntil = Date.now() + GEOCODER_COOLDOWN_MS;
}

async function nominatim(query: string): Promise<GeoPoint | null> {
  const url = new URL("https://nominatim.openstreetmap.org/search");
  url.searchParams.set("q", query);
  url.searchParams.set("format", "json");
  url.searchParams.set("limit", "5");
  url.searchParams.set("countrycodes", "us");
  url.searchParams.set("addressdetails", "1");
  url.searchParams.set("viewbox", VIEWBOX);
  url.searchParams.set("bounded", "0");
  let response: Response;
  try {
    response = await fetch(url, {
      headers: { "User-Agent": USER_AGENT, Accept: "application/json" },
      cache: "no-store",
    });
  } catch {
    markGeocoderUnavailable();
    throw new GeocodeUnavailable("Nominatim request failed");
  }
  if (!response.ok) {
    markGeocoderUnavailable();
    throw new GeocodeUnavailable(`Nominatim returned ${response.status}`);
  }
  const rows = (await response.json()) as NominatimHit[];
  const hits: GeoPoint[] = [];
  for (const hit of rows) {
    const point: GeoPoint = {
      latitude: Number(hit.lat),
      longitude: Number(hit.lon),
      label: hit.display_name,
      state: resultState(hit),
    };
    if (isPlausiblePoint(query, point)) hits.push(point);
  }
  if (!hits.length) return null;
  if (!namedState(query)) {
    hits.sort((a, b) => milesBetween(shopOrigin(), a) - milesBetween(shopOrigin(), b));
  }
  return hits[0];
}

let queue: Promise<unknown> = Promise.resolve();

function enqueue<T>(task: () => Promise<T>) {
  const run = queue.then(task, task);
  queue = run.then(
    () => undefined,
    () => undefined
  );
  return run;
}

async function pause() {
  await new Promise((resolve) => setTimeout(resolve, 1100));
}

export async function geocodeLocation(raw: string, yardAddress?: string | null): Promise<GeoPoint | null> {
  const query = raw.trim();
  const yard = yardAddress?.trim() || "";
  if (!query && !yard) return null;
  const cacheKey = `${query}||${yard}`.toLowerCase();
  const cached = cacheGet(cacheKey);
  if (cached && cacheFresh(cached)) {
    if (cached.latitude == null || cached.longitude == null) return null;
    const point = { latitude: cached.latitude, longitude: cached.longitude, label: cached.label || query, state: namedState(cached.label || "") };
    if (isPlausiblePoint(`${query} ${yard}`, point)) return point;
  }

  return enqueue(async () => {
    const again = cacheGet(cacheKey);
    if (again && cacheFresh(again)) {
      if (again.latitude == null || again.longitude == null) return null;
      const point = { latitude: again.latitude, longitude: again.longitude, label: again.label || query, state: namedState(again.label || "") };
      if (isPlausiblePoint(`${query} ${yard}`, point)) return point;
    }
    if (isGeocoderCoolingDown()) return null;
    try {
      for (const candidate of geocodeQueries(query || yard, yard || null)) {
        const point = await nominatim(candidate);
        await pause();
        if (point && isPlausiblePoint(`${query} ${yard} ${candidate}`, point)) {
          cacheSet(cacheKey, point);
          return point;
        }
      }
    } catch (err) {
      if (err instanceof GeocodeUnavailable) return null;
      throw err;
    }
    cacheSet(cacheKey, null);
    return null;
  });
}

export async function shopPoint() {
  const location = getSetting("shop_location") || getSetting("company_address");
  if (!location.trim()) {
    return { location: SHOP_FALLBACK.label, latitude: SHOP_FALLBACK.latitude, longitude: SHOP_FALLBACK.longitude, label: SHOP_FALLBACK.label };
  }
  const lat = parsedCoord(getSetting("shop_latitude"));
  const lng = parsedCoord(getSetting("shop_longitude"));
  if (lat != null && lng != null && getSetting("shop_geocoded_for") === location) {
    const point = { latitude: lat, longitude: lng, label: location, state: namedState(location) };
    if (isPlausiblePoint(location, point)) {
      return { location, latitude: lat, longitude: lng, label: location };
    }
  }
  const point = await geocodeLocation(location);
  if (!point) return { location, latitude: SHOP_FALLBACK.latitude, longitude: SHOP_FALLBACK.longitude, label: location };
  setSetting("shop_latitude", String(point.latitude));
  setSetting("shop_longitude", String(point.longitude));
  setSetting("shop_geocoded_for", location);
  return { location, latitude: point.latitude, longitude: point.longitude, label: point.label };
}

export function appleMapsUrl(destination: string, origin?: string) {
  const params = new URLSearchParams({ daddr: destination, dirflg: "d" });
  if (origin) params.set("saddr", origin);
  return `https://maps.apple.com/?${params.toString()}`;
}

export function googleMapsUrl(destination: string, origin?: string) {
  const params = new URLSearchParams({ api: "1", destination, travelmode: "driving" });
  if (origin) params.set("origin", origin);
  return `https://www.google.com/maps/dir/?${params.toString()}`;
}

export function resetGeocodeCacheIfNeeded() {
  const db = getDb();
  const current = getSetting("geocode_cache_version");
  if (current === GEOCODE_VERSION) return false;
  db.exec(`DELETE FROM geocode_cache`);
  db.exec(`UPDATE work_orders SET latitude = NULL, longitude = NULL`);
  setSetting("shop_latitude", "");
  setSetting("shop_longitude", "");
  setSetting("shop_geocoded_for", "");
  setSetting("geocode_cache_version", GEOCODE_VERSION);
  return true;
}

export function clearImplausibleCoordinates() {
  const db = getDb();
  const rows = db
    .prepare(`SELECT id, location, latitude, longitude FROM work_orders WHERE latitude IS NOT NULL AND longitude IS NOT NULL`)
    .all() as Array<{ id: number; location: string | null; latitude: number; longitude: number }>;
  const clear = db.prepare(`UPDATE work_orders SET latitude = NULL, longitude = NULL WHERE id = ?`);
  for (const row of rows) {
    const location = row.location || "";
    if (!isPlausiblePoint(location, { latitude: row.latitude, longitude: row.longitude, state: namedState(location) })) {
      clear.run(row.id);
    }
  }
}

let healStarted = false;

export function scheduleGeoHeal() {
  if (healStarted) return;
  healStarted = true;
  resetGeocodeCacheIfNeeded();
  clearImplausibleCoordinates();
  void healMissingCoordinates();
}

async function waitForGeocoderCooldown() {
  const wait = geocoderUnavailableUntil - Date.now();
  if (wait > 0) await new Promise((resolve) => setTimeout(resolve, wait + 50));
}

export async function healMissingCoordinates() {
  const { listJobsNeedingGeocode, saveWorkOrderPlace, getYard } = await import("./queries");
  let resumedAfterCooldown = false;
  for (const job of listJobsNeedingGeocode()) {
    if (isGeocoderCoolingDown()) {
      if (resumedAfterCooldown) break;
      await waitForGeocoderCooldown();
      resumedAfterCooldown = true;
    }
    const yard = job.yard_id ? getYard(job.yard_id) : null;
    const location = (job.location || yard?.address || "").trim();
    if (!location && !yard?.address) continue;
    const point = await geocodeLocation(location || yard?.address || "", yard?.address);
    if (!point) continue;
    saveWorkOrderPlace(job.id, {
      location: job.location || location,
      latitude: point.latitude,
      longitude: point.longitude,
      fillLocation: !(job.location || "").trim(),
    });
  }
  return { incomplete: isGeocoderCoolingDown() };
}
