import { json } from "@/lib/api";
import { getSetting } from "@/lib/db";
import { appleMapsUrl, geocodeLocation, googleMapsUrl, isGeocoderCoolingDown, milesBetween, shopPoint } from "@/lib/geo";
import { customerBoatLocations, listMapJobs, saveWorkOrderPlace } from "@/lib/queries";

export const runtime = "nodejs";

const CLOSED = new Set(["completed", "invoiced"]);

function jobLocation(job: {
  location: string | null;
  boat_location: string | null;
  customer_id: number;
  yard_address?: string | null;
}) {
  const own = job.location?.trim();
  if (own) return { location: own, source: "job" as const };
  const yard = job.yard_address?.trim();
  if (yard) return { location: yard, source: "job" as const };
  const boat = job.boat_location?.trim();
  if (boat) return { location: boat, source: "boat" as const };
  const boats = customerBoatLocations(job.customer_id);
  const unique = [...new Set(boats.map((item) => item.location.trim()).filter(Boolean))];
  if (unique.length === 1) return { location: unique[0], source: "customer-boat" as const };
  return { location: "", source: "none" as const };
}

export async function GET(request: Request) {
  const includeClosed = new URL(request.url).searchParams.get("all") === "1";
  const shop = await shopPoint();
  const radius = Number(getSetting("local_radius_miles", "45")) || 45;
  const origin = shop?.location || "";
  const jobs = [];

  for (const row of listMapJobs()) {
    if (!includeClosed && CLOSED.has(row.status_slug)) continue;
    const place = jobLocation(row);
    let latitude = row.latitude;
    let longitude = row.longitude;
    let mappedLabel = place.location;

    if (place.location && (latitude == null || longitude == null) && !isGeocoderCoolingDown()) {
      const point = await geocodeLocation(place.location, row.yard_address);
      if (point) {
        latitude = point.latitude;
        longitude = point.longitude;
        mappedLabel = point.label;
        saveWorkOrderPlace(row.id, {
          location: place.location,
          latitude,
          longitude,
          fillLocation: true,
        });
      } else if (!(row.location || "").trim()) {
        saveWorkOrderPlace(row.id, {
          location: place.location,
          latitude: null,
          longitude: null,
          fillLocation: true,
        });
      }
    }

    const mapped = latitude != null && longitude != null;
    const miles =
      latitude != null && longitude != null && shop?.latitude != null && shop.longitude != null
        ? milesBetween(
            { latitude: shop.latitude, longitude: shop.longitude },
            { latitude, longitude }
          )
        : null;
    const area = !mapped ? "unmapped" : miles == null ? "unknown" : miles <= radius ? "local" : "travel";

    jobs.push({
      id: row.id,
      wo_number: row.wo_number,
      title: row.title,
      customer_name: row.customer_name,
      boat_name: row.boat_name,
      status_name: row.status_name,
      status_color: row.status_color,
      scheduled_date: row.scheduled_date,
      location: place.location,
      location_source: place.source,
      mapped_label: mapped ? mappedLabel : null,
      latitude,
      longitude,
      miles: miles == null ? null : Math.round(miles * 10) / 10,
      area,
      apple_maps_url: place.location ? appleMapsUrl(place.location, origin || undefined) : null,
      google_maps_url: place.location ? googleMapsUrl(place.location, origin || undefined) : null,
    });
  }

  return json({
    shop: shop
      ? {
          location: shop.location,
          latitude: shop.latitude,
          longitude: shop.longitude,
          label: shop.label,
        }
      : null,
    radius_miles: radius,
    jobs,
  });
}
