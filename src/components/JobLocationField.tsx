"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { SearchableCombobox, type SearchableOption } from "@/components/SearchableCombobox";
import { customerAddressPrefill, yardKindLabel, yardLocationText } from "@/lib/yards";
import type { Yard } from "@/lib/types";

const CUSTOMER_ADDRESS = "__customer_address__";
const SAVED_LOCATION = "__saved_location__";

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
  const [customerAddressMode, setCustomerAddressMode] = useState(false);
  const editedRef = useRef(false);
  const lastPrefillRef = useRef("");
  const onChangeRef = useRef(onChange);
  onChangeRef.current = onChange;

  useEffect(() => {
    if (selectedYard) setCustomerAddressMode(false);
  }, [selectedYard]);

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

  const options = useMemo<SearchableOption[]>(() => {
    const rows: SearchableOption[] = [
      {
        value: CUSTOMER_ADDRESS,
        label: "Add customer address",
        description: "Keep a street address on this job only",
        pinned: true,
      },
    ];
    if (unmatchedSaved && !customerAddressMode) {
      rows.push({
        value: SAVED_LOCATION,
        label: `Saved location: ${savedText}`,
        pinned: true,
      });
    }
    for (const yard of yards) {
      rows.push({
        value: String(yard.id),
        key: `yard-${yard.id}`,
        label: yard.name,
        description: [yardKindLabel(yard.kind), yard.address].filter(Boolean).join(" · "),
        keywords: [yard.address, yardLocationText(yard), yardKindLabel(yard.kind), yard.phone],
      });
    }
    return rows;
  }, [customerAddressMode, savedText, unmatchedSaved, yards]);

  const value = customerAddressMode
    ? CUSTOMER_ADDRESS
    : selectedYard
      ? String(selectedYard.id)
      : unmatchedSaved
        ? SAVED_LOCATION
        : "";

  const selectedLabel = customerAddressMode
    ? "Add customer address"
    : selectedYard
      ? `${selectedYard.name} · ${yardKindLabel(selectedYard.kind)}`
      : unmatchedSaved
        ? `Saved location: ${savedText}`
        : "";

  return (
    <div className="field job-location-field">
      <label htmlFor="job-location">Job location</label>
      <SearchableCombobox
        id="job-location"
        ariaLabel="Job location"
        value={value}
        selectedLabel={selectedLabel}
        placeholder="Select a yard, marina, or customer address"
        emptyMessage="No saved yards match that search."
        options={options}
        onChange={(next) => {
          if (next === CUSTOMER_ADDRESS) {
            const prefill = customerAddressPrefill(customerAddress, boatLocation) || savedText;
            editedRef.current = false;
            lastPrefillRef.current = prefill;
            setCustomerAddressMode(true);
            onChange({
              location: prefill,
              yard_id: null,
            });
            return;
          }
          if (next === SAVED_LOCATION) {
            setCustomerAddressMode(false);
            onChange({ location: savedText, yard_id: null });
            return;
          }
          const yard = yards.find((item) => String(item.id) === next);
          if (!yard) return;
          setCustomerAddressMode(false);
          onChange({ location: yardLocationText(yard), yard_id: yard.id });
        }}
      />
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
