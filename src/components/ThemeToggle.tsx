"use client";

import { useEffect, useState } from "react";
import { applyTheme, readActiveTheme, THEME_EVENT, type ThemeName } from "@/lib/theme";

export function ThemeToggle({ compact = false }: { compact?: boolean }) {
  const [theme, setTheme] = useState<ThemeName>("light");

  useEffect(() => {
    function sync() {
      setTheme(readActiveTheme());
    }
    sync();
    window.addEventListener(THEME_EVENT, sync);
    window.addEventListener("storage", sync);
    return () => {
      window.removeEventListener(THEME_EVENT, sync);
      window.removeEventListener("storage", sync);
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
