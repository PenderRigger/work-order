"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";

export function ListSelectBar({
  selecting,
  selectedCount,
  totalCount,
  onStart,
  onCancel,
  onToggleAll,
  children,
}: {
  selecting: boolean;
  selectedCount: number;
  totalCount: number;
  onStart: () => void;
  onCancel: () => void;
  onToggleAll: () => void;
  children: ReactNode;
}) {
  const [menuOpen, setMenuOpen] = useState(false);
  const menuRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!selecting) setMenuOpen(false);
  }, [selecting]);

  useEffect(() => {
    if (!menuOpen) return;
    function onPointer(event: MouseEvent) {
      const target = event.target as Node;
      if (menuRef.current?.contains(target)) return;
      if (target instanceof Element && target.closest(".search-combobox-menu")) return;
      setMenuOpen(false);
    }
    window.addEventListener("mousedown", onPointer);
    return () => window.removeEventListener("mousedown", onPointer);
  }, [menuOpen]);

  if (!selecting) {
    return (
      <div className="list-select-bar">
        <button className="btn ghost" type="button" onClick={onStart} disabled={totalCount === 0}>
          Select
        </button>
      </div>
    );
  }

  const allSelected = totalCount > 0 && selectedCount === totalCount;

  return (
    <div className="list-select-bar active">
      <div className="list-select-summary">
        <strong>{selectedCount} selected</strong>
        <button className="btn ghost list-select-all" type="button" onClick={onToggleAll}>
          {allSelected ? "Clear" : "Select all"}
        </button>
        <button className="btn ghost" type="button" onClick={onCancel}>
          Done
        </button>
      </div>
      <div className="list-select-actions">{children}</div>
      <div className="list-select-menu" ref={menuRef}>
        <button
          className="btn gold"
          type="button"
          aria-expanded={menuOpen}
          aria-haspopup="menu"
          onClick={() => setMenuOpen((value) => !value)}
        >
          Options
        </button>
        {menuOpen ? (
          <div className="list-select-dropdown" role="menu">
            <button className="btn ghost" type="button" onClick={onToggleAll}>
              {allSelected ? "Clear selection" : "Select all"}
            </button>
            {children}
          </div>
        ) : null}
      </div>
    </div>
  );
}
