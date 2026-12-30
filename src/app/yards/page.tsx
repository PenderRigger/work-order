"use client";

import { useEffect, useState } from "react";
import { api } from "@/lib/client";
import { yardKindLabel } from "@/lib/yards";
import type { Yard } from "@/lib/types";

const EMPTY_FORM = {
  name: "",
  kind: "boatyard",
  address: "",
  phone: "",
  email: "",
  website: "",
  poc_name: "",
  poc_role: "",
  poc_phone: "",
  poc_email: "",
  notes: "",
};

export default function YardsPage() {
  const [yards, setYards] = useState<Yard[]>([]);
  const [form, setForm] = useState(EMPTY_FORM);
  const [editingId, setEditingId] = useState<number | null>(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  async function load() {
    setYards(await api<Yard[]>("/api/yards"));
  }

  useEffect(() => {
    load().catch((err) => setError(err.message));
  }, []);

  function startEdit(yard: Yard) {
    setEditingId(yard.id);
    setForm({
      name: yard.name,
      kind: yard.kind === "marina" ? "marina" : "boatyard",
      address: yard.address || "",
      phone: yard.phone || "",
      email: yard.email || "",
      website: yard.website || "",
      poc_name: yard.poc_name || "",
      poc_role: yard.poc_role || "",
      poc_phone: yard.poc_phone || "",
      poc_email: yard.poc_email || "",
      notes: yard.notes || "",
    });
  }

  function resetForm() {
    setEditingId(null);
    setForm(EMPTY_FORM);
  }

  return (
    <>
      <div className="topbar">
        <div>
          <h2>Boatyards & marinas</h2>
          <p className="muted">Save yard and marina contacts so they can be picked as the job location on work orders.</p>
        </div>
      </div>
      {error ? <p className="login-error">{error}</p> : null}
      <div className="split">
        <div>
          {yards.length === 0 ? (
            <p className="card">No boatyards or marinas yet. Add the first one with the form.</p>
          ) : (
            yards.map((yard) => (
              <div key={yard.id} className="card" style={{ marginBottom: 12 }}>
                <div className="row" style={{ justifyContent: "space-between" }}>
                  <div>
                    <strong>{yard.name}</strong>
                    <div className="muted">{yardKindLabel(yard.kind)}</div>
                  </div>
                  <div className="row">
                    <button className="btn ghost small" type="button" onClick={() => startEdit(yard)}>Edit</button>
                    <button
                      className="btn danger small"
                      type="button"
                      onClick={async () => {
                        if (!confirm(`Remove ${yard.name}? Past work orders will keep their saved job location.`)) return;
                        await api(`/api/yards/${yard.id}`, { method: "DELETE" });
                        if (editingId === yard.id) resetForm();
                        await load();
                      }}
                    >
                      Remove
                    </button>
                  </div>
                </div>
                {yard.address ? <p>{yard.address}</p> : null}
                <p className="muted">
                  {[yard.phone, yard.email, yard.website].filter(Boolean).join(" · ") || "No yard contact info yet"}
                </p>
                <p>
                  <strong>Point of contact:</strong>{" "}
                  {[yard.poc_name, yard.poc_role, yard.poc_phone, yard.poc_email].filter(Boolean).join(" · ") || "Not set"}
                </p>
                {yard.notes ? <p>{yard.notes}</p> : null}
              </div>
            ))
          )}
        </div>
        <form
          className="card"
          onSubmit={async (e) => {
            e.preventDefault();
            setBusy(true);
            setError("");
            try {
              if (editingId) {
                await api(`/api/yards/${editingId}`, { method: "PATCH", body: JSON.stringify(form) });
              } else {
                await api("/api/yards", { method: "POST", body: JSON.stringify(form) });
              }
              resetForm();
              await load();
            } catch (err) {
              setError(err instanceof Error ? err.message : "Could not save");
            } finally {
              setBusy(false);
            }
          }}
        >
          <h3>{editingId ? "Edit yard or marina" : "Add yard or marina"}</h3>
          <div className="field"><label>Name</label><input required value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} /></div>
          <div className="field">
            <label>Type</label>
            <select value={form.kind} onChange={(e) => setForm({ ...form, kind: e.target.value })}>
              <option value="boatyard">Boatyard</option>
              <option value="marina">Marina</option>
            </select>
          </div>
          <div className="field"><label>Address</label><input value={form.address} onChange={(e) => setForm({ ...form, address: e.target.value })} /></div>
          <div className="field"><label>Phone</label><input value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} /></div>
          <div className="field"><label>Email</label><input type="email" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} /></div>
          <div className="field"><label>Website</label><input value={form.website} onChange={(e) => setForm({ ...form, website: e.target.value })} /></div>
          <div className="field"><label>Contact name</label><input value={form.poc_name} onChange={(e) => setForm({ ...form, poc_name: e.target.value })} /></div>
          <div className="field"><label>Contact role</label><input value={form.poc_role} onChange={(e) => setForm({ ...form, poc_role: e.target.value })} /></div>
          <div className="field"><label>Contact phone</label><input value={form.poc_phone} onChange={(e) => setForm({ ...form, poc_phone: e.target.value })} /></div>
          <div className="field"><label>Contact email</label><input type="email" value={form.poc_email} onChange={(e) => setForm({ ...form, poc_email: e.target.value })} /></div>
          <div className="field"><label>Notes</label><textarea value={form.notes} onChange={(e) => setForm({ ...form, notes: e.target.value })} /></div>
          <div className="row">
            <button className="btn gold" type="submit" disabled={busy}>{editingId ? "Save changes" : "Add yard or marina"}</button>
            {editingId ? <button className="btn ghost" type="button" onClick={resetForm}>Cancel</button> : null}
          </div>
        </form>
      </div>
    </>
  );
}
