"use client";

import { useEffect, useRef, useState } from "react";
import { api } from "@/lib/client";
import { money } from "@/lib/format";
import type { CatalogItem } from "@/lib/types";

export function PartSearch({
  value,
  onChange,
  onPick,
  onBlur,
  placeholder = "Type a part # or part name",
}: {
  value: string;
  onChange: (value: string) => void;
  onPick: (item: CatalogItem) => void;
  onBlur?: (value: string) => void;
  placeholder?: string;
}) {
  const [hits, setHits] = useState<CatalogItem[]>([]);
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(false);
  const skipSearch = useRef(false);
  const skipBlur = useRef(false);

  useEffect(() => {
    if (!active) return;
    if (skipSearch.current) {
      skipSearch.current = false;
      return;
    }
    if (!value.trim()) {
      setHits([]);
      setOpen(false);
      return;
    }
    const handle = window.setTimeout(() => {
      api<{ items: CatalogItem[] }>(`/api/catalog/items?q=${encodeURIComponent(value.trim())}`)
        .then((data) => {
          setHits(data.items.slice(0, 8));
          setOpen(true);
        })
        .catch(() => setHits([]));
    }, 180);
    return () => window.clearTimeout(handle);
  }, [value, active]);

  return (
    <div className="part-search">
      <input
        value={value}
        placeholder={placeholder}
        onChange={(e) => onChange(e.target.value)}
        onFocus={() => {
          setActive(true);
          if (hits.length) setOpen(true);
        }}
        onBlur={() => {
          window.setTimeout(() => {
            setOpen(false);
            setActive(false);
          }, 150);
          if (skipBlur.current) {
            skipBlur.current = false;
            return;
          }
          onBlur?.(value);
        }}
      />
      {open && hits.length > 0 ? (
        <div className="part-suggest">
          {hits.map((item) => (
            <button
              key={item.id}
              type="button"
              onMouseDown={(e) => e.preventDefault()}
              onClick={() => {
                skipSearch.current = true;
                skipBlur.current = true;
                onPick(item);
                setOpen(false);
                setHits([]);
              }}
            >
              <strong>{item.part_number || "No part #"}</strong> {item.description}
              <div className="muted">
                {item.distributor} · {money(item.sell_price ?? item.list_price ?? item.cost ?? 0)}
              </div>
            </button>
          ))}
        </div>
      ) : null}
    </div>
  );
}
