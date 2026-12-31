"use client";

import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { useEffect, useMemo, useState } from "react";
import { BoatLocationField } from "@/components/BoatLocationField";
import { FilePanel } from "@/components/FilePanel";
import { JobLocationField } from "@/components/JobLocationField";
import { PartSearch } from "@/components/PartSearch";
import { SearchableCombobox } from "@/components/SearchableCombobox";
import { PartyHeader } from "@/components/PartyHeader";
import { RecordingsPanel } from "@/components/RecordingsPanel";
import { ScopeList } from "@/components/ScopeList";
import { api } from "@/lib/client";
import { LINE_ITEM_STATES, money, todayISO } from "@/lib/format";
import type { Boat, CatalogItem, Status, WorkOrderDetail, Yard } from "@/lib/types";

export function JobEditor({ kind }: { kind: "work_order" | "estimate" }) {
  const params = useParams<{ id: string }>();
  const router = useRouter();
  const estimate = kind === "estimate";
  const apiBase = estimate ? "/api/estimates" : "/api/work-orders";
  const listHref = estimate ? "/estimates" : "/work-orders";
  const printHref = `${listHref}/${params.id}/print`;
  const noun = estimate ? "estimate" : "work order";
  const [job, setJob] = useState<WorkOrderDetail | null>(null);
  const [statuses, setStatuses] = useState<Status[]>([]);
  const [boats, setBoats] = useState<Boat[]>([]);
  const [yards, setYards] = useState<Yard[]>([]);
  const [error, setError] = useState("");
  const [approveError, setApproveError] = useState("");
  const [saved, setSaved] = useState("");
  const [editingParty, setEditingParty] = useState(false);
  const [party, setParty] = useState({
    name: "",
    email: "",
    phone: "",
    address: "",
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
  const [approving, setApproving] = useState(false);

  async function load() {
    const detail = await api<WorkOrderDetail>(`${apiBase}/${params.id}`);
    setJob(detail);
    setLabor((current) => ({ ...current, hourly_rate: current.hourly_rate || String(detail.labor_entries[0]?.hourly_rate || defaultRate) }));
    setParty({
      name: detail.customer.name,
      email: detail.customer.email || "",
      phone: detail.customer.phone || "",
      address: detail.customer.address || "",
      notes: detail.customer.notes || "",
      boat_id: detail.boat ? String(detail.boat.id) : "",
      boat_name: detail.boat?.name || "",
      boat_type: detail.boat?.type || "",
      boat_location: detail.boat?.location || "",
      boat_notes: detail.boat?.notes || "",
    });
    const customer = await api<{ boats: Boat[] }>(`/api/customers/${detail.customer.id}`);
    setBoats(customer.boats);
  }

  useEffect(() => {
    api<Status[]>("/api/statuses").then(setStatuses);
    api<Yard[]>("/api/yards").then(setYards).catch(() => setYards([]));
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

  const statusChoices = useMemo(() => {
    if (!job) return statuses;
    if (statuses.some((status) => status.id === job.status_id)) return statuses;
    return [...statuses, job.status];
  }, [job, statuses]);

  async function saveWorkOrder() {
    if (!job) return;
    setJob(await api<WorkOrderDetail>(`${apiBase}/${job.id}`, {
      method: "PATCH",
      body: JSON.stringify({
        title: job.title,
        scope: job.scope,
        status_id: estimate ? undefined : job.status_id,
        scheduled_date: job.scheduled_date,
        due_date: job.due_date,
        tax_rate: job.tax_rate,
        notes: job.notes,
        boat_id: job.boat_id,
        location: job.location,
        yard_id: job.yard_id,
      }),
    }));
    setSaved("Saved");
    window.setTimeout(() => setSaved(""), 1600);
  }

  async function addCatalogLine(catalog: CatalogItem) {
    if (!job) return;
    setJob(await api<WorkOrderDetail>(`/api/work-orders/${job.id}/line-items`, {
      method: "POST",
      body: JSON.stringify({
        catalog_item_id: catalog.id,
        part_number: catalog.part_number,
        description: catalog.description || catalog.part_number || "Catalog part",
        quantity: 1,
        unit_price: catalog.sell_price ?? catalog.list_price ?? catalog.cost ?? 0,
      }),
    }));
  }

  async function approveEstimate() {
    if (!job || approving) return;
    setApproving(true);
    setApproveError("");
    try {
      const workOrder = await api<WorkOrderDetail>(`/api/estimates/${job.id}/approve`, { method: "POST" });
      router.push(`/work-orders/${workOrder.id}`);
    } catch (err) {
      setApproveError(err instanceof Error ? err.message : "Could not approve estimate");
      setApproving(false);
    }
  }

  if (error && !job) return <p>{error}</p>;
  if (!job) return <p>Loading {noun}…</p>;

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
          {job.source_estimate_id ? (
            <p className="muted">From estimate <Link href={`/estimates/${job.source_estimate_id}`}>{job.source_estimate_number || job.source_estimate_id}</Link></p>
          ) : null}
          {job.converted_work_order_id ? (
            <p className="muted">Approved as <Link href={`/work-orders/${job.converted_work_order_id}`}>{job.converted_work_order_number || "work order"}</Link></p>
          ) : null}
          {approveError ? <p style={{ color: "var(--danger)" }}>{approveError}</p> : null}
          {error ? <p style={{ color: "var(--danger)" }}>{error}</p> : null}
        </div>
        <div className="row">
          {estimate ? (
            job.converted_work_order_id ? (
              <Link className="btn gold" href={`/work-orders/${job.converted_work_order_id}`}>Open work order</Link>
            ) : (
              <button className="btn gold" type="button" onClick={approveEstimate} disabled={approving}>
                {approving ? "Moving…" : "Approved / move to work order"}
              </button>
            )
          ) : (
            <select
              className="status-live"
              aria-label="Job status"
              style={{ background: job.status.color }}
              value={job.status_id}
              onChange={async (e) => {
                const status_id = Number(e.target.value);
                setJob(await api<WorkOrderDetail>(`${apiBase}/${job.id}`, { method: "PATCH", body: JSON.stringify({ status_id }) }));
              }}
            >
              {statusChoices.map((status) => (
                <option key={status.id} value={status.id}>{status.name}</option>
              ))}
            </select>
          )}
          <Link className="btn ghost" href={printHref}>Print / PDF</Link>
          <a className="btn ghost" href={`${apiBase}/${job.id}/xlsx`}>Export .xlsx</a>
        </div>
      </div>

      <div className="row" style={{ marginBottom: 14 }}>
        {estimate ? null : <a className="btn gold" href={googleUrl} target="_blank">Add to Google Calendar</a>}
        {estimate ? null : <a className="btn ghost" href={`/api/work-orders/${job.id}/ics`}>Download .ics</a>}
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
            {estimate ? null : (
              <SearchableCombobox
                label="Status"
                value={String(job.status_id)}
                placeholder="Select status"
                emptyMessage="No statuses match that search."
                options={statusChoices.map((status) => ({
                  value: String(status.id),
                  key: `status-${status.id}`,
                  label: status.name,
                }))}
                onChange={async (next) => {
                  const status_id = Number(next);
                  setJob(await api<WorkOrderDetail>(`${apiBase}/${job.id}`, { method: "PATCH", body: JSON.stringify({ status_id }) }));
                }}
              />
            )}
            <div className="field"><label>Scheduled date</label><input type="date" value={job.scheduled_date || ""} onChange={(e) => setJob({ ...job, scheduled_date: e.target.value })} /></div>
            <div className="field"><label>Due date</label><input type="date" value={job.due_date || ""} onChange={(e) => setJob({ ...job, due_date: e.target.value })} /></div>
            <JobLocationField
              yards={yards}
              location={job.location || ""}
              yardId={job.yard_id}
              customerAddress={job.customer.address}
              boatLocation={job.boat?.location}
              onChange={({ location, yard_id }) => setJob({ ...job, location, yard_id })}
            />
            <div className="field"><label>Scope of work</label><textarea value={job.scope || ""} onChange={(e) => setJob({ ...job, scope: e.target.value })} /></div>
            <div className="scope-preview">
              <div className="muted" style={{ marginBottom: 6 }}>How this scope will print</div>
              <ScopeList scope={job.scope} />
            </div>
            <div className="field"><label>Internal notes</label><textarea value={job.notes || ""} onChange={(e) => setJob({ ...job, notes: e.target.value })} /></div>
            <div className="field"><label>Tax rate % (materials only, labor is not taxed)</label><input type="number" step="0.01" value={job.tax_rate ?? 0} onChange={(e) => setJob({ ...job, tax_rate: Number(e.target.value) })} /></div>
            <button
              className="btn danger"
              type="button"
              onClick={async () => {
                if (!confirm(`Delete this ${noun}?`)) return;
                await api(`${apiBase}/${job.id}`, { method: "DELETE" });
                router.push(listHref);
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
                <Link href={`/customers/${job.customer.id}`} className="party-header-link">
                  <PartyHeader
                    customerName={job.customer.name}
                    customerPhone={job.customer.phone}
                    customerEmail={job.customer.email}
                    boatName={job.boat?.name}
                    boatType={job.boat?.type}
                    boatLocation={job.location || job.boat?.location}
                  />
                </Link>
                {job.customer.address ? <p className="muted">{job.customer.address}</p> : null}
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
                      address: party.address,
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
                  await api(`${apiBase}/${job.id}`, {
                    method: "PATCH",
                    body: JSON.stringify({
                      boat_id: boatId,
                      location: job.location || party.boat_location || null,
                      yard_id: job.location ? job.yard_id : null,
                    }),
                  });
                  setEditingParty(false);
                  await load();
                }}
              >
                <div className="field"><label>Customer name</label><input value={party.name} onChange={(e) => setParty({ ...party, name: e.target.value })} /></div>
                <div className="field"><label>Email</label><input value={party.email} onChange={(e) => setParty({ ...party, email: e.target.value })} /></div>
                <div className="field"><label>Phone</label><input value={party.phone} onChange={(e) => setParty({ ...party, phone: e.target.value })} /></div>
                <div className="field"><label>Customer address</label><input value={party.address} onChange={(e) => setParty({ ...party, address: e.target.value })} /></div>
                <div className="field"><label>Customer notes</label><textarea value={party.notes} onChange={(e) => setParty({ ...party, notes: e.target.value })} /></div>
                <SearchableCombobox
                  label="Boat on this job"
                  value={party.boat_id}
                  placeholder="No boat / add new"
                  emptyMessage="No boats match that search."
                  options={[
                    { value: "", label: "No boat / add new", pinned: true },
                    ...boats.map((boat) => ({
                      value: String(boat.id),
                      key: `boat-${boat.id}`,
                      label: boat.name,
                      description: [boat.type, boat.location].filter(Boolean).join(" · ") || undefined,
                      keywords: [boat.type, boat.location, boat.notes],
                    })),
                  ]}
                  onChange={(boat_id) => {
                    const selected = boats.find((boat) => String(boat.id) === boat_id);
                    setParty({
                      ...party,
                      boat_id,
                      boat_name: selected?.name || "",
                      boat_type: selected?.type || "",
                      boat_location: selected?.location || "",
                      boat_notes: selected?.notes || "",
                    });
                  }}
                />
                <div className="field"><label>Boat name</label><input value={party.boat_name} onChange={(e) => setParty({ ...party, boat_name: e.target.value })} /></div>
                <div className="field"><label>Boat type</label><input value={party.boat_type} onChange={(e) => setParty({ ...party, boat_type: e.target.value })} /></div>
                <BoatLocationField yards={yards} value={party.boat_location} onChange={(boat_location) => setParty({ ...party, boat_location })} />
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
        <div className="line-stack">
          {job.line_items.map((item) => (
            <div className="job-card" key={item.id}>
              {estimate ? null : (
                <div className="line-grid">
                  <div className="field">
                    <label>Part #</label>
                    <input
                      value={item.part_number || ""}
                      onChange={(e) => setJob({ ...job, line_items: job.line_items.map((row) => row.id === item.id ? { ...row, part_number: e.target.value } : row) })}
                      onBlur={async (e) => {
                        setJob(await api(`/api/line-items/${item.id}`, { method: "PATCH", body: JSON.stringify({ part_number: e.target.value }) }));
                      }}
                    />
                  </div>
                  <div className="field"><label>State</label>
                    <select value={item.state} onChange={async (e) => setJob(await api(`/api/line-items/${item.id}`, { method: "PATCH", body: JSON.stringify({ state: e.target.value }) }))}>
                      {LINE_ITEM_STATES.map((state) => <option key={state.value} value={state.value}>{state.label}</option>)}
                    </select>
                  </div>
                </div>
              )}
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
          <h3>Add material</h3>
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
                await addCatalogLine(item);
                setCatalogQuery("");
                setCatalogHits([]);
              }}
            >
              <strong>{item.part_number || "No part #"}</strong> {item.description}
              <div className="muted">{item.distributor} · {money(item.sell_price ?? item.list_price ?? 0)}</div>
            </button>
          ))}
          {estimate ? null : (
            <div className="field">
              <label>Part #</label>
              <PartSearch
                value={customItem.part_number}
                onChange={(value) => setCustomItem({ ...customItem, part_number: value })}
                onPick={(catalog) =>
                  setCustomItem({
                    ...customItem,
                    part_number: catalog.part_number || "",
                    description: catalog.description || catalog.part_number || "",
                    unit_price: String(catalog.sell_price ?? catalog.list_price ?? catalog.cost ?? 0),
                  })
                }
              />
            </div>
          )}
          <div className="field"><label>Description</label><input required placeholder="Custom item description" value={customItem.description} onChange={(e) => setCustomItem({ ...customItem, description: e.target.value })} /></div>
          <div className="field"><label>Qty</label><input type="number" step="0.01" value={customItem.quantity} onChange={(e) => setCustomItem({ ...customItem, quantity: e.target.value })} /></div>
          <div className="field"><label>Price</label><input type="number" step="0.01" value={customItem.unit_price} onChange={(e) => setCustomItem({ ...customItem, unit_price: e.target.value })} /></div>
          <button className="btn gold" type="submit">Add material</button>
        </form>
      </div>

      <div className="card" style={{ marginTop: 14, marginBottom: 80 }}>
        <h3>{estimate ? "Labor to be performed" : "Labor hours"}</h3>
        {estimate ? null : (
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
        )}
        {job.labor_entries.map((entry) => (
          <div key={entry.id} className="job-card">
            <div className="row">
              {estimate ? null : <input type="date" value={entry.date} onChange={async (e) => setJob(await api(`/api/labor/${entry.id}`, { method: "PATCH", body: JSON.stringify({ date: e.target.value }) }))} />}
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
          {estimate ? null : <div className="field"><label>Date</label><input type="date" value={labor.date} onChange={(e) => setLabor({ ...labor, date: e.target.value })} /></div>}
          <div className="field"><label>Hours</label><input type="number" step="0.01" value={labor.hours} onChange={(e) => setLabor({ ...labor, hours: e.target.value })} /></div>
          <div className="field"><label>Hourly rate</label><input type="number" step="0.01" value={labor.hourly_rate} onChange={(e) => setLabor({ ...labor, hourly_rate: e.target.value })} /></div>
          <div className="field"><label>{estimate ? "Work to be performed" : "Work performed"}</label><textarea value={labor.notes} onChange={(e) => setLabor({ ...labor, notes: e.target.value })} /></div>
          <button className="btn gold" type="submit">{estimate ? "Add labor" : "Log hours"}</button>
        </form>
      </div>

      <div id="recordings" style={{ marginTop: 14, marginBottom: 80 }}>
        <RecordingsPanel customerId={job.customer.id} workOrderId={job.id} />
      </div>

      <button className="fab-save no-print" type="button" onClick={() => saveWorkOrder()}>
        {saved || (estimate ? "Save estimate" : "Save work order")}
      </button>
    </>
  );
}
