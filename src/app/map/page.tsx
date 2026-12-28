"use client";

import dynamic from "next/dynamic";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useState } from "react";
import { api } from "@/lib/client";

const JobMap = dynamic(() => import("@/components/JobMap").then((mod) => mod.JobMap), { ssr: false });

type MapJob = {
  id: number;
  wo_number: string;
  title: string;
  customer_name: string;
  boat_name: string | null;
  status_name: string;
  status_color: string;
  scheduled_date: string | null;
  location: string;
  mapped_label: string | null;
  latitude: number | null;
  longitude: number | null;
  miles: number | null;
  area: "local" | "travel" | "unmapped" | "unknown";
  apple_maps_url: string | null;
  google_maps_url: string | null;
};

type MapPayload = {
  shop: { location: string; latitude: number | null; longitude: number | null; label: string } | null;
  radius_miles: number;
  jobs: MapJob[];
};

const FILTERS = [
  ["open", "Open jobs"],
  ["local", "Nearby yards"],
  ["travel", "Longer travel"],
  ["unmapped", "Needs a place"],
] as const;

export default function MapPage() {
  const router = useRouter();
  const [data, setData] = useState<MapPayload | null>(null);
  const [filter, setFilter] = useState<(typeof FILTERS)[number][0]>("open");
  const [showClosed, setShowClosed] = useState(false);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);

  async function load(all = showClosed) {
    setLoading(true);
    setError("");
    try {
      setData(await api<MapPayload>(`/api/map${all ? "?all=1" : ""}`));
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not load the job map");
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    load(showClosed).catch((err) => setError(err.message));
    // Reload when the completed-jobs toggle changes.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [showClosed]);

  const jobs = useMemo(() => {
    const rows = data?.jobs || [];
    if (filter === "local") return rows.filter((job) => job.area === "local");
    if (filter === "travel") return rows.filter((job) => job.area === "travel");
    if (filter === "unmapped") return rows.filter((job) => job.area === "unmapped" || !job.location);
    return rows;
  }, [data, filter]);

  const pins = jobs
    .filter((job) => job.latitude != null && job.longitude != null)
    .map((job) => ({
      id: job.id,
      wo_number: job.wo_number,
      title: job.title,
      customer_name: job.customer_name,
      location: job.location,
      latitude: job.latitude as number,
      longitude: job.longitude as number,
      area: job.area,
    }));

  const shop =
    data?.shop?.latitude != null && data.shop.longitude != null
      ? { latitude: data.shop.latitude, longitude: data.shop.longitude, location: data.shop.location }
      : null;

  return (
    <>
      <div className="topbar">
        <div>
          <h2>Job map</h2>
          <p className="muted">See which yards are close together, and which jobs are a longer drive. Directions open in Apple Maps, with Google Maps as a second choice.</p>
        </div>
        <Link className="btn ghost" href="/settings" style={{ whiteSpace: "nowrap" }}>Shop location</Link>
      </div>
      {error ? <p style={{ color: "var(--danger)" }}>{error}</p> : null}
      {!data?.shop?.location ? (
        <p className="card">Set the shop location in Settings so nearby yards and longer travel can be sorted by distance.</p>
      ) : data.shop.latitude == null ? (
        <p className="card">The shop location “{data.shop.location}” could not be placed on the map. Try a harbor, town, or street address.</p>
      ) : (
        <p className="muted">Nearby means within {data.radius_miles} miles of {data.shop.location}.</p>
      )}
      <div className="row" style={{ marginBottom: 12 }}>
        {FILTERS.map(([id, label]) => (
          <button key={id} className={`btn ${filter === id ? "gold" : "ghost"}`} type="button" onClick={() => setFilter(id)}>
            {label}
          </button>
        ))}
        <label className="row" style={{ gap: 8 }}>
          <input type="checkbox" checked={showClosed} onChange={(e) => setShowClosed(e.target.checked)} />
          Include completed and invoiced
        </label>
      </div>
      <div className="card" style={{ padding: 0, overflow: "hidden" }}>
        {loading ? <p style={{ padding: 16 }}>Placing jobs on the map…</p> : <JobMap pins={pins} shop={shop} />}
      </div>
      <div className="card" style={{ marginTop: 14 }}>
        <h3>{jobs.length} job{jobs.length === 1 ? "" : "s"}</h3>
        {jobs.length === 0 ? <p className="muted">No jobs in this view.</p> : null}
        {jobs.map((job) => (
          <div
            key={job.id}
            className="job-card click-card"
            role="link"
            tabIndex={0}
            onClick={(event) => {
              if ((event.target as HTMLElement).closest("a, button")) return;
              router.push(`/work-orders/${job.id}`);
            }}
            onKeyDown={(event) => {
              if (event.key !== "Enter" && event.key !== " ") return;
              if ((event.target as HTMLElement).closest("a, button")) return;
              event.preventDefault();
              router.push(`/work-orders/${job.id}`);
            }}
          >
            <div className="row" style={{ justifyContent: "space-between" }}>
              <Link href={`/work-orders/${job.id}`}><strong>{job.wo_number}</strong> · {job.title}</Link>
              <span className="badge" style={{ background: job.status_color }}>{job.status_name}</span>
            </div>
            <div className="muted">
              {job.customer_name}
              {job.boat_name ? ` · ${job.boat_name}` : ""}
              {job.scheduled_date ? ` · ${job.scheduled_date}` : ""}
            </div>
            <div>{job.location || "No location yet"}</div>
            {job.mapped_label && job.mapped_label !== job.location ? <div className="muted">Mapped to {job.mapped_label}</div> : null}
            <div className="muted">
              {job.area === "local" ? `Nearby · ${job.miles} miles` : null}
              {job.area === "travel" ? `Longer travel · ${job.miles} miles` : null}
              {job.area === "unknown" && job.latitude != null ? "On the map. Set the shop location to measure the drive." : null}
              {job.area === "unmapped" && job.location ? "Could not place this name. Add the town or harbor, then save the work order." : null}
            </div>
            <div className="row" style={{ marginTop: 8 }}>
              {job.apple_maps_url ? <a className="btn gold small" href={job.apple_maps_url} target="_blank" rel="noreferrer">Apple Maps</a> : null}
              {job.google_maps_url ? <a className="btn ghost small" href={job.google_maps_url} target="_blank" rel="noreferrer">Google Maps</a> : null}
              <Link className="btn ghost small" href={`/work-orders/${job.id}`}>Open job</Link>
            </div>
          </div>
        ))}
      </div>
    </>
  );
}
