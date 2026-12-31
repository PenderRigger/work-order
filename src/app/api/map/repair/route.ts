import { json } from "@/lib/api";
import { clearImplausibleCoordinates, healMissingCoordinates, resetGeocodeCacheIfNeeded } from "@/lib/geo";
import { setSetting } from "@/lib/db";

export const runtime = "nodejs";

export async function POST() {
  setSetting("geocode_cache_version", "");
  resetGeocodeCacheIfNeeded();
  clearImplausibleCoordinates();
  await healMissingCoordinates();
  return json({ ok: true });
}
