"use client";

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { BoatLocationField } from "@/components/BoatLocationField";
import { ClickableTableRow } from "@/components/ClickableTableRow";
import { ListSelectBar } from "@/components/ListSelectBar";
import { api } from "@/lib/client";
import { useListSelection } from "@/lib/list-selection";

type CustomerRow = {
  id: number;
  name: string;
  email: string | null;
  phone: string | null;
  boat_count: number;
  work_order_count: number;
};

export default function CustomersPage() {
  const [q, setQ] = useState("");
  const [rows, setRows] = useState<CustomerRow[]>([]);
  const [form, setForm] = useState({
    name: "",
    email: "",
    phone: "",
    address: "",
    notes: "",
    boat_name: "",
    boat_type: "",
    boat_location: "",
  });
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const ids = useMemo(() => rows.map((row) => row.id), [rows]);
  const selection = useListSelection(ids);

  async function load(search = q) {
    setRows(await api<CustomerRow[]>(`/api/customers?q=${encodeURIComponent(search)}`));
  }

  useEffect(() => {
    load("").catch((err) => setError(err.message));
  }, []);

  async function deleteSelected() {
    if (selection.selected.length === 0) return;
    if (!confirm(`Delete ${selection.selected.length} customer${selection.selected.length === 1 ? "" : "s"} and their work orders?`)) return;
    setBusy(true);
    setError("");
    try {
      const results = await Promise.allSettled(selection.selected.map((id) => api(`/api/customers/${id}`, { method: "DELETE" })));
      const failed = results.filter((result) => result.status === "rejected").length;
      await load();
      if (failed) {
        setError(`Could not delete ${failed} customer${failed === 1 ? "" : "s"}. The list was reloaded.`);
      } else {
        selection.cancel();
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not delete customers");
      await load().catch(() => undefined);
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
      <div className="topbar">
        <div>
          <h2>Customers & Boats</h2>
          <p className="muted">Search by customer, phone, boat name, or marina.</p>
        </div>
        <Link className="btn gold" href="/customers/new">New customer</Link>
      </div>
      <div className="split">
        <div className="card">
          <div className="row" style={{ marginBottom: 12 }}>
            <input
              className="search"
              placeholder="Search customers and boats"
              value={q}
              onChange={(e) => {
                const value = e.target.value;
                setQ(value);
                load(value).catch((err) => setError(err.message));
              }}
            />
            <button className="btn" type="button" onClick={() => load()}>Search</button>
          </div>
          {error ? <p>{error}</p> : null}
          <ListSelectBar
            selecting={selection.selecting}
            selectedCount={selection.selected.length}
            totalCount={rows.length}
            onStart={selection.start}
            onCancel={selection.cancel}
            onToggleAll={selection.toggleAll}
          >
            <button className="btn danger" type="button" onClick={deleteSelected} disabled={busy || selection.selected.length === 0}>
              Delete
            </button>
          </ListSelectBar>
          <div className="table-wrap">
            <table className="data">
              <thead>
                <tr>
                  {selection.selecting ? <th>Select</th> : null}
                  <th>Customer</th>
                  <th>Contact</th>
                  <th>Boats</th>
                  <th>Jobs</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((row) => (
                  <ClickableTableRow
                    key={row.id}
                    href={`/customers/${row.id}`}
                    selecting={selection.selecting}
                    selected={selection.selectedSet.has(row.id)}
                    onToggle={() => selection.toggle(row.id)}
                  >
                    <td>
                      {selection.selecting ? <strong>{row.name}</strong> : <Link href={`/customers/${row.id}`}><strong>{row.name}</strong></Link>}
                    </td>
                    <td>
                      <div>{row.phone || "—"}</div>
                      <div className="muted">{row.email || ""}</div>
                    </td>
                    <td>{row.boat_count}</td>
                    <td>{row.work_order_count}</td>
                  </ClickableTableRow>
                ))}
              </tbody>
            </table>
          </div>
        </div>
        <form
          className="card"
          onSubmit={async (e) => {
            e.preventDefault();
            setError("");
            try {
              const created = await api<{ id: number }>("/api/customers", {
                method: "POST",
                body: JSON.stringify({
                  name: form.name,
                  email: form.email,
                  phone: form.phone,
                  address: form.address,
                  notes: form.notes,
                }),
              });
              if (form.boat_name.trim()) {
                await api(`/api/customers/${created.id}/boats`, {
                  method: "POST",
                  body: JSON.stringify({
                    name: form.boat_name,
                    type: form.boat_type,
                    location: form.boat_location,
                  }),
                });
              }
              window.location.href = `/customers/${created.id}`;
            } catch (err) {
              setError(err instanceof Error ? err.message : "Could not save");
            }
          }}
        >
          <h3>New customer</h3>
          <div className="field"><label>Customer name</label><input required value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} /></div>
          <div className="field"><label>Email</label><input type="email" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} /></div>
          <div className="field"><label>Phone</label><input value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} /></div>
          <div className="field"><label>Address</label><input value={form.address} onChange={(e) => setForm({ ...form, address: e.target.value })} /></div>
          <div className="field"><label>Boat name</label><input value={form.boat_name} onChange={(e) => setForm({ ...form, boat_name: e.target.value })} /></div>
          <div className="field"><label>Boat type</label><input value={form.boat_type} onChange={(e) => setForm({ ...form, boat_type: e.target.value })} /></div>
          <BoatLocationField value={form.boat_location} onChange={(boat_location) => setForm({ ...form, boat_location })} />
          <div className="field"><label>Notes</label><textarea value={form.notes} onChange={(e) => setForm({ ...form, notes: e.target.value })} /></div>
          <button className="btn gold" type="submit">Save customer</button>
        </form>
      </div>
    </>
  );
}
