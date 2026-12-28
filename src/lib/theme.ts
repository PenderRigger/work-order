export const THEME_KEY = "pss-theme";
export const THEME_EVENT = "pss-theme-change";

export type ThemeName = "light" | "dark";

export function readStoredTheme(): ThemeName {
  if (typeof window === "undefined") return "light";
  try {
    return window.localStorage.getItem(THEME_KEY) === "dark" ? "dark" : "light";
  } catch {
    return "light";
  }
}

export function readActiveTheme(): ThemeName {
  if (typeof document === "undefined") return "light";
  const applied = document.documentElement.getAttribute("data-theme");
  if (applied === "dark" || applied === "light") return applied;
  return readStoredTheme();
}

export function applyTheme(theme: ThemeName) {
  document.documentElement.setAttribute("data-theme", theme);
  try {
    window.localStorage.setItem(THEME_KEY, theme);
  } catch {
    /* private mode can block storage */
  }
  window.dispatchEvent(new Event(THEME_EVENT));
}

export function syncThemeFromStorage() {
  const theme = readStoredTheme();
  document.documentElement.setAttribute("data-theme", theme);
  window.dispatchEvent(new Event(THEME_EVENT));
}
