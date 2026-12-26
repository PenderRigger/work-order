"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { api } from "@/lib/client";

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
    notes: "",
    boat_name: "",
    boat_type: "",
    boat_location: "",
  });
  const [error, setError] = useState("");

  async function load(search = q) {
    setRows(await api<CustomerRow[]>(`/api/customers?q=${encodeURIComponent(search)}`));
  }

  useEffect(() => {
    load("").catch((err) => setError(err.message));
  }, []);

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
          <div className="table-wrap">
            <table className="data">
              <thead>
                <tr>
                  <th>Customer</th>
                  <th>Contact</th>
                  <th>Boats</th>
                  <th>Jobs</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((row) => (
                  <tr key={row.id}>
                    <td><Link href={`/customers/${row.id}`}><strong>{row.name}</strong></Link></td>
                    <td>
                      <div>{row.phone || "—"}</div>
                      <div className="muted">{row.email || ""}</div>
                    </td>
                    <td>{row.boat_count}</td>
                    <td>{row.work_order_count}</td>
                  </tr>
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
          <div className="field"><label>Boat name</label><input value={form.boat_name} onChange={(e) => setForm({ ...form, boat_name: e.target.value })} /></div>
          <div className="field"><label>Boat type</label><input value={form.boat_type} onChange={(e) => setForm({ ...form, boat_type: e.target.value })} /></div>
          <div className="field"><label>Boat location</label><input value={form.boat_location} onChange={(e) => setForm({ ...form, boat_location: e.target.value })} /></div>
          <div className="field"><label>Notes</label><textarea value={form.notes} onChange={(e) => setForm({ ...form, notes: e.target.value })} /></div>
          <button className="btn gold" type="submit">Save customer</button>
        </form>
      </div>
    </>
  );
}
