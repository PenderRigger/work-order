"use client";

import {
  useEffect,
  useId,
  useMemo,
  useRef,
  useState,
  type CSSProperties,
  type KeyboardEvent,
} from "react";
import { createPortal } from "react-dom";

export type SearchableOption = {
  value: string;
  label: string;
  description?: string;
  keywords?: Array<string | null | undefined>;
  pinned?: boolean;
  key?: string;
};

function optionText(option: SearchableOption) {
  return [option.label, option.description, ...(option.keywords || [])]
    .filter(Boolean)
    .join(" ")
    .toLowerCase();
}

export function optionMatches(option: SearchableOption, query: string) {
  const q = query.trim().toLowerCase();
  if (!q) return true;
  return optionText(option).includes(q);
}

export function SearchableCombobox({
  id,
  label,
  ariaLabel,
  value,
  onChange,
  options,
  placeholder = "Type to search",
  emptyMessage = "No matches.",
  disabled = false,
  required = false,
  mode = "select",
  selectedLabel,
  className,
  inputClassName,
}: {
  id?: string;
  label?: string;
  ariaLabel?: string;
  value: string;
  onChange: (value: string) => void;
  options: SearchableOption[];
  placeholder?: string;
  emptyMessage?: string;
  disabled?: boolean;
  required?: boolean;
  mode?: "select" | "suggest";
  selectedLabel?: string;
  className?: string;
  inputClassName?: string;
}) {
  const reactId = useId();
  const inputId = id || `combobox-${reactId}`;
  const listId = `${inputId}-list`;
  const rootRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const listRef = useRef<HTMLDivElement>(null);
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [activeIndex, setActiveIndex] = useState(0);
  const [menuStyle, setMenuStyle] = useState<CSSProperties>({});
  const [mounted, setMounted] = useState(false);
  const skipOpenRef = useRef(false);
  const keyboardMovedRef = useRef(false);
  const optionsRef = useRef(options);
  optionsRef.current = options;

  const selected = options.find((option) => option.value === value) || null;
  const closedLabel = selectedLabel ?? selected?.label ?? (mode === "suggest" ? value : "");
  const filterQuery = mode === "suggest" ? value : query;

  const optionsKey = options.map((option) => `${option.value}:${option.label}`).join("|");
  const visible = useMemo(() => {
    const pinned = options.filter((option) => option.pinned);
    const rest = options.filter((option) => !option.pinned && optionMatches(option, filterQuery));
    return [...pinned, ...rest];
  }, [filterQuery, options]);

  useEffect(() => {
    setMounted(true);
  }, []);

  useEffect(() => {
    if (!open) return;
    const currentOptions = optionsRef.current;
    const pinned = currentOptions.filter((option) => option.pinned);
    const rest = currentOptions.filter((option) => !option.pinned && optionMatches(option, filterQuery));
    const rows = [...pinned, ...rest];
    keyboardMovedRef.current = false;
    if (rows.length === 0) {
      setActiveIndex(-1);
      return;
    }
    if (mode === "suggest") {
      setActiveIndex(-1);
      return;
    }
    if (filterQuery.trim()) {
      const firstMatch = rows.findIndex((option) => !option.pinned);
      setActiveIndex(firstMatch);
      return;
    }
    const selectedIndex = rows.findIndex((option) => option.value === value);
    setActiveIndex(selectedIndex >= 0 ? selectedIndex : 0);
  }, [filterQuery, mode, open, optionsKey, value]);

  useEffect(() => {
    if (!open || activeIndex < 0) return;
    const active = listRef.current?.querySelector<HTMLElement>(`[data-index="${activeIndex}"]`);
    active?.scrollIntoView({ block: "nearest" });
  }, [activeIndex, open, filterQuery, visible.length]);

  function placeMenu() {
    const input = inputRef.current;
    if (!input) return;
    const rect = input.getBoundingClientRect();
    const gap = 4;
    const maxHeight = Math.min(280, Math.max(160, window.innerHeight - 24));
    const spaceBelow = window.innerHeight - rect.bottom - gap;
    const spaceAbove = rect.top - gap;
    const openUp = spaceBelow < 140 && spaceAbove > spaceBelow;
    const height = Math.min(maxHeight, openUp ? spaceAbove : spaceBelow);
    setMenuStyle({
      position: "fixed",
      left: Math.max(8, rect.left),
      width: Math.min(rect.width, window.innerWidth - 16),
      maxHeight: Math.max(120, height),
      zIndex: 80,
      ...(openUp
        ? { bottom: window.innerHeight - rect.top + gap, top: "auto" }
        : { top: rect.bottom + gap, bottom: "auto" }),
    });
  }

  useEffect(() => {
    if (!open) return;
    placeMenu();
    function onReposition() {
      placeMenu();
    }
    window.addEventListener("resize", onReposition);
    window.addEventListener("scroll", onReposition, true);
    return () => {
      window.removeEventListener("resize", onReposition);
      window.removeEventListener("scroll", onReposition, true);
    };
  }, [open, visible.length]);

  useEffect(() => {
    if (!open) return;
    function onPointerDown(event: PointerEvent) {
      const target = event.target as Node;
      if (rootRef.current?.contains(target) || listRef.current?.contains(target)) return;
      close(false);
    }
    document.addEventListener("pointerdown", onPointerDown);
    return () => document.removeEventListener("pointerdown", onPointerDown);
  }, [open]);

  function close(restoreFocus: boolean) {
    skipOpenRef.current = restoreFocus;
    setOpen(false);
    setQuery("");
    if (restoreFocus) inputRef.current?.focus();
    window.setTimeout(() => {
      skipOpenRef.current = false;
    }, 50);
  }

  function openMenu() {
    if (disabled) return;
    skipOpenRef.current = false;
    if (open) {
      window.requestAnimationFrame(() => placeMenu());
      return;
    }
    keyboardMovedRef.current = false;
    setOpen(true);
    if (mode === "select") setQuery("");
    window.requestAnimationFrame(() => placeMenu());
  }

  function choose(option: SearchableOption) {
    if (option.value !== value) onChange(option.value);
    close(true);
  }

  function onKeyDown(event: KeyboardEvent<HTMLInputElement>) {
    if (disabled) return;
    if (
      mode === "select" &&
      !open &&
      event.key.length === 1 &&
      !event.metaKey &&
      !event.ctrlKey &&
      !event.altKey
    ) {
      event.preventDefault();
      setOpen(true);
      setQuery(event.key);
      window.requestAnimationFrame(() => placeMenu());
      return;
    }
    if (event.key === "ArrowDown") {
      event.preventDefault();
      if (!open) {
        openMenu();
        return;
      }
      keyboardMovedRef.current = true;
      setActiveIndex((current) => {
        if (!visible.length) return -1;
        if (current < 0) return 0;
        return (current + 1) % visible.length;
      });
      return;
    }
    if (event.key === "ArrowUp") {
      event.preventDefault();
      if (!open) {
        openMenu();
        return;
      }
      keyboardMovedRef.current = true;
      setActiveIndex((current) => {
        if (!visible.length) return -1;
        if (current < 0) return visible.length - 1;
        return (current - 1 + visible.length) % visible.length;
      });
      return;
    }
    if (event.key === "Enter") {
      if (!open) return;
      if (mode === "suggest" && (!keyboardMovedRef.current || activeIndex < 0)) {
        close(false);
        return;
      }
      event.preventDefault();
      const option = activeIndex >= 0 ? visible[activeIndex] : undefined;
      if (option) choose(option);
      return;
    }
    if (event.key === "Escape") {
      if (!open) return;
      event.preventDefault();
      close(true);
      return;
    }
    if (event.key === "Tab") {
      if (open) close(false);
    }
  }

  const inputValue = mode === "suggest" ? value : open ? query : closedLabel;
  const showPlaceholder = mode === "suggest" ? placeholder : open ? closedLabel || placeholder : placeholder;

  const field = (
    <div className={`search-combobox ${className || ""}`.trim()} ref={rootRef}>
      <input
        ref={inputRef}
        id={inputId}
        className={inputClassName}
        role="combobox"
        aria-label={label ? undefined : ariaLabel}
        aria-expanded={open}
        aria-controls={listId}
        aria-autocomplete="list"
        aria-activedescendant={open && activeIndex >= 0 && visible[activeIndex] ? `${listId}-${activeIndex}` : undefined}
        aria-required={required || undefined}
        autoComplete="off"
        autoCorrect="off"
        spellCheck={false}
        disabled={disabled}
        placeholder={showPlaceholder}
        value={inputValue}
        onFocus={() => {
          if (skipOpenRef.current) {
            skipOpenRef.current = false;
            return;
          }
          openMenu();
        }}
        onClick={() => openMenu()}
        onChange={(event) => {
          const next = event.target.value;
          if (mode === "suggest") {
            onChange(next);
            setOpen(true);
            return;
          }
          setQuery(next);
          setOpen(true);
        }}
        onKeyDown={onKeyDown}
      />
      {required ? (
        <input
          className="search-combobox-required"
          tabIndex={-1}
          aria-hidden="true"
          required
          value={value}
          onChange={() => undefined}
          onInvalid={(event) => {
            event.preventDefault();
            inputRef.current?.focus();
            openMenu();
          }}
        />
      ) : null}
      {mounted && open
        ? createPortal(
            <div
              ref={listRef}
              id={listId}
              className="search-combobox-menu"
              role="listbox"
              aria-label={`${ariaLabel || label || "Choices"} choices`}
              style={menuStyle}
            >
              {visible.map((option, index) => (
                <button
                  key={option.key || `${option.value}-${option.label}`}
                  id={`${listId}-${index}`}
                  type="button"
                  role="option"
                  data-index={index}
                  aria-selected={option.value === value}
                  className={index === activeIndex ? "active" : undefined}
                  onPointerDown={(event) => event.preventDefault()}
                  onMouseEnter={() => setActiveIndex(index)}
                  onClick={() => choose(option)}
                >
                  <strong>{option.label}</strong>
                  {option.description ? <div className="muted">{option.description}</div> : null}
                </button>
              ))}
              {Boolean(filterQuery.trim()) && visible.filter((option) => !option.pinned).length === 0 ? (
                <div className="search-combobox-empty muted">{emptyMessage}</div>
              ) : null}
            </div>,
            document.body
          )
        : null}
    </div>
  );

  if (!label) return field;
  return (
    <div className="field">
      <label htmlFor={inputId}>{label}</label>
      {field}
    </div>
  );
}
