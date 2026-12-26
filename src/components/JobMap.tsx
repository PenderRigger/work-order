"use client";

import { useEffect, useRef, useState } from "react";
import type { Map as LeafletMap } from "leaflet";
import "leaflet/dist/leaflet.css";

export type MapPin = {
  id: number;
  wo_number: string;
  title: string;
  customer_name: string;
  location: string;
  latitude: number;
  longitude: number;
  area: string;
};

export function JobMap({
  pins,
  shop,
}: {
  pins: MapPin[];
  shop: { latitude: number; longitude: number; location: string } | null;
}) {
  const host = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<LeafletMap | null>(null);
  const [mapError, setMapError] = useState("");
  const pinKey = pins.map((pin) => `${pin.id}:${pin.latitude}:${pin.longitude}:${pin.area}`).join("|");
  const shopKey = shop ? `${shop.latitude}:${shop.longitude}:${shop.location}` : "";

  useEffect(() => {
    let cancelled = false;
    async function draw() {
      const leaflet = await import("leaflet");
      const L = leaflet.default ?? leaflet;
      if (cancelled || !host.current) return;
      if (mapRef.current) {
        mapRef.current.remove();
        mapRef.current = null;
      }
      const map = L.map(host.current, { scrollWheelZoom: true });
      mapRef.current = map;
      L.tileLayer("https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png", {
        attribution: "&copy; OpenStreetMap",
        maxZoom: 18,
      }).addTo(map);

      const bounds: [number, number][] = [];
      for (const pin of pins) {
        const color = pin.area === "travel" ? "#C9A227" : "#0A1B2E";
        L.circleMarker([pin.latitude, pin.longitude], {
          radius: 9,
          color: "#ffffff",
          weight: 2,
          fillColor: color,
          fillOpacity: 1,
        })
          .addTo(map)
          .bindPopup(`<strong>${pin.wo_number}</strong><br>${pin.customer_name}<br>${pin.title}<br>${pin.location}`);
        bounds.push([pin.latitude, pin.longitude]);
      }
      if (shop) {
        L.circleMarker([shop.latitude, shop.longitude], {
          radius: 8,
          color: "#C9A227",
          weight: 3,
          fillColor: "#ffffff",
          fillOpacity: 1,
        })
          .addTo(map)
          .bindPopup(`Shop<br>${shop.location}`);
        bounds.push([shop.latitude, shop.longitude]);
      }
      if (bounds.length === 1) map.setView(bounds[0], 11);
      else if (bounds.length > 1) map.fitBounds(bounds, { padding: [28, 28] });
      else map.setView([39.5, -76.5], 6);

      if (pins.length) {
        try {
          const heat = await import("leaflet.heat");
          const HeatLayer = heat.HeatLayer;
          map.addLayer(
            new HeatLayer(
              pins.map((pin) => [pin.latitude, pin.longitude]),
              { radius: 32, blur: 24, maxZoom: 12 }
            ) as unknown as L.Layer
          );
        } catch {
          // Markers and tiles still show if the heat layer cannot load.
        }
      }

      window.setTimeout(() => map.invalidateSize(), 80);
      if (!cancelled) setMapError("");
    }
    draw().catch((err) => {
      if (!cancelled) setMapError(err instanceof Error ? err.message : "The map could not be drawn.");
    });
    return () => {
      cancelled = true;
      mapRef.current?.remove();
      mapRef.current = null;
    };
    // pinKey and shopKey change when the plotted jobs change.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pinKey, shopKey]);

  return (
    <>
      {mapError ? <p style={{ padding: 16, color: "var(--danger)" }}>{mapError}</p> : null}
      <div ref={host} className="job-map" />
    </>
  );
}
