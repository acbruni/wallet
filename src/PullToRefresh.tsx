import { useEffect, useRef, useState } from "react";
import { Check, CloudOff } from "lucide-react";
import { Coins } from "./Doodle";
import { haptic } from "./platform";

type Phase = "idle" | "updating" | "offline" | "latest";

const TRIGGER = 64;
const MAX = 110;
const EASE = "transform 0.4s cubic-bezier(0.3, 1.2, 0.5, 1), opacity 0.25s";

const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));

async function activateWaiting(): Promise<void> {
  try {
    const reg = await navigator.serviceWorker?.getRegistration();
    const sw = reg?.installing || reg?.waiting;
    if (!sw || sw.state === "activated") return;
    await Promise.race([
      new Promise<void>((done) => sw.addEventListener("statechange", () => { if (sw.state === "activated" || sw.state === "redundant") done(); })),
      wait(6000),
    ]);
  } catch {}
}

function freshLoad() {
  const url = new URL(location.href);
  url.searchParams.set("r", String(Date.now()));
  location.replace(url.toString());
}

async function hasNewVersion(): Promise<boolean> {
  let fresh = false;
  try {
    const reg = await navigator.serviceWorker?.getRegistration();
    if (reg) {
      await Promise.race([reg.update(), wait(3000)]);
      fresh = !!(reg.installing || reg.waiting);
    }
  } catch {}
  if (fresh) return true;
  try {
    const res = await Promise.race([fetch("./", { cache: "no-store" }), wait(4000).then(() => null)]);
    if (!res || !res.ok) return false;
    const html = await res.text();
    const next = html.match(/assets\/index-[\w-]+\.js/)?.[0];
    const current = document.querySelector<HTMLScriptElement>("script[type=module][src*='assets/index-']")?.src.match(/assets\/index-[\w-]+\.js/)?.[0];
    return !!next && !!current && next !== current;
  } catch {
    return false;
  }
}


export function PullToRefresh({ onSync }: { onSync?: () => Promise<unknown> }) {
  const [phase, setPhase] = useState<Phase>("idle");
  const wrap = useRef<HTMLDivElement>(null);
  const syncRef = useRef(onSync);
  syncRef.current = onSync;
  const icon = useRef<HTMLSpanElement>(null);

  useEffect(() => {
    const main = document.querySelector("main");
    const root = document.documentElement;
    let startY: number | null = null;
    let startX = 0;
    let locked = false;
    let pull = 0;
    let frame = 0;
    let armed = false;
    let busy = false;
    let timer = 0;

    const paint = (v: number, animate: boolean) => {
      const w = wrap.current;
      const ease = animate ? EASE : "none";
      if (main) {
        main.style.transition = ease;
        main.style.transform = v ? `translate3d(0, ${v}px, 0)` : "";
      }
      if (w) {
        w.style.transition = ease;
        w.style.opacity = String(Math.min(1, v / TRIGGER));
        w.style.transform = `translate3d(-50%, calc(env(safe-area-inset-top) + ${v / 2 - 20}px), 0) scale(${Math.min(1, 0.6 + v / TRIGGER / 2.5)})`;
      }
      if (icon.current) {
        icon.current.style.transform = `rotate(${Math.min(v, TRIGGER) * 2}deg)`;
        icon.current.style.color = v >= TRIGGER ? "var(--accent)" : "var(--dim)";
      }
    };

    const onStart = (e: TouchEvent) => {
      if (!busy && pull > 0) {
        cancelAnimationFrame(frame);
        frame = 0;
        pull = 0;
        paint(0, true);
        window.setTimeout(settle, 400);
      }
      const ok = !busy && window.scrollY <= 0 && e.touches.length === 1 && !document.querySelector("[role=dialog]");
      startY = ok ? e.touches[0]!.clientY : null;
      startX = e.touches[0]?.clientX ?? 0;
      locked = false;
      armed = false;
    };
    const onMove = (e: TouchEvent) => {
      if (startY === null) return;
      const d = e.touches[0]!.clientY - startY;
      if (!locked) {
        const side = Math.abs(e.touches[0]!.clientX - startX);
        if (Math.max(side, Math.abs(d)) < 10) return;
        if (d <= 0 || side > d * 0.6) {
          startY = null;
          return;
        }
        locked = true;
      }
      const v = d > 0 && window.scrollY <= 0 ? Math.min(MAX, d * 0.5) : 0;
      if (v > 0 && !root.classList.contains("pulling")) {
        root.classList.add("pulling");
        if (main) main.style.willChange = "transform";
      }
      if (v >= TRIGGER && !armed) {
        armed = true;
        haptic(8);
      } else if (v < TRIGGER) armed = false;
      pull = v;
      if (!frame) frame = requestAnimationFrame(() => {
        frame = 0;
        paint(pull, false);
      });
    };
    const settle = () => {
      root.classList.remove("pulling");
      if (main) main.style.willChange = "";
    };
    const onEnd = () => {
      if (startY === null) return;
      startY = null;
      cancelAnimationFrame(frame);
      frame = 0;
      const v = pull;
      pull = 0;
      if (v < TRIGGER) {
        paint(0, true);
        window.setTimeout(settle, 400);
        return;
      }
      busy = true;
      if (!navigator.onLine) {
        paint(TRIGGER, true);
        setPhase("offline");
        window.clearTimeout(timer);
        timer = window.setTimeout(() => {
          paint(0, true);
          setPhase("idle");
          busy = false;
          window.setTimeout(settle, 400);
        }, 1600);
        return;
      }
      paint(TRIGGER, true);
      setPhase("updating");
      void (async () => {
        const [fresh] = await Promise.all([hasNewVersion(), syncRef.current?.().catch(() => {}), wait(700)]);
        if (fresh) {
          await activateWaiting();
          paint(0, false);
          settle();
          freshLoad();
          return;
        }
        setPhase("latest");
        window.clearTimeout(timer);
        timer = window.setTimeout(() => {
          paint(0, true);
          setPhase("idle");
          busy = false;
          window.setTimeout(settle, 400);
        }, 900);
      })();
    };

    const atTop = () => root.classList.toggle("at-top", window.scrollY <= 0);
    atTop();
    window.addEventListener("scroll", atTop, { passive: true });
    window.addEventListener("touchstart", onStart, { passive: true });
    window.addEventListener("touchmove", onMove, { passive: true });
    window.addEventListener("touchend", onEnd);
    window.addEventListener("touchcancel", onEnd);
    return () => {
      cancelAnimationFrame(frame);
      window.clearTimeout(timer);
      root.classList.remove("at-top");
      window.removeEventListener("scroll", atTop);
      window.removeEventListener("touchstart", onStart);
      window.removeEventListener("touchmove", onMove);
      window.removeEventListener("touchend", onEnd);
      window.removeEventListener("touchcancel", onEnd);
    };
  }, []);

  const label = phase === "updating" ? "Aggiorno Wallet…" : phase === "offline" ? "Sei offline" : phase === "latest" ? "Già aggiornato" : "";

  return (
    <div ref={wrap} aria-live="polite" className="pull-sync pointer-events-none fixed left-1/2 top-0 z-40 flex items-center gap-2" style={{ opacity: 0 }}>
      <span className="pull-sync-bubble flex h-10 w-10 items-center justify-center rounded-full">
        {phase === "updating" ? <Coins spinning />
        : phase === "offline" ? <CloudOff size={19} aria-hidden className="text-[var(--dim)]" />
        : phase === "latest" ? <Check size={19} aria-hidden className="text-[var(--accent)]" />
        : <span ref={icon} className="flex"><Coins /></span>}
      </span>
      {label && <span className="pull-sync-bubble whitespace-nowrap rounded-full px-3 py-2 text-[13px] font-medium">{label}</span>}
    </div>
  );
}
