"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { customerAddressPrefill, yardKindLabel, yardLocationText } from "@/lib/yards";
import type { Yard } from "@/lib/types";

export function JobLocationField({
  yards,
  location,
  yardId,
  customerAddress,
  boatLocation,
  onChange,
}: {
  yards: Yard[];
  location: string;
  yardId: number | null;
  customerAddress?: string | null;
  boatLocation?: string | null;
  onChange: (next: { location: string; yard_id: number | null }) => void;
}) {
  const selectedYard = yardId ? yards.find((yard) => yard.id === yardId) ?? null : null;
  const savedText = (location || "").trim();
  const unmatchedSaved = Boolean(savedText) && !selectedYard;
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [customerAddressMode, setCustomerAddressMode] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);
  const editedRef = useRef(false);
  const lastPrefillRef = useRef("");
  const onChangeRef = useRef(onChange);
  onChangeRef.current = onChange;

  useEffect(() => {
    if (selectedYard) setCustomerAddressMode(false);
  }, [selectedYard]);

  useEffect(() => {
    function onDocClick(event: MouseEvent) {
      if (!rootRef.current?.contains(event.target as Node)) setOpen(false);
    }
    document.addEventListener("mousedown", onDocClick);
    return () => document.removeEventListener("mousedown", onDocClick);
  }, []);

  useEffect(() => {
    if (!customerAddressMode || editedRef.current) return;
    const prefill = customerAddressPrefill(customerAddress, boatLocation);
    if (!prefill) return;
    const current = (location || "").trim();
    if (current === prefill) {
      lastPrefillRef.current = prefill;
      return;
    }
    if (!current || current === lastPrefillRef.current || current === (boatLocation || "").trim()) {
      lastPrefillRef.current = prefill;
      onChangeRef.current({ location: prefill, yard_id: null });
    }
  }, [boatLocation, customerAddress, customerAddressMode, location]);

  const filteredYards = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return yards;
    return yards.filter((yard) =>
      [yard.name, yard.address, yardLocationText(yard), yardKindLabel(yard.kind)]
        .filter(Boolean)
        .some((part) => String(part).toLowerCase().includes(q))
    );
  }, [query, yards]);

  const buttonLabel = customerAddressMode
    ? "Add customer address"
    : selectedYard
      ? `${selectedYard.name} · ${yardKindLabel(selectedYard.kind)}`
      : unmatchedSaved
        ? `Saved location: ${savedText}`
        : "Select a yard, marina, or customer address";

  return (
    <div className="field job-location-field" ref={rootRef}>
      <label>Job location</label>
      <button
        className="job-location-toggle"
        type="button"
        aria-label="Job location"
        aria-expanded={open}
        onClick={() => {
          setOpen((value) => !value);
          setQuery("");
        }}
      >
        {buttonLabel}
      </button>
      {open ? (
        <div className="job-location-menu" role="listbox" aria-label="Job location choices">
          <div className="job-location-search">
            <input
              aria-label="Search yards and marinas"
              placeholder="Type to find a yard or marina"
              value={query}
              autoFocus
              onChange={(e) => setQuery(e.target.value)}
            />
          </div>
          <button
            type="button"
            role="option"
            aria-selected={customerAddressMode}
            onClick={() => {
              const prefill = customerAddressPrefill(customerAddress, boatLocation) || savedText;
              editedRef.current = false;
              lastPrefillRef.current = prefill;
              setCustomerAddressMode(true);
              setOpen(false);
              onChange({
                location: prefill,
                yard_id: null,
              });
            }}
          >
            Add customer address
          </button>
          {unmatchedSaved && !customerAddressMode ? (
            <button
              type="button"
              role="option"
              aria-selected={!customerAddressMode && unmatchedSaved}
              onClick={() => {
                setCustomerAddressMode(false);
                setOpen(false);
                onChange({ location: savedText, yard_id: null });
              }}
            >
              Saved location: {savedText}
            </button>
          ) : null}
          {filteredYards.map((yard) => (
            <button
              key={yard.id}
              type="button"
              role="option"
              aria-selected={selectedYard?.id === yard.id}
              onClick={() => {
                setCustomerAddressMode(false);
                setOpen(false);
                onChange({ location: yardLocationText(yard), yard_id: yard.id });
              }}
            >
              <strong>{yard.name}</strong>
              <span className="muted"> · {yardKindLabel(yard.kind)}</span>
              {yard.address ? <div className="muted">{yard.address}</div> : null}
            </button>
          ))}
          {query.trim() && filteredYards.length === 0 ? (
            <div className="muted" style={{ padding: "10px 12px" }}>No saved yards match that search.</div>
          ) : null}
        </div>
      ) : null}
      {customerAddressMode || unmatchedSaved ? (
        <input
          aria-label="Customer address"
          value={location}
          placeholder="Customer street address"
          onChange={(e) => {
            editedRef.current = true;
            setCustomerAddressMode(true);
            onChange({ location: e.target.value, yard_id: null });
          }}
        />
      ) : selectedYard?.address ? (
        <p className="muted" style={{ margin: "6px 0 0" }}>{selectedYard.address}</p>
      ) : savedText && selectedYard ? (
        <p className="muted" style={{ margin: "6px 0 0" }}>{savedText}</p>
      ) : null}
    </div>
  );
}
