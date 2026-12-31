"use client";

import { useEffect, useMemo, useState } from "react";
import { SearchableCombobox, type SearchableOption } from "@/components/SearchableCombobox";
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

  useEffect(() => {
    if (yardsProp) {
      setYards(yardsProp);
      return;
    }
    api<Yard[]>("/api/yards").then(setYards).catch(() => setYards([]));
  }, [yardsProp]);

  const options = useMemo<SearchableOption[]>(
    () =>
      yards.map((yard) => ({
        value: yardLocationText(yard),
        key: `yard-${yard.id}`,
        label: yard.name,
        description: [yardKindLabel(yard.kind), yard.address].filter(Boolean).join(" · "),
        keywords: [yard.address, yardLocationText(yard), yardKindLabel(yard.kind), yard.phone],
      })),
    [yards]
  );

  return (
    <div className="boat-location-field">
      <SearchableCombobox
        id={id}
        label={label}
        ariaLabel={label}
        mode="suggest"
        value={value}
        onChange={onChange}
        options={options}
        placeholder="Start typing a yard, marina, or address"
        emptyMessage="No saved yards match. You can keep this address."
      />
    </div>
  );
}
