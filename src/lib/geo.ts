import { getDb, getSetting, setSetting } from "./db";
import { nowISO } from "./format";

const USER_AGENT = "PendersSailingSolutions/1.0 (job map for a marine service shop)";

export type GeoPoint = { latitude: number; longitude: number; label: string };

function cacheGet(query: string) {
  return getDb()
    .prepare(`SELECT latitude, longitude, label FROM geocode_cache WHERE query = ?`)
    .get(query) as { latitude: number | null; longitude: number | null; label: string | null } | undefined;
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

function simplifyLocation(query: string) {
  const withoutSlip = query
    .replace(/,?\s*(slip|dock|berth|mooring|pier)\s*[A-Z0-9-]+/gi, "")
    .replace(/\s+/g, " ")
    .replace(/[,\s]+$/g, "")
    .trim();
  const beforeComma = query.split(",")[0]?.trim() || "";
  return [...new Set([query.trim(), withoutSlip, beforeComma].filter((item) => item.length >= 3))];
}

async function nominatim(query: string): Promise<GeoPoint | null> {
  const url = new URL("https://nominatim.openstreetmap.org/search");
  url.searchParams.set("q", query);
  url.searchParams.set("format", "json");
  url.searchParams.set("limit", "1");
  const response = await fetch(url, {
    headers: { "User-Agent": USER_AGENT, Accept: "application/json" },
    cache: "no-store",
  });
  if (!response.ok) return null;
  const rows = (await response.json()) as Array<{ lat: string; lon: string; display_name: string }>;
  const hit = rows[0];
  if (!hit) return null;
  return { latitude: Number(hit.lat), longitude: Number(hit.lon), label: hit.display_name };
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

export async function geocodeLocation(raw: string): Promise<GeoPoint | null> {
  const query = raw.trim();
  if (!query) return null;
  const cached = cacheGet(query.toLowerCase());
  if (cached) {
    if (cached.latitude == null || cached.longitude == null) return null;
    return { latitude: cached.latitude, longitude: cached.longitude, label: cached.label || query };
  }

  return enqueue(async () => {
    const again = cacheGet(query.toLowerCase());
    if (again) {
      if (again.latitude == null || again.longitude == null) return null;
      return { latitude: again.latitude, longitude: again.longitude, label: again.label || query };
    }
    for (const candidate of simplifyLocation(query)) {
      const point = await nominatim(candidate);
      await new Promise((resolve) => setTimeout(resolve, 1100));
      if (point) {
        cacheSet(query.toLowerCase(), point);
        return point;
      }
    }
    cacheSet(query.toLowerCase(), null);
    return null;
  });
}

export function milesBetween(a: GeoPoint, b: { latitude: number; longitude: number }) {
  const toRad = (value: number) => (value * Math.PI) / 180;
  const dLat = toRad(b.latitude - a.latitude);
  const dLon = toRad(b.longitude - a.longitude);
  const lat1 = toRad(a.latitude);
  const lat2 = toRad(b.latitude);
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(lat1) * Math.cos(lat2) * Math.sin(dLon / 2) ** 2;
  return 3958.8 * 2 * Math.atan2(Math.sqrt(h), Math.sqrt(1 - h));
}

export async function shopPoint() {
  const location = getSetting("shop_location") || getSetting("company_address");
  if (!location.trim()) return null;
  const lat = Number(getSetting("shop_latitude"));
  const lng = Number(getSetting("shop_longitude"));
  if (Number.isFinite(lat) && Number.isFinite(lng) && getSetting("shop_geocoded_for") === location) {
    return { location, latitude: lat, longitude: lng, label: location };
  }
  const point = await geocodeLocation(location);
  if (!point) return { location, latitude: null, longitude: null, label: location };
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
