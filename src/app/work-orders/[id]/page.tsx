"use client";

import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { useEffect, useMemo, useState } from "react";
import { FilePanel } from "@/components/FilePanel";
import { PartSearch } from "@/components/PartSearch";
import { RecordingsPanel } from "@/components/RecordingsPanel";
import { api, gmailCompose, mailtoEstimate } from "@/lib/client";
import { digitsOnly, LINE_ITEM_STATES, money, todayISO } from "@/lib/format";
import type { Boat, CatalogItem, Status, WorkOrderDetail } from "@/lib/types";

export default function WorkOrderDetailPage() {
  const params = useParams<{ id: string }>();
  const router = useRouter();
  const [job, setJob] = useState<WorkOrderDetail | null>(null);
  const [statuses, setStatuses] = useState<Status[]>([]);
  const [boats, setBoats] = useState<Boat[]>([]);
  const [error, setError] = useState("");
  const [saved, setSaved] = useState("");
  const [editingParty, setEditingParty] = useState(false);
  const [party, setParty] = useState({
    name: "",
    email: "",
    phone: "",
    notes: "",
    boat_id: "",
    boat_name: "",
    boat_type: "",
    boat_location: "",
    boat_notes: "",
  });
  const [catalogQuery, setCatalogQuery] = useState("");
  const [catalogHits, setCatalogHits] = useState<CatalogItem[]>([]);
  const [customItem, setCustomItem] = useState({ part_number: "", description: "", quantity: "1", unit_price: "0" });
  const [labor, setLabor] = useState({ date: todayISO(), hours: "1.5", hourly_rate: "", notes: "" });
  const [timerStart, setTimerStart] = useState<number | null>(null);
  const [now, setNow] = useState(Date.now());
  const [defaultRate, setDefaultRate] = useState("95");

  async function load() {
    const detail = await api<WorkOrderDetail>(`/api/work-orders/${params.id}`);
    setJob(detail);
    setLabor((current) => ({ ...current, hourly_rate: current.hourly_rate || String(detail.labor_entries[0]?.hourly_rate || defaultRate) }));
    const customer = await api<{ boats: Boat[] }>(`/api/customers/${detail.customer.id}`);
    setBoats(customer.boats);
    setParty({
      name: detail.customer.name,
      email: detail.customer.email || "",
      phone: detail.customer.phone || "",
      notes: detail.customer.notes || "",
      boat_id: detail.boat ? String(detail.boat.id) : "",
      boat_name: detail.boat?.name || "",
      boat_type: detail.boat?.type || "",
      boat_location: detail.boat?.location || "",
      boat_notes: detail.boat?.notes || "",
    });
  }

  useEffect(() => {
    api<Status[]>("/api/statuses").then(setStatuses);
    api<Record<string, string>>("/api/settings").then((settings) => {
      setDefaultRate(settings.default_hourly_rate || "95");
      setLabor((current) => ({ ...current, hourly_rate: current.hourly_rate || settings.default_hourly_rate || "95" }));
    });
    load().catch((err) => setError(err.message));
    const stored = localStorage.getItem(`timer-${params.id}`);
    if (stored) setTimerStart(Number(stored));
  }, [params.id]);

  useEffect(() => {
    if (!timerStart) return;
    const id = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(id);
  }, [timerStart]);

  useEffect(() => {
    if (!catalogQuery.trim()) {
      setCatalogHits([]);
      return;
    }
    const handle = window.setTimeout(() => {
      api<{ items: CatalogItem[] }>(`/api/catalog/items?q=${encodeURIComponent(catalogQuery)}`)
        .then((data) => setCatalogHits(data.items.slice(0, 8)))
        .catch(() => setCatalogHits([]));
    }, 200);
    return () => window.clearTimeout(handle);
  }, [catalogQuery]);

  const elapsed = useMemo(() => {
    if (!timerStart) return "00:00:00";
    const seconds = Math.max(0, Math.floor((now - timerStart) / 1000));
    const h = String(Math.floor(seconds / 3600)).padStart(2, "0");
    const m = String(Math.floor((seconds % 3600) / 60)).padStart(2, "0");
    const s = String(seconds % 60).padStart(2, "0");
    return `${h}:${m}:${s}`;
  }, [now, timerStart]);

  async function saveWorkOrder() {
    if (!job) return;
    setJob(await api<WorkOrderDetail>(`/api/work-orders/${job.id}`, {
      method: "PATCH",
      body: JSON.stringify({
        title: job.title,
        scope: job.scope,
        status_id: job.status_id,
        scheduled_date: job.scheduled_date,
        due_date: job.due_date,
        tax_rate: job.tax_rate,
        notes: job.notes,
        boat_id: job.boat_id,
        location: job.location,
      }),
    }));
    setSaved("Saved");
    window.setTimeout(() => setSaved(""), 1600);
  }

  async function applyCatalogToLine(itemId: number, catalog: CatalogItem) {
    setJob(await api<WorkOrderDetail>(`/api/line-items/${itemId}`, {
      method: "PATCH",
      body: JSON.stringify({
        catalog_item_id: catalog.id,
        part_number: catalog.part_number,
        description: catalog.description || catalog.part_number || "Catalog part",
        unit_price: catalog.sell_price ?? catalog.list_price ?? catalog.cost ?? 0,
      }),
    }));
  }

  if (error) return <p>{error}</p>;
  if (!job) return <p>Loading work order…</p>;

  const googleStart = (job.scheduled_date || job.due_date || job.date_created).slice(0, 10);
  const googleEndDate = new Date(`${googleStart}T00:00:00Z`);
  googleEndDate.setUTCDate(googleEndDate.getUTCDate() + 1);
  const googleEnd = googleEndDate.toISOString().slice(0, 10).replace(/-/g, "");
  const jobLocation = job.location || job.boat?.location || "";
  const googleUrl = `https://calendar.google.com/calendar/render?action=TEMPLATE&text=${encodeURIComponent(`${job.wo_number} ${job.title}`)}&dates=${googleStart.replace(/-/g, "")}/${googleEnd}&details=${encodeURIComponent(job.scope || "")}&location=${encodeURIComponent(jobLocation)}`;
  const appleMapsUrl = jobLocation ? `https://maps.apple.com/?${new URLSearchParams({ daddr: jobLocation, dirflg: "d" }).toString()}` : "";
  const googleMapsUrl = jobLocation ? `https://www.google.com/maps/dir/?${new URLSearchParams({ api: "1", destination: jobLocation, travelmode: "driving" }).toString()}` : "";

  return (
    <>
      <div className="topbar">
        <div>
          <h2>{job.wo_number}</h2>
          <p className="muted">{job.customer.name}{job.boat ? ` · ${job.boat.name}` : ""} · Created {job.date_created}</p>
        </div>
        <div className="row">
          <select
            className="status-live"
            aria-label="Job status"
            style={{ background: job.status.color }}
            value={job.status_id}
            onChange={async (e) => {
              const status_id = Number(e.target.value);
              setJob(await api<WorkOrderDetail>(`/api/work-orders/${job.id}`, { method: "PATCH", body: JSON.stringify({ status_id }) }));
            }}
          >
            {statuses.map((status) => (
              <option key={status.id} value={status.id}>{status.name}</option>
            ))}
          </select>
          <Link className="btn ghost" href={`/work-orders/${job.id}/print`}>Print / PDF</Link>
          <a className="btn ghost" href={`/api/work-orders/${job.id}/xlsx`}>Export .xlsx</a>
        </div>
      </div>

      <div className="row" style={{ marginBottom: 14 }}>
        {job.customer.phone ? <a className="btn" href={`tel:${digitsOnly(job.customer.phone)}`}>Call</a> : null}
        {job.customer.phone ? <a className="btn ghost" href={`sms:${digitsOnly(job.customer.phone)}`}>Text</a> : null}
        <a className="btn ghost" href={mailtoEstimate({ email: job.customer.email, woNumber: job.wo_number, title: job.title, customer: job.customer.name, boat: job.boat?.name, scope: job.scope, total: money(job.totals.grandTotal) })}>Email</a>
        <a className="btn ghost" href={gmailCompose({ email: job.customer.email, woNumber: job.wo_number, title: job.title, customer: job.customer.name, boat: job.boat?.name, scope: job.scope, total: money(job.totals.grandTotal) })} target="_blank">Gmail</a>
        <a className="btn gold" href={googleUrl} target="_blank">Add to Google Calendar</a>
        <a className="btn ghost" href={`/api/work-orders/${job.id}/ics`}>Download .ics</a>
        {appleMapsUrl ? <a className="btn gold" href={appleMapsUrl} target="_blank" rel="noreferrer">Apple Maps</a> : null}
        {googleMapsUrl ? <a className="btn ghost" href={googleMapsUrl} target="_blank" rel="noreferrer">Google Maps</a> : null}
      </div>

      <div className="split">
        <div>
          <form
            id="wo-form"
            className="card"
            onSubmit={async (e) => {
              e.preventDefault();
              await saveWorkOrder();
            }}
          >
            <h3>Job details</h3>
            <div className="field"><label>Title</label><input value={job.title} onChange={(e) => setJob({ ...job, title: e.target.value })} /></div>
            <div className="field">
              <label>Status</label>
              <select
                value={job.status_id}
                onChange={async (e) => {
                  const status_id = Number(e.target.value);
                  setJob(await api<WorkOrderDetail>(`/api/work-orders/${job.id}`, { method: "PATCH", body: JSON.stringify({ status_id }) }));
                }}
              >
                {statuses.map((status) => <option key={status.id} value={status.id}>{status.name}</option>)}
              </select>
            </div>
            <div className="field"><label>Scheduled date</label><input type="date" value={job.scheduled_date || ""} onChange={(e) => setJob({ ...job, scheduled_date: e.target.value })} /></div>
            <div className="field"><label>Due date</label><input type="date" value={job.due_date || ""} onChange={(e) => setJob({ ...job, due_date: e.target.value })} /></div>
            <div className="field">
              <label>Job location</label>
              <input
                value={job.location || ""}
                placeholder={job.boat?.location || "Harbor, yard, or town"}
                onChange={(e) => setJob({ ...job, location: e.target.value })}
              />
            </div>
            <div className="field"><label>Scope of work</label><textarea value={job.scope || ""} onChange={(e) => setJob({ ...job, scope: e.target.value })} /></div>
            <div className="field"><label>Internal notes</label><textarea value={job.notes || ""} onChange={(e) => setJob({ ...job, notes: e.target.value })} /></div>
            <div className="field"><label>Tax rate % (materials only, labor is not taxed)</label><input type="number" step="0.01" value={job.tax_rate ?? 0} onChange={(e) => setJob({ ...job, tax_rate: Number(e.target.value) })} /></div>
            <button
              className="btn danger"
              type="button"
              onClick={async () => {
                if (!confirm("Delete this work order?")) return;
                await api(`/api/work-orders/${job.id}`, { method: "DELETE" });
                router.push("/work-orders");
              }}
            >
              Delete
            </button>
          </form>
        </div>

        <div>
          <div className="card totals">
            <h3>Totals</h3>
            <div><span>Materials</span><strong>{money(job.totals.materialsSubtotal)}</strong></div>
            <div><span>Labor hours</span><strong>{job.totals.laborHours.toFixed(2)}</strong></div>
            <div><span>Labor</span><strong>{money(job.totals.laborSubtotal)}</strong></div>
            <div><span>Tax ({job.totals.taxRate}% on materials)</span><strong>{money(job.totals.taxAmount)}</strong></div>
            <div><span>Grand total</span><strong>{money(job.totals.grandTotal)}</strong></div>
          </div>
          <div className="card" style={{ marginTop: 14 }}>
            <div className="row" style={{ justifyContent: "space-between" }}>
              <h3>Customer & boat</h3>
              <button className="btn ghost small" type="button" onClick={() => setEditingParty((value) => !value)}>
                {editingParty ? "Close" : "Edit"}
              </button>
            </div>
            {!editingParty ? (
              <>
                <Link href={`/customers/${job.customer.id}`} className="list-hit stacked">
                  <strong>{job.customer.name}</strong>
                  <span>{job.customer.phone}</span>
                  <span>{job.customer.email}</span>
                </Link>
                {job.boat ? (
                  <>
                    <p><strong>{job.boat.name}</strong>{job.boat.type ? ` · ${job.boat.type}` : ""}</p>
                    {job.boat.location ? <p className="muted">{job.boat.location}</p> : null}
                  </>
                ) : <p className="muted">No boat attached.</p>}
              </>
            ) : (
              <form
                onSubmit={async (e) => {
                  e.preventDefault();
                  await api(`/api/customers/${job.customer.id}`, {
                    method: "PATCH",
                    body: JSON.stringify({
                      name: party.name,
                      email: party.email,
                      phone: party.phone,
                      notes: party.notes,
                    }),
                  });
                  let boatId = party.boat_id ? Number(party.boat_id) : null;
                  if (party.boat_name.trim()) {
                    if (boatId) {
                      await api(`/api/boats/${boatId}`, {
                        method: "PATCH",
                        body: JSON.stringify({
                          name: party.boat_name,
                          type: party.boat_type,
                          location: party.boat_location,
                          notes: party.boat_notes,
                        }),
                      });
                    } else {
                      const created = await api<Boat>(`/api/customers/${job.customer.id}/boats`, {
                        method: "POST",
                        body: JSON.stringify({
                          name: party.boat_name,
                          type: party.boat_type,
                          location: party.boat_location,
                          notes: party.boat_notes,
                        }),
                      });
                      boatId = created.id;
                    }
                  }
                  await api(`/api/work-orders/${job.id}`, {
                    method: "PATCH",
                    body: JSON.stringify({
                      boat_id: boatId,
                      location: job.location || party.boat_location || null,
                    }),
                  });
                  setEditingParty(false);
                  await load();
                }}
              >
                <div className="field"><label>Customer name</label><input value={party.name} onChange={(e) => setParty({ ...party, name: e.target.value })} /></div>
                <div className="field"><label>Email</label><input value={party.email} onChange={(e) => setParty({ ...party, email: e.target.value })} /></div>
                <div className="field"><label>Phone</label><input value={party.phone} onChange={(e) => setParty({ ...party, phone: e.target.value })} /></div>
                <div className="field"><label>Customer notes</label><textarea value={party.notes} onChange={(e) => setParty({ ...party, notes: e.target.value })} /></div>
                <div className="field">
                  <label>Boat on this job</label>
                  <select
                    value={party.boat_id}
                    onChange={(e) => {
                      const selected = boats.find((boat) => String(boat.id) === e.target.value);
                      setParty({
                        ...party,
                        boat_id: e.target.value,
                        boat_name: selected?.name || "",
                        boat_type: selected?.type || "",
                        boat_location: selected?.location || "",
                        boat_notes: selected?.notes || "",
                      });
                    }}
                  >
                    <option value="">No boat / add new</option>
                    {boats.map((boat) => (
                      <option key={boat.id} value={boat.id}>{boat.name}</option>
                    ))}
                  </select>
                </div>
                <div className="field"><label>Boat name</label><input value={party.boat_name} onChange={(e) => setParty({ ...party, boat_name: e.target.value })} /></div>
                <div className="field"><label>Boat type</label><input value={party.boat_type} onChange={(e) => setParty({ ...party, boat_type: e.target.value })} /></div>
                <div className="field"><label>Boat location</label><input value={party.boat_location} onChange={(e) => setParty({ ...party, boat_location: e.target.value })} /></div>
                <div className="field"><label>Boat notes</label><textarea value={party.boat_notes} onChange={(e) => setParty({ ...party, boat_notes: e.target.value })} /></div>
                <button className="btn gold" type="submit">Save customer & boat</button>
              </form>
            )}
          </div>
          <div style={{ marginTop: 14 }}>
            <FilePanel files={job.files} customerId={job.customer.id} boatId={job.boat?.id} workOrderId={job.id} onChange={load} />
          </div>
        </div>
      </div>

      <div className="card" style={{ marginTop: 14, marginBottom: 80 }}>
        <h3>Materials / line items</h3>
        <div className="field">
          <label>Search distributor catalog</label>
          <input value={catalogQuery} onChange={(e) => setCatalogQuery(e.target.value)} placeholder="Part number, part name, brand, or distributor" />
        </div>
        {catalogHits.map((item) => (
          <button
            key={item.id}
            type="button"
            className="job-card"
            style={{ width: "100%", textAlign: "left", cursor: "pointer" }}
            onClick={async () => {
              setJob(await api<WorkOrderDetail>(`/api/work-orders/${job.id}/line-items`, {
                method: "POST",
                body: JSON.stringify({
                  catalog_item_id: item.id,
                  part_number: item.part_number,
                  description: item.description,
                  quantity: 1,
                  unit_price: item.sell_price ?? item.list_price ?? item.cost ?? 0,
                }),
              }));
              setCatalogQuery("");
              setCatalogHits([]);
            }}
          >
            <strong>{item.part_number || "No part #"}</strong> {item.description}
            <div className="muted">{item.distributor} · {money(item.sell_price ?? item.list_price ?? 0)}</div>
          </button>
        ))}
        <div className="line-stack">
          {job.line_items.map((item) => (
            <div className="job-card" key={item.id}>
              <div className="line-grid">
                <div className="field">
                  <label>Part #</label>
                  <PartSearch
                    value={item.part_number || ""}
                    onChange={(value) => setJob({ ...job, line_items: job.line_items.map((row) => row.id === item.id ? { ...row, part_number: value } : row) })}
                    onPick={(catalog) => applyCatalogToLine(item.id, catalog)}
                    onBlur={async (value) => {
                      setJob(await api(`/api/line-items/${item.id}`, { method: "PATCH", body: JSON.stringify({ part_number: value }) }));
                    }}
                  />
                </div>
                <div className="field"><label>State</label>
                  <select value={item.state} onChange={async (e) => setJob(await api(`/api/line-items/${item.id}`, { method: "PATCH", body: JSON.stringify({ state: e.target.value }) }))}>
                    {LINE_ITEM_STATES.map((state) => <option key={state.value} value={state.value}>{state.label}</option>)}
                  </select>
                </div>
              </div>
              <div className="field"><label>Description</label><textarea value={item.description} onChange={(e) => setJob({ ...job, line_items: job.line_items.map((row) => row.id === item.id ? { ...row, description: e.target.value } : row) })} onBlur={async (e) => setJob(await api(`/api/line-items/${item.id}`, { method: "PATCH", body: JSON.stringify({ description: e.target.value }) }))} /></div>
              <div className="line-grid three">
                <div className="field"><label>Qty</label><input type="number" step="0.01" value={item.quantity} onChange={(e) => setJob({ ...job, line_items: job.line_items.map((row) => row.id === item.id ? { ...row, quantity: Number(e.target.value) } : row) })} onBlur={async (e) => setJob(await api(`/api/line-items/${item.id}`, { method: "PATCH", body: JSON.stringify({ quantity: Number(e.target.value) }) }))} /></div>
                <div className="field"><label>Unit price</label><input type="number" step="0.01" value={item.unit_price} onChange={(e) => setJob({ ...job, line_items: job.line_items.map((row) => row.id === item.id ? { ...row, unit_price: Number(e.target.value) } : row) })} onBlur={async (e) => setJob(await api(`/api/line-items/${item.id}`, { method: "PATCH", body: JSON.stringify({ unit_price: Number(e.target.value) }) }))} /></div>
                <div className="field"><label>Line total</label><input readOnly value={money(item.quantity * item.unit_price)} /></div>
              </div>
              <button className="btn danger small" type="button" onClick={async () => setJob(await api(`/api/line-items/${item.id}`, { method: "DELETE" }))}>Delete</button>
            </div>
          ))}
        </div>
        <form
          className="inline-form"
          onSubmit={async (e) => {
            e.preventDefault();
            setJob(await api(`/api/work-orders/${job.id}/line-items`, {
              method: "POST",
              body: JSON.stringify({
                part_number: customItem.part_number,
                description: customItem.description,
                quantity: Number(customItem.quantity),
                unit_price: Number(customItem.unit_price),
              }),
            }));
            setCustomItem({ part_number: "", description: "", quantity: "1", unit_price: "0" });
          }}
        >
          <div className="field">
            <label>Part #</label>
            <PartSearch
              value={customItem.part_number}
              onChange={(value) => setCustomItem({ ...customItem, part_number: value })}
              onPick={(catalog) =>
                setCustomItem({
                  ...customItem,
                  part_number: catalog.part_number || "",
                  description: catalog.description || "",
                  unit_price: String(catalog.sell_price ?? catalog.list_price ?? catalog.cost ?? 0),
                })
              }
            />
          </div>
          <div className="field"><label>Description</label><input required placeholder="Custom item description" value={customItem.description} onChange={(e) => setCustomItem({ ...customItem, description: e.target.value })} /></div>
          <div className="field"><label>Qty</label><input type="number" step="0.01" value={customItem.quantity} onChange={(e) => setCustomItem({ ...customItem, quantity: e.target.value })} /></div>
          <div className="field"><label>Price</label><input type="number" step="0.01" value={customItem.unit_price} onChange={(e) => setCustomItem({ ...customItem, unit_price: e.target.value })} /></div>
          <button className="btn gold" type="submit">Add custom item</button>
        </form>
      </div>

      <div className="card" style={{ marginTop: 14, marginBottom: 80 }}>
        <h3>Labor hours</h3>
        <div className="timer" style={{ marginBottom: 12 }}>
          <div>Jobsite timer</div>
          <strong>{elapsed}</strong>
          <div className="row" style={{ marginTop: 10 }}>
            {!timerStart ? (
              <button
                className="btn gold"
                type="button"
                onClick={() => {
                  const start = Date.now();
                  localStorage.setItem(`timer-${job.id}`, String(start));
                  setTimerStart(start);
                }}
              >
                Start
              </button>
            ) : (
              <button
                className="btn gold"
                type="button"
                onClick={async () => {
                  const hours = Math.max(0.01, Math.round(((Date.now() - timerStart) / 3600000) * 100) / 100);
                  setJob(await api(`/api/work-orders/${job.id}/labor`, {
                    method: "POST",
                    body: JSON.stringify({
                      date: todayISO(),
                      hours,
                      hourly_rate: Number(labor.hourly_rate || defaultRate),
                      notes: labor.notes || "Logged from jobsite timer",
                      started_at: new Date(timerStart).toISOString(),
                      ended_at: new Date().toISOString(),
                    }),
                  }));
                  localStorage.removeItem(`timer-${job.id}`);
                  setTimerStart(null);
                }}
              >
                Stop & save
              </button>
            )}
          </div>
        </div>
        {job.labor_entries.map((entry) => (
          <div key={entry.id} className="job-card">
            <div className="row">
              <input type="date" value={entry.date} onChange={async (e) => setJob(await api(`/api/labor/${entry.id}`, { method: "PATCH", body: JSON.stringify({ date: e.target.value }) }))} />
              <input type="number" step="0.01" value={entry.hours} onChange={async (e) => setJob(await api(`/api/labor/${entry.id}`, { method: "PATCH", body: JSON.stringify({ hours: Number(e.target.value) }) }))} />
              <input type="number" step="0.01" value={entry.hourly_rate} onChange={async (e) => setJob(await api(`/api/labor/${entry.id}`, { method: "PATCH", body: JSON.stringify({ hourly_rate: Number(e.target.value) }) }))} />
            </div>
            <textarea value={entry.notes || ""} onChange={async (e) => setJob(await api(`/api/labor/${entry.id}`, { method: "PATCH", body: JSON.stringify({ notes: e.target.value }) }))} />
            <div className="row" style={{ justifyContent: "space-between" }}>
              <strong>{money(entry.hours * entry.hourly_rate)}</strong>
              <button className="btn danger small" type="button" onClick={async () => setJob(await api(`/api/labor/${entry.id}`, { method: "DELETE" }))}>Delete</button>
            </div>
          </div>
        ))}
        <form
          onSubmit={async (e) => {
            e.preventDefault();
            setJob(await api(`/api/work-orders/${job.id}/labor`, {
              method: "POST",
              body: JSON.stringify({
                date: labor.date,
                hours: Number(labor.hours),
                hourly_rate: Number(labor.hourly_rate || defaultRate),
                notes: labor.notes,
              }),
            }));
            setLabor({ ...labor, notes: "" });
          }}
        >
          <div className="field"><label>Date</label><input type="date" value={labor.date} onChange={(e) => setLabor({ ...labor, date: e.target.value })} /></div>
          <div className="field"><label>Hours</label><input type="number" step="0.01" value={labor.hours} onChange={(e) => setLabor({ ...labor, hours: e.target.value })} /></div>
          <div className="field"><label>Hourly rate</label><input type="number" step="0.01" value={labor.hourly_rate} onChange={(e) => setLabor({ ...labor, hourly_rate: e.target.value })} /></div>
          <div className="field"><label>Work performed</label><textarea value={labor.notes} onChange={(e) => setLabor({ ...labor, notes: e.target.value })} /></div>
          <button className="btn gold" type="submit">Log hours</button>
        </form>
      </div>

      <div id="recordings" style={{ marginTop: 14, marginBottom: 80 }}>
        <RecordingsPanel customerId={job.customer.id} workOrderId={job.id} />
      </div>

      <button className="fab-save no-print" type="button" onClick={() => saveWorkOrder()}>
        {saved || "Save work order"}
      </button>
    </>
  );
}
