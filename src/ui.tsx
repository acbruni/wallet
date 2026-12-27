import { createPortal } from "react-dom";
import { useEffect, useRef, type ReactNode } from "react";
import { Trash2, X } from "lucide-react";
import { isAndroid } from "./platform";

const formats = new Map<string, Intl.DateTimeFormat>();

export function dateFormat(options: Intl.DateTimeFormatOptions) {
  const key = JSON.stringify(options);
  let f = formats.get(key);
  if (!f) formats.set(key, (f = new Intl.DateTimeFormat("it-IT", options)));
  return f;
}

const euro = new Intl.NumberFormat("it-IT", { style: "currency", currency: "EUR" });
const money = { format: (v: number) => euro.format(v).replace(/^(\D*\d)(\d{3}),/, "$1.$2,") };
const HIDDEN = "••••";

export function fmt(cents: number, hidden: boolean) {
  return hidden ? HIDDEN : money.format(cents / 100);
}
export function fmtSigned(cents: number, hidden: boolean) {
  if (hidden) return HIDDEN;
  return cents < 0 ? `−${money.format(-cents / 100)}` : `+${money.format(cents / 100)}`;
}

export function parseAmountToCents(raw: string, allowNegative = false): number | null {
  let cleaned = raw.replace(/[\s€]/g, "");
  if (cleaned.includes(",")) cleaned = cleaned.replace(/\./g, "").replace(",", ".");
  else if (/^-?\d{1,3}(\.\d{3})+$/.test(cleaned)) cleaned = cleaned.replace(/\./g, "");
  const pattern = allowNegative ? /^-?\d+(\.\d{1,2})?$/ : /^\d+(\.\d{1,2})?$/;
  if (!pattern.test(cleaned)) return null;
  const cents = Math.round(Number(cleaned) * 100);
  if (Math.abs(cents) > 999_999_999) return null;
  if (!allowNegative && cents <= 0) return null;
  return cents;
}

export function centsToInput(cents: number): string {
  return (cents / 100).toFixed(2).replace(".", ",");
}

const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);
export const monthLabel = (k: string) =>
  cap(dateFormat({ month: "long", year: "numeric" }).format(new Date(`${k}-01T00:00:00`)));
export const monthName = (k: string) =>
  cap(dateFormat({ month: "long" }).format(new Date(`${k}-01T00:00:00`)));
export function dateRange(a: string, b: string, year = true) {
  const f = (iso: string, o: Intl.DateTimeFormatOptions) => dateFormat(o).format(new Date(`${iso}T00:00:00`));
  const full: Intl.DateTimeFormatOptions = year || a.slice(0, 4) !== b.slice(0, 4) ? { day: "numeric", month: "short", year: "numeric" } : { day: "numeric", month: "short" };
  if (a === b) return f(a, full);
  const start: Intl.DateTimeFormatOptions = a.slice(0, 7) === b.slice(0, 7) ? { day: "numeric" } : a.slice(0, 4) === b.slice(0, 4) ? { day: "numeric", month: "short" } : full;
  return `${f(a, start)} – ${f(b, full)}`;
}
export const dayLabel = (d: string) =>
  dateFormat({ weekday: "short", day: "numeric", month: "short" }).format(new Date(`${d}T00:00:00`));

export const isTouch = () => typeof window !== "undefined" && window.matchMedia("(pointer: coarse)").matches;

const sheetEntries = (): string[] => (history.state?.sheets as string[] | undefined) ?? [];
const closing = new Set<string>();

function openSheetEntry(marker: string) {
  const sheets = [...sheetEntries().filter((m) => !closing.has(m)), marker];
  const state = { ...(history.state ?? {}), sheets };
  const reused = [...closing].pop();
  if (reused) {
    closing.delete(reused);
    history.replaceState(state, "");
  } else history.pushState(state, "");
}

function closeSheetEntry(marker: string) {
  closing.add(marker);
  queueMicrotask(() => {
    if (closing.size === 0) return;
    const steps = closing.size;
    closing.clear();
    history.go(-steps);
  });
}

let openSheets = 0;

export function Sheet({
  title,
  onClose,
  children,
  header,
  center = false,
}: {
  center?: boolean;
  header?: ReactNode;
  title: string;
  onClose: () => void;
  children: ReactNode;
}) {
  const panel = useRef<HTMLDivElement>(null);
  const suppressBackdropUntil = useRef(0);
  const closeRef = useRef(onClose);
  closeRef.current = onClose;
  center = center && !isAndroid;
  useEffect(() => {
    if (!isAndroid) return;
    const marker = `sheet-${Math.random().toString(36).slice(2)}`;
    openSheetEntry(marker);
    let popped = false;
    const onPop = () => {
      if (popped || sheetEntries().includes(marker)) return;
      popped = true;
      closeRef.current();
    };
    window.addEventListener("popstate", onPop);
    return () => {
      window.removeEventListener("popstate", onPop);
      if (!popped && sheetEntries().includes(marker)) closeSheetEntry(marker);
    };
  }, []);
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      const all = document.querySelectorAll('.sheet-backdrop');
      if (all[all.length - 1]?.contains(panel.current)) closeRef.current();
    };
    window.addEventListener("keydown", onKey);
    const y = window.scrollY;
    openSheets++;
    document.body.style.overflow = "hidden";
    return () => {
      window.removeEventListener("keydown", onKey);
      const el = document.activeElement as HTMLElement | null;
      if (el && panel.current?.contains(el)) el.blur();
      if (--openSheets === 0) document.body.style.overflow = "";
      requestAnimationFrame(() => window.scrollTo(0, y));
    };
  }, []);
  return (
    <div
      className={`sheet-backdrop fixed inset-0 z-50 flex justify-center ${center ? "sheet-center items-center px-4 pb-[env(safe-area-inset-bottom)] pt-[env(safe-area-inset-top)]" : "items-end sm:items-center sm:p-6"}`}
      role="dialog"
      aria-modal="true"
      aria-label={title}
      onMouseDown={(e) => e.target === e.currentTarget && Date.now() > suppressBackdropUntil.current && onClose()}
    >
      <div
        ref={panel}
        onChangeCapture={(e) => {
          const el = e.target as HTMLElement;
          if (el.tagName === "SELECT" || (el as HTMLInputElement).type === "date") suppressBackdropUntil.current = Date.now() + 1500;
        }}
        onBlurCapture={(e) => {
          const el = e.target as HTMLElement;
          if (el.tagName === "SELECT" || el.tagName === "INPUT") suppressBackdropUntil.current = Date.now() + 1500;
        }}
        className={`sheet-panel box-border flex max-h-[92dvh] w-full min-w-0 flex-col overflow-hidden bg-[var(--surface)] text-[var(--text)] shadow-2xl ${center ? "max-w-md rounded-[28px]" : "rounded-t-[22px] sm:max-w-lg sm:rounded-[22px]"}`}
      >
        {!center && <div className="mx-auto mt-2 h-1.5 w-10 shrink-0 rounded-full bg-[var(--border)] sm:hidden" aria-hidden />}
        {header ?? (
          <div className="flex shrink-0 items-center justify-between gap-2 px-5 pb-2 pt-3 sm:pt-5">
            <h2 className="min-w-0 truncate text-lg font-semibold">{title}</h2>
            <button
              type="button"
              onClick={onClose}
              aria-label="Chiudi"
              className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-[var(--surface-alt)]"
            >
              <X size={18} aria-hidden />
            </button>
          </div>
        )}
        <div className={`min-h-0 flex-1 overflow-y-auto overscroll-contain px-5 ${center ? "pb-5" : "pb-[max(1.25rem,env(safe-area-inset-bottom))]"}`}>
          {children}
        </div>
      </div>
    </div>
  );
}

const SWIPE_OPEN = 104;
const SWIPE_EDGE = 28;
let openRow: (() => void) | null = null;

export function SwipeRow({ onDelete, className = "", children, ...rest }: { onDelete: () => void; className?: string; children: ReactNode; "data-tour"?: string }) {
  const row = useRef<HTMLLIElement>(null);
  const face = useRef<HTMLDivElement>(null);
  const close = useRef(() => {});
  useEffect(() => {
    const li = row.current;
    const el = face.current;
    if (!li || !el) return;
    let x0 = 0;
    let y0 = 0;
    let base = 0;
    let pos = 0;
    let axis: "x" | "y" | null = "y";
    let swiped = 0;
    let rest = 0;
    const settle = (open: boolean) => {
      window.clearTimeout(rest);
      pos = open ? SWIPE_OPEN : 0;
      el.style.transition = "transform 0.22s ease-out";
      el.style.transform = open ? `translate3d(${SWIPE_OPEN}px, 0, 0)` : "";
      if (open) openRow = shut;
      else {
        if (openRow === shut) openRow = null;
        rest = window.setTimeout(() => li.classList.remove("swiping"), 230);
      }
    };
    const shut = () => settle(false);
    close.current = shut;
    const start = (e: TouchEvent) => {
      if (axis === "x") end();
      const t = e.touches[0]!;
      axis = e.touches.length === 1 && (pos > 0 || t.clientX > SWIPE_EDGE) ? null : "y";
      x0 = t.clientX;
      y0 = t.clientY;
      base = pos;
    };
    const move = (e: TouchEvent) => {
      if (axis === "y") return;
      const x = e.touches[0]!.clientX - x0;
      const y = e.touches[0]!.clientY - y0;
      if (!axis) {
        if (Math.abs(x) < 8 && Math.abs(y) < 8) return;
        axis = (x > 0 || base > 0) && Math.abs(x) > Math.abs(y) * 1.3 ? "x" : "y";
        if (axis === "y") return;
        window.clearTimeout(rest);
        li.classList.add("swiping");
        el.style.transition = "none";
      }
      if (e.cancelable) e.preventDefault();
      const v = Math.max(0, base + x);
      pos = v > SWIPE_OPEN ? SWIPE_OPEN + (v - SWIPE_OPEN) * 0.2 : v;
      el.style.transform = `translate3d(${pos}px, 0, 0)`;
    };
    const end = () => {
      if (axis !== "x") return;
      axis = "y";
      swiped = Date.now();
      settle(pos > (base > 0 ? SWIPE_OPEN * 0.7 : SWIPE_OPEN * 0.45));
    };
    const click = (e: MouseEvent) => {
      const open = pos > 0;
      if (!open && Date.now() - swiped > 400) return;
      e.preventDefault();
      e.stopPropagation();
      if (open && Date.now() - swiped > 400) shut();
    };
    const outside = (e: Event) => {
      if (openRow === shut && !li.contains(e.target as Node)) shut();
    };
    el.addEventListener("touchstart", start, { passive: true });
    el.addEventListener("touchmove", move, { passive: document.documentElement.dataset.platform === "android" });
    el.addEventListener("touchend", end);
    el.addEventListener("touchcancel", end);
    el.addEventListener("click", click, true);
    document.addEventListener("touchstart", outside, { passive: true });
    return () => {
      window.clearTimeout(rest);
      if (openRow === shut) openRow = null;
      el.removeEventListener("touchstart", start);
      el.removeEventListener("touchmove", move);
      el.removeEventListener("touchend", end);
      el.removeEventListener("touchcancel", end);
      el.removeEventListener("click", click, true);
      document.removeEventListener("touchstart", outside);
    };
  }, []);
  return (
    <li ref={row} className="swipe-row" {...rest}>
      <button type="button" className="swipe-under" style={{ width: SWIPE_OPEN }} onClick={() => { close.current(); onDelete(); }}>
        <Trash2 size={18} aria-hidden /> Elimina
      </button>
      <div ref={face} className={`swipe-face ${className}`}>{children}</div>
    </li>
  );
}

export type ConfirmOption = { label: string; hint?: string; danger?: boolean; onClick: () => void };

export function ConfirmSheet({ title, text, options, onClose }: { title: string; text?: string; options: ConfirmOption[]; onClose: () => void }) {
  return createPortal(
    <Sheet title={title} onClose={onClose} center header={<h2 className="shrink-0 px-6 pb-1 pt-6 text-center text-[19px] font-semibold">{title}</h2>}>
      {text && <p className="px-1 text-center text-[15px] text-[var(--dim)]">{text}</p>}
      <div className="mt-5 space-y-2">
        {options.map((o) => (
          <button key={o.label} type="button" onClick={o.onClick} className={`flex w-full flex-col items-center justify-center rounded-2xl px-4 py-3 text-center ${o.danger ? "bg-[var(--expense-soft)] text-[var(--expense)]" : "bg-[var(--surface-alt)]"}`}>
            <span className="text-[16px] font-semibold">{o.label}</span>
            {o.hint && <span className="mt-0.5 text-[13px] font-normal opacity-75">{o.hint}</span>}
          </button>
        ))}
        <button type="button" onClick={onClose} className="flex min-h-[48px] w-full items-center justify-center rounded-2xl text-[16px] font-medium text-[var(--accent)]">Annulla</button>
      </div>
    </Sheet>,
    document.body,
  );
}

export function Segmented<T extends string>({
  value,
  options,
  onChange,
  label,
}: {
  value: T;
  options: { value: T; label: ReactNode; activeBg?: string; activeFg?: string }[];
  onChange: (v: T) => void;
  label: string;
}) {
  return (
    <div role="group" aria-label={label} className="flex gap-1 rounded-full bg-[var(--surface-alt)] p-1">
      {options.map((o) => {
        const active = o.value === value;
        return (
          <button
            key={o.value}
            type="button"
            aria-pressed={active}
            onClick={() => onChange(o.value)}
            className="flex flex-1 items-center justify-center gap-1.5 rounded-full px-4 py-2 text-sm font-medium transition-colors"
            style={
              active
                ? { background: o.activeBg ?? "var(--surface)", color: o.activeFg ?? "var(--text)", boxShadow: "0 1px 3px rgb(0 0 0 / 0.12)" }
                : { color: "var(--dim)" }
            }
          >
            {o.label}
          </button>
        );
      })}
    </div>
  );
}
