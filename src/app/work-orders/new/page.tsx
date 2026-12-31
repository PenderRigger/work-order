"use client";

import { useRouter, useSearchParams } from "next/navigation";
import { Suspense, useEffect, useState } from "react";
import { BoatLocationField } from "@/components/BoatLocationField";
import { JobLocationField } from "@/components/JobLocationField";
import { SearchableCombobox } from "@/components/SearchableCombobox";
import { api } from "@/lib/client";
import type { Boat, Status, Yard } from "@/lib/types";

type CustomerOption = {
  id: number;
  name: string;
  email?: string | null;
  phone?: string | null;
  address?: string | null;
  boat_name?: string | null;
};

const NEW_CUSTOMER = "__new__";

function NewWorkOrderForm() {
  const router = useRouter();
  const search = useSearchParams();
  const [customers, setCustomers] = useState<CustomerOption[]>([]);
  const [boats, setBoats] = useState<Boat[]>([]);
  const [yards, setYards] = useState<Yard[]>([]);
  const [customerAddress, setCustomerAddress] = useState("");
  const [statuses, setStatuses] = useState<Status[]>([]);
  const [form, setForm] = useState({
    customer_id: search.get("customerId") || "",
    boat_id: "",
    title: "",
    scope: "",
    status_id: "",
    scheduled_date: "",
    due_date: "",
    notes: "",
    location: "",
    yard_id: "" as string,
  });
  const [newCustomer, setNewCustomer] = useState({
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
  const creatingCustomer = form.customer_id === NEW_CUSTOMER;

  useEffect(() => {
    api<CustomerOption[]>("/api/customers").then(setCustomers);
    api<Yard[]>("/api/yards").then(setYards).catch(() => setYards([]));
    api<Status[]>("/api/statuses").then((rows) => {
      setStatuses(rows);
      const lead = rows.find((row) => row.slug === "lead");
      if (lead) setForm((current) => ({ ...current, status_id: String(lead.id) }));
    });
  }, []);

  useEffect(() => {
    if (!form.customer_id || form.customer_id === NEW_CUSTOMER) {
      setBoats([]);
      setCustomerAddress("");
      return;
    }
    let cancelled = false;
    const customerId = form.customer_id;
    api<{ boats: Boat[]; address?: string | null }>(`/api/customers/${customerId}`).then((customer) => {
      if (cancelled) return;
      setBoats(customer.boats);
      setCustomerAddress(customer.address || "");
    });
    return () => {
      cancelled = true;
    };
  }, [form.customer_id]);

  return (
    <>
      <div className="topbar">
        <div>
          <h2>New Work Order</h2>
          <p className="muted">A work order number is assigned automatically. Choose an existing customer or create a new one.</p>
        </div>
      </div>
      <form
        className="card"
        onSubmit={async (e) => {
          e.preventDefault();
          setError("");
          try {
            let customerId = Number(form.customer_id);
            let boatId = form.boat_id ? Number(form.boat_id) : null;

            if (creatingCustomer) {
              const customer = await api<{ id: number }>("/api/customers", {
                method: "POST",
                body: JSON.stringify({
                  name: newCustomer.name,
                  email: newCustomer.email,
                  phone: newCustomer.phone,
                  address: newCustomer.address,
                  notes: newCustomer.notes,
                }),
              });
              customerId = customer.id;
              boatId = null;
              if (newCustomer.boat_name.trim()) {
                const boat = await api<{ id: number }>(`/api/customers/${customer.id}/boats`, {
                  method: "POST",
                  body: JSON.stringify({
                    name: newCustomer.boat_name,
                    type: newCustomer.boat_type,
                    location: newCustomer.boat_location,
                  }),
                });
                boatId = boat.id;
              }
            }

            const created = await api<{ id: number }>("/api/work-orders", {
              method: "POST",
              body: JSON.stringify({
                customer_id: customerId,
                boat_id: boatId,
                title: form.title,
                scope: form.scope,
                status_id: Number(form.status_id),
                scheduled_date: form.scheduled_date,
                due_date: form.due_date,
                notes: form.notes,
                location: form.location || (creatingCustomer ? newCustomer.boat_location || newCustomer.address : boats.find((boat) => String(boat.id) === form.boat_id)?.location) || "",
                yard_id: form.yard_id ? Number(form.yard_id) : null,
              }),
            });
            router.push(`/work-orders/${created.id}`);
          } catch (err) {
            setError(err instanceof Error ? err.message : "Could not create work order");
          }
        }}
      >
        {error ? <p style={{ color: "var(--danger)" }}>{error}</p> : null}
        <SearchableCombobox
          label="Customer"
          required
          value={form.customer_id}
          placeholder="Select customer"
          emptyMessage="No customers match that search."
          options={[
            { value: "", label: "Select customer", pinned: true },
            { value: NEW_CUSTOMER, label: "New customer", pinned: true },
            ...customers.map((customer) => ({
              value: String(customer.id),
              key: `customer-${customer.id}`,
              label: customer.name,
              description: [customer.boat_name, customer.phone].filter(Boolean).join(" · ") || undefined,
              keywords: [customer.email, customer.phone, customer.address, customer.boat_name],
            })),
          ]}
          onChange={(customer_id) => setForm({ ...form, customer_id, boat_id: "", location: "", yard_id: "" })}
        />
        {creatingCustomer ? (
          <>
            <div className="field"><label>Customer name</label><input required value={newCustomer.name} onChange={(e) => setNewCustomer({ ...newCustomer, name: e.target.value })} /></div>
            <div className="field"><label>Email</label><input type="email" value={newCustomer.email} onChange={(e) => setNewCustomer({ ...newCustomer, email: e.target.value })} /></div>
            <div className="field"><label>Phone</label><input value={newCustomer.phone} onChange={(e) => setNewCustomer({ ...newCustomer, phone: e.target.value })} /></div>
            <div className="field"><label>Customer address</label><input value={newCustomer.address} onChange={(e) => setNewCustomer({ ...newCustomer, address: e.target.value })} /></div>
            <div className="field"><label>Boat name</label><input value={newCustomer.boat_name} onChange={(e) => setNewCustomer({ ...newCustomer, boat_name: e.target.value })} /></div>
            <div className="field"><label>Boat type</label><input value={newCustomer.boat_type} onChange={(e) => setNewCustomer({ ...newCustomer, boat_type: e.target.value })} /></div>
            <BoatLocationField yards={yards} value={newCustomer.boat_location} onChange={(boat_location) => setNewCustomer({ ...newCustomer, boat_location })} />
            <div className="field"><label>Customer notes</label><textarea value={newCustomer.notes} onChange={(e) => setNewCustomer({ ...newCustomer, notes: e.target.value })} /></div>
          </>
        ) : (
          <SearchableCombobox
            label="Boat"
            value={form.boat_id}
            placeholder="No boat selected"
            emptyMessage="No boats match that search."
            options={[
              { value: "", label: "No boat selected", pinned: true },
              ...boats.map((item) => ({
                value: String(item.id),
                key: `boat-${item.id}`,
                label: item.name,
                description: [item.type, item.location].filter(Boolean).join(" · ") || undefined,
                keywords: [item.type, item.location, item.notes],
              })),
            ]}
            onChange={(boat_id) => setForm({ ...form, boat_id })}
          />
        )}
        <JobLocationField
          key={form.customer_id || "none"}
          yards={yards}
          location={form.location}
          yardId={form.yard_id ? Number(form.yard_id) : null}
          customerAddress={creatingCustomer ? newCustomer.address : customerAddress}
          boatLocation={creatingCustomer ? newCustomer.boat_location : boats.find((boat) => String(boat.id) === form.boat_id)?.location}
          onChange={({ location, yard_id }) => setForm({ ...form, location, yard_id: yard_id ? String(yard_id) : "" })}
        />
        <div className="field"><label>Title</label><input required value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} /></div>
        <div className="field"><label>Scope of work</label><textarea value={form.scope} onChange={(e) => setForm({ ...form, scope: e.target.value })} /></div>
        <SearchableCombobox
          label="Status"
          value={form.status_id}
          placeholder="Select status"
          emptyMessage="No statuses match that search."
          options={statuses.map((status) => ({
            value: String(status.id),
            key: `status-${status.id}`,
            label: status.name,
          }))}
          onChange={(status_id) => setForm({ ...form, status_id })}
        />
        <div className="field"><label>Scheduled date</label><input type="date" value={form.scheduled_date} onChange={(e) => setForm({ ...form, scheduled_date: e.target.value })} /></div>
        <div className="field"><label>Due date</label><input type="date" value={form.due_date} onChange={(e) => setForm({ ...form, due_date: e.target.value })} /></div>
        <div className="field"><label>Notes</label><textarea value={form.notes} onChange={(e) => setForm({ ...form, notes: e.target.value })} /></div>
        <button className="btn gold" type="submit">Create work order</button>
      </form>
    </>
  );
}

export default function NewWorkOrderPage() {
  return (
    <Suspense fallback={<p>Loading…</p>}>
      <NewWorkOrderForm />
    </Suspense>
  );
}
