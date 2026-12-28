"use client";

import { useEffect, useState } from "react";
import { applyTheme, readActiveTheme, syncThemeFromStorage, THEME_EVENT, THEME_KEY, type ThemeName } from "@/lib/theme";

export function ThemeToggle({ compact = false }: { compact?: boolean }) {
  const [theme, setTheme] = useState<ThemeName>("light");

  useEffect(() => {
    function sync() {
      setTheme(readActiveTheme());
    }
    function onStorage(event: StorageEvent) {
      if (event.storageArea && event.storageArea !== window.localStorage) return;
      if (event.key !== null && event.key !== THEME_KEY) return;
      syncThemeFromStorage();
    }
    sync();
    window.addEventListener(THEME_EVENT, sync);
    window.addEventListener("storage", onStorage);
    return () => {
      window.removeEventListener(THEME_EVENT, sync);
      window.removeEventListener("storage", onStorage);
    };
  }, []);

  function toggle() {
    applyTheme(readActiveTheme() === "dark" ? "light" : "dark");
  }

  return (
    <button
      className={`btn ghost theme-toggle ${compact ? "small" : ""}`}
      type="button"
      onClick={toggle}
      aria-pressed={theme === "dark"}
      aria-label={theme === "dark" ? "Switch to light mode" : "Switch to dark mode"}
    >
      {theme === "dark" ? "Light mode" : "Dark mode"}
    </button>
  );
}
