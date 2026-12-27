export const PALETTES = [
  { id: "salvia", name: "Salvia", light: "#b9d9c6", dark: "#b9d7c7" },
  { id: "cielo", name: "Cielo", light: "#bcd3ea", dark: "#bccfe4" },
  { id: "lavanda", name: "Lavanda", light: "#cec4ea", dark: "#cdc4e6" },
  { id: "amaranto", name: "Amaranto", light: "#d6a3a9", dark: "#cf9fa5" },
  { id: "pesca", name: "Pesca", light: "#f1cbb0", dark: "#e9cab4" },
  { id: "burro", name: "Burro", light: "#ebdca5", dark: "#e0d5a8" },
  { id: "grigio", name: "Grigio", light: "#d0d3d6", dark: "#cfd2d5" },
] as const;

export type PaletteId = (typeof PALETTES)[number]["id"];
const KEY = "ees.colore";

export function loadPalette(): PaletteId {
  try {
    const raw = localStorage.getItem(KEY);
    const v = raw === "cipria" ? "amaranto" : raw;
    if (PALETTES.some((p) => p.id === v)) return v as PaletteId;
  } catch {}
  return "salvia";
}

export function applyPalette(id: PaletteId = loadPalette()) {
  document.documentElement.dataset.colore = id;
}

export function savePalette(id: PaletteId) {
  try { localStorage.setItem(KEY, id); } catch {}
  applyPalette(id);
}

export const THEMES = [
  { id: "auto", name: "Automatico" },
  { id: "chiaro", name: "Chiaro" },
  { id: "scuro", name: "Scuro" },
] as const;

export type ThemeId = (typeof THEMES)[number]["id"];
const THEME_KEY = "ees.tema";

export function loadTheme(): ThemeId {
  try {
    const v = localStorage.getItem(THEME_KEY);
    if (THEMES.some((t) => t.id === v)) return v as ThemeId;
  } catch {}
  return "auto";
}

function systemDark() {
  return typeof matchMedia !== "undefined" && matchMedia("(prefers-color-scheme: dark)").matches;
}

function paintThemeColor(id: ThemeId) {
  const dark = id === "scuro" || (id === "auto" && systemDark());
  document.querySelectorAll<HTMLMetaElement>('meta[name="theme-color"]').forEach((m) => {
    if (id === "auto") m.content = m.media.includes("dark") ? "#121313" : "#f4f4f1";
    else m.content = dark ? "#121313" : "#f4f4f1";
  });
}

export function applyTheme(id: ThemeId = loadTheme()) {
  const root = document.documentElement;
  if (id === "auto") {
    delete root.dataset.tema;
    root.style.colorScheme = "";
  } else {
    root.dataset.tema = id;
    root.style.colorScheme = id === "scuro" ? "dark" : "light";
  }
  paintThemeColor(id);
}

export function saveTheme(id: ThemeId, after?: () => void) {
  try {
    if (id === "auto") localStorage.removeItem(THEME_KEY);
    else localStorage.setItem(THEME_KEY, id);
  } catch {}
  applyTheme(id);
  after?.();
}

const SYNC_KEY = "ees.aspetto";

function localPrefsAt(): number {
  try { return Number(localStorage.getItem(SYNC_KEY)) || 0; } catch { return 0; }
}

export function markPrefs(at: number) {
  try { localStorage.setItem(SYNC_KEY, String(at)); } catch {}
}

export function adoptPrefs(p: { colore: string; tema: string; updatedAt: number }) {
  if (p.updatedAt <= localPrefsAt()) return false;
  if (PALETTES.some((x) => x.id === p.colore)) savePalette(p.colore as PaletteId);
  if (THEMES.some((x) => x.id === p.tema)) saveTheme(p.tema as ThemeId);
  markPrefs(p.updatedAt);
  return true;
}
