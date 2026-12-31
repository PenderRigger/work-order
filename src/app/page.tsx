"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { ClickableTableRow } from "@/components/ClickableTableRow";
import { StatusBadge } from "@/components/StatusBadge";
import { api } from "@/lib/client";
import { jobHref } from "@/lib/job-kind";

type Job = {
  id: number;
  wo_number: string;
  title: string;
  customer_name: string;
  boat_name: string | null;
  scheduled_date: string | null;
  status_id: number;
  status_name: string;
  status_color: string;
  status_slug: string;
  kind?: string;
  converted_work_order_id?: number | null;
};

type Dashboard = {
  statuses: { id: number; name: string; slug: string; color: string; count: number }[];
  jobs: Job[];
  upcoming: Job[];
  totals: { customers: number; boats: number; workOrders: number; openJobs: number; catalogItems: number };
};

export default function DashboardPage() {
  const router = useRouter();
  const [data, setData] = useState<Dashboard | null>(null);
  const [view, setView] = useState<"pipeline" | "list">("pipeline");
  const [error, setError] = useState("");
  const [dragOver, setDragOver] = useState<number | null>(null);
  const [dragged, setDragged] = useState(false);

  async function load() {
    setData(await api<Dashboard>("/api/dashboard"));
  }

  useEffect(() => {
    load().catch((err) => setError(err.message));
  }, []);

  async function moveJob(jobId: number, statusId: number) {
    if (!data) return;
    const status = data.statuses.find((item) => item.id === statusId);
    if (!status) return;
    setData({
      ...data,
      jobs: data.jobs.map((job) =>
        job.id === jobId
          ? { ...job, status_id: status.id, status_name: status.name, status_color: status.color }
          : job
      ),
      statuses: data.statuses.map((item) => ({
        ...item,
        count: data.jobs.filter((job) => (job.id === jobId ? statusId : job.status_id) === item.id).length,
      })),
    });
    try {
      const job = data.jobs.find((item) => item.id === jobId);
      if (job?.kind === "estimate") {
        if (status.slug === "open" || status.name === "Open") {
          const workOrder = await api<{ id: number }>(`/api/estimates/${jobId}/approve`, { method: "POST" });
          router.push(`/work-orders/${workOrder.id}`);
          return;
        }
        throw new Error("Estimates stay in Estimate Sent until they are approved");
      }
      await api(`/api/work-orders/${jobId}`, { method: "PATCH", body: JSON.stringify({ status_id: statusId }) });
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not update status");
      await load();
    }
  }

  if (error) return <p>{error}</p>;
  if (!data) return <p>Loading dashboard…</p>;

  return (
    <>
      <div className="topbar">
        <div>
          <h2>Dashboard</h2>
          <p className="muted">Drag a job onto another pipeline column to change its status. Approving an estimate, or moving it to Open, creates the work order.</p>
        </div>
        <div className="row">
          <Link className="btn gold" href="/leads">
            New Lead
          </Link>
          <Link className="btn" href="/estimates/new">
            New Estimate
          </Link>
          <Link className="btn" href="/work-orders/new">
            New Work Order
          </Link>
          <a className="btn ghost" href="/api/export/xlsx">
            Export Excel
          </a>
        </div>
      </div>

      <div className="grid-stats">
        <div className="card stat"><span className="muted">Customers</span><strong>{data.totals.customers}</strong></div>
        <div className="card stat"><span className="muted">Boats</span><strong>{data.totals.boats}</strong></div>
        <div className="card stat"><span className="muted">Open jobs</span><strong>{data.totals.openJobs}</strong></div>
        <div className="card stat"><span className="muted">Catalog parts</span><strong>{data.totals.catalogItems}</strong></div>
      </div>

      <div className="row" style={{ marginBottom: 12 }}>
        <button className={`btn small ${view === "pipeline" ? "" : "ghost"}`} onClick={() => setView("pipeline")}>Pipeline</button>
        <button className={`btn small ${view === "list" ? "" : "ghost"}`} onClick={() => setView("list")}>List</button>
      </div>

      {view === "pipeline" ? (
        <div className="pipeline">
          {data.statuses.map((status) => (
            <div
              className={`pipeline-col ${dragOver === status.id ? "drag-over" : ""}`}
              key={status.id}
              onDragOver={(e) => {
                e.preventDefault();
                setDragOver(status.id);
              }}
              onDragLeave={() => setDragOver((current) => (current === status.id ? null : current))}
              onDrop={(e) => {
                e.preventDefault();
                const jobId = Number(e.dataTransfer.getData("text/plain"));
                setDragOver(null);
                if (jobId) moveJob(jobId, status.id);
              }}
            >
              <h3>
                <StatusBadge name={`${status.name} (${data.jobs.filter((job) => job.status_id === status.id).length})`} color={status.color} />
              </h3>
              {data.jobs
                .filter((job) => job.status_id === status.id)
                .map((job) => (
                  <div
                    className="job-card"
                    key={job.id}
                    draggable
                    onDragStart={(e) => {
                      setDragged(true);
                      e.dataTransfer.setData("text/plain", String(job.id));
                      e.dataTransfer.effectAllowed = "move";
                    }}
                    onDragEnd={() => {
                      window.setTimeout(() => setDragged(false), 50);
                      setDragOver(null);
                    }}
                    onClick={() => {
                      if (!dragged) router.push(jobHref(job));
                    }}
                  >
                    <strong>{job.wo_number}</strong>
                    <div>{job.title}</div>
                    <div className="muted">{job.customer_name}{job.boat_name ? ` · ${job.boat_name}` : ""}</div>
                    <select
                      aria-label={`Status for ${job.wo_number}`}
                      value={job.status_id}
                      onClick={(e) => e.stopPropagation()}
                      onChange={(e) => moveJob(job.id, Number(e.target.value))}
                      style={{ marginTop: 8, width: "100%", minHeight: 40, borderRadius: 10 }}
                    >
                      {data.statuses.map((item) => (
                        <option key={item.id} value={item.id}>{item.name}</option>
                      ))}
                    </select>
                  </div>
                ))}
            </div>
          ))}
        </div>
      ) : (
        <div className="card table-wrap">
          <table className="data">
            <thead>
              <tr>
                <th>WO #</th>
                <th>Job</th>
                <th>Customer</th>
                <th>Scheduled</th>
                <th>Status</th>
              </tr>
            </thead>
            <tbody>
              {data.jobs.map((job) => (
                <ClickableTableRow key={job.id} href={jobHref(job)}>
                  <td><Link href={jobHref(job)}>{job.wo_number}</Link></td>
                  <td>{job.title}</td>
                  <td>{job.customer_name}</td>
                  <td>{job.scheduled_date || "—"}</td>
                  <td><StatusBadge name={job.status_name} color={job.status_color} /></td>
                </ClickableTableRow>
              ))}
            </tbody>
          </table>
        </div>
      )}

      <div className="card" style={{ marginTop: 16 }}>
        <h3>Upcoming scheduled jobs</h3>
        {data.upcoming.length === 0 ? <p className="muted">No upcoming dates yet.</p> : null}
        {data.upcoming.map((job) => (
          <Link key={job.id} href={jobHref(job)} className="list-hit">
            <span>
              <strong>{job.scheduled_date}</strong> · {job.wo_number} {job.title}
            </span>
            <StatusBadge name={job.status_name} color={job.status_color} />
          </Link>
        ))}
        <p className="muted" style={{ marginBottom: 0 }}>Drag a job to another column, or use the status menu on the card. Sample jobs can be cleared from Settings.</p>
      </div>
    </>
  );
}
