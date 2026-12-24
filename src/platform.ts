type Platform = "ios" | "android" | "desktop";

function detect(): Platform {
  const ua = navigator.userAgent;
  if (/Android/i.test(ua)) return "android";
  if (/iPhone|iPad|iPod/.test(ua) || (/Macintosh/.test(ua) && navigator.maxTouchPoints > 1)) return "ios";
  return "desktop";
}

export const platform: Platform = (() => {
  try {
    const forced = new URLSearchParams(location.search).get("piattaforma");
    if (forced === "ios" || forced === "android" || forced === "desktop") return forced;
  } catch {}
  return detect();
})();

export const isAndroid = platform === "android";

export const standalone =
  (typeof matchMedia !== "undefined" && matchMedia("(display-mode: standalone)").matches) ||
  (navigator as Navigator & { standalone?: boolean }).standalone === true;

function applyIcons() {
  const dark = typeof matchMedia !== "undefined" && matchMedia("(prefers-color-scheme: dark)").matches;
  let theme = dark ? "dark" : "light";
  try {
    if (standalone) theme = localStorage.getItem("ees.icona") ?? theme;
    else localStorage.setItem("ees.icona", theme);
  } catch {}
  const suffix = theme === "light" ? "-light" : "";
  document.querySelector('link[rel="apple-touch-icon"]')?.setAttribute("href", `./apple-touch-icon${suffix}.png?v=4`);
  document.querySelector('link[rel="manifest"]')?.setAttribute("href", `./manifest${suffix}.webmanifest`);
}

export function applyPlatform() {
  applyIcons();
  watchKeyboard();
  if (!standalone && typeof matchMedia !== "undefined") matchMedia("(prefers-color-scheme: dark)").addEventListener("change", applyIcons);
  document.documentElement.dataset.platform = platform;
  document.documentElement.dataset.display = standalone ? "app" : "browser";
  if (platform !== "android") return;
  const colors: Record<string, string> = { light: "#f4f9f4", dark: "#101512" };
  document.querySelectorAll<HTMLMetaElement>('meta[name="theme-color"]').forEach((m) => {
    m.content = (m.media ?? "").includes("dark") ? colors.dark! : colors.light!;
  });
}

export function haptic(ms = 8) {
  if (isAndroid && "vibrate" in navigator) {
    try {
      navigator.vibrate(ms);
    } catch {}
  }
}

export function nudgeLayout() {
  const root = document.documentElement;
  requestAnimationFrame(() => {
    const y = window.scrollY;
    root.style.minHeight = "calc(100% + 1px)";
    window.scrollTo(0, y > 0 ? y - 1 : 1);
    requestAnimationFrame(() => {
      root.style.minHeight = "";
      window.scrollTo(0, y);
    });
  });
}

export function watchKeyboard() {
  if (platform !== "ios" || !standalone) return;
  let timer = 0;
  const settle = () => {
    window.clearTimeout(timer);
    timer = window.setTimeout(() => {
      const el = document.activeElement;
      if (el && (el.tagName === "INPUT" || el.tagName === "TEXTAREA")) return;
      nudgeLayout();
    }, 250);
  };
  document.addEventListener("focusout", settle);
  window.visualViewport?.addEventListener("resize", settle);
}
