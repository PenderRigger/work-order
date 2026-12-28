"use client";

import { useEffect, useMemo, useState } from "react";

export function useListSelection(ids: number[]) {
  const [selecting, setSelecting] = useState(false);
  const [selected, setSelected] = useState<number[]>([]);
  const idKey = ids.join(",");

  useEffect(() => {
    const allowed = new Set(idKey ? idKey.split(",").map(Number) : []);
    setSelected((current) => current.filter((id) => allowed.has(id)));
  }, [idKey]);

  const selectedSet = useMemo(() => new Set(selected), [selected]);

  function start() {
    setSelecting(true);
  }

  function cancel() {
    setSelecting(false);
    setSelected([]);
  }

  function toggle(id: number) {
    setSelected((current) => (current.includes(id) ? current.filter((item) => item !== id) : [...current, id]));
  }

  function toggleAll() {
    setSelected((current) => (current.length === ids.length ? [] : [...ids]));
  }

  return {
    selecting,
    selected,
    selectedSet,
    start,
    cancel,
    toggle,
    toggleAll,
  };
}
