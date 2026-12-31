"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { api } from "@/lib/client";
import { yardKindLabel, yardLocationText } from "@/lib/yards";
import type { Yard } from "@/lib/types";

export function BoatLocationField({
  id,
  value,
  onChange,
  yards: yardsProp,
  label = "Boat location",
}: {
  id?: string;
  value: string;
  onChange: (value: string) => void;
  yards?: Yard[];
  label?: string;
}) {
  const [yards, setYards] = useState<Yard[]>(yardsProp || []);
  const [open, setOpen] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (yardsProp) {
      setYards(yardsProp);
      return;
    }
    api<Yard[]>("/api/yards").then(setYards).catch(() => setYards([]));
  }, [yardsProp]);

  useEffect(() => {
    function onDocClick(event: MouseEvent) {
      if (!rootRef.current?.contains(event.target as Node)) setOpen(false);
    }
    document.addEventListener("mousedown", onDocClick);
    return () => document.removeEventListener("mousedown", onDocClick);
  }, []);

  const matches = useMemo(() => {
    const q = value.trim().toLowerCase();
    const rows = !q
      ? yards
      : yards.filter((yard) =>
          [yard.name, yard.address, yardLocationText(yard), yardKindLabel(yard.kind)]
            .filter(Boolean)
            .some((part) => String(part).toLowerCase().includes(q))
        );
    return rows.slice(0, 12);
  }, [value, yards]);

  return (
    <div className="field boat-location-field" ref={rootRef}>
      <label htmlFor={id}>{label}</label>
      <input
        id={id}
        value={value}
        placeholder="Start typing a yard, marina, or address"
        autoComplete="off"
        onFocus={() => setOpen(true)}
        onChange={(e) => {
          onChange(e.target.value);
          setOpen(true);
        }}
      />
      {open && matches.length ? (
        <div className="job-location-menu" role="listbox" aria-label="Saved yards and marinas">
          {matches.map((yard) => (
            <button
              key={yard.id}
              type="button"
              role="option"
              aria-selected={value === yardLocationText(yard)}
              onClick={() => {
                onChange(yardLocationText(yard));
                setOpen(false);
              }}
            >
              <strong>{yard.name}</strong>
              <span className="muted"> · {yardKindLabel(yard.kind)}</span>
              {yard.address ? <div className="muted">{yard.address}</div> : null}
            </button>
          ))}
        </div>
      ) : null}
    </div>
  );
}
