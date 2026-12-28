"use client";

import { useRouter } from "next/navigation";
import type { KeyboardEvent, MouseEvent, ReactNode } from "react";

export function ClickableTableRow({
  href,
  selecting = false,
  selected = false,
  onToggle,
  children,
}: {
  href: string;
  selecting?: boolean;
  selected?: boolean;
  onToggle?: () => void;
  children: ReactNode;
}) {
  const router = useRouter();

  function activate() {
    if (selecting) onToggle?.();
    else router.push(href);
  }

  function onClick(event: MouseEvent<HTMLTableRowElement>) {
    const target = event.target as HTMLElement;
    if (target.closest("a, button, input, select, textarea, label")) return;
    activate();
  }

  function onKeyDown(event: KeyboardEvent<HTMLTableRowElement>) {
    if (event.key !== "Enter" && event.key !== " ") return;
    const target = event.target as HTMLElement;
    if (target !== event.currentTarget && target.closest("a, button, input, select, textarea, label")) return;
    event.preventDefault();
    activate();
  }

  return (
    <tr
      className={`click-row ${selected ? "selected" : ""}`}
      tabIndex={0}
      aria-selected={selecting ? selected : undefined}
      onClick={onClick}
      onKeyDown={onKeyDown}
    >
      {selecting ? (
        <td className="select-cell">
          <label className="select-check">
            <input
              type="checkbox"
              checked={selected}
              onChange={() => onToggle?.()}
              aria-label="Select row"
            />
          </label>
        </td>
      ) : null}
      {children}
    </tr>
  );
}
