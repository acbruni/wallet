import { useDeferredValue, useEffect, useMemo, useState } from "react";
import type { ReactNode } from "react";
import { Doodle } from "./Doodle";
import { ArrowDownLeft, ArrowLeftRight, ArrowUpRight, Banknote, ChevronDown, ChevronRight, History as HistoryIcon, Pencil, Repeat, Search, Trash2 } from "lucide-react";
import { accountOf, type Ledger, type Tx } from "./ledger";
import { countRows, singleRow, tripInfo, tripRows, type Row, type TripInfo } from "./tripRows";
import { inScope, liveTx, signed, type Scope } from "./finance";
import { dateFormat, dateRange, ConfirmSheet, dayLabel, fmt, isTouch, fmtSigned, monthLabel, monthName, SwipeRow } from "./ui";

export type RowActions = {
  onEdit: (tx: Tx) => void;
  onDelete: (tx: Tx) => void;
  onTrip: (id: string) => void;
};

let kept: { month?: string; query?: string; y: number } | null = null;
export const keptMonth = () => kept?.month;
export const forgetPlace = () => { kept = null; };
const keepPlace = (actions: RowActions, id: string, place: { month?: string; query?: string }) => {
  const y = window.scrollY;
  actions.onTrip(id);
  kept = { ...place, y };
};
function useKeptScroll(mine: boolean) {
  useEffect(() => {
    if (!mine || !kept) return;
    const y = kept.y;
    kept = null;
    const f = requestAnimationFrame(() => window.scrollTo(0, y));
    return () => cancelAnimationFrame(f);
  }, []);
}

function txTitle(tx: Tx): string {
  if (tx.kind === "trasferimento") return accountOf(tx) === "contanti" ? "Prelievo" : "Versamento";
  return tx.category;
}

function RowShell({ onDelete, children, className, ...rest }: { onDelete?: () => void; children: ReactNode; className?: string; "data-tour"?: string }) {
  return onDelete ? <SwipeRow onDelete={onDelete} className={className} {...rest}>{children}</SwipeRow> : <li className={className} {...rest}>{children}</li>;
}

function TxRow({
  tx,
  scope,
  hidden,
  open,
  onToggle,
  actions,
  showMonth = false,
}: {
  tx: Row;
  scope: Scope;
  hidden: boolean;
  open: boolean;
  onToggle: () => void;
  actions: RowActions;
  showMonth?: boolean;
}) {
  const [confirm, setConfirm] = useState(false);
  const touch = isTouch();
  const transfer = tx.kind === "trasferimento";
  const v = transfer && scope === "tutto" ? 0 : signed(tx, scope);
  const positive = v > 0;
  const color = hidden ? "var(--dim)" : transfer && scope === "tutto" ? "var(--dim)" : positive ? "var(--income)" : "var(--expense)";
  const cash = accountOf(tx) === "contanti" && !transfer;
  return (
    <>
    <RowShell className="px-4 py-2.5" data-tour={tx.opens ? undefined : "movimento"} onDelete={tx.opens ? undefined : () => setConfirm(true)}>
      <button type="button" onClick={tx.opens ? () => actions.onTrip(tx.opens!) : touch ? () => actions.onEdit(tx) : onToggle} aria-expanded={touch || tx.opens ? undefined : open} className="row-btn flex w-full items-center gap-3 text-left">
        <span
          aria-hidden
          className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full"
          style={{
            background: transfer ? "var(--surface-alt)" : tx.kind === "entrata" ? "var(--income-soft)" : "var(--expense-soft)",
            color: transfer ? "var(--dim)" : tx.kind === "entrata" ? "var(--income)" : "var(--expense)",
          }}
        >
          {transfer ? <ArrowLeftRight size={17} /> : tx.kind === "entrata" ? <ArrowUpRight size={18} /> : <ArrowDownLeft size={18} />}
        </span>
        <span className="min-w-0 flex-1">
          <span className="flex items-center gap-1.5 text-[15px] font-medium">
            <span className="truncate">{txTitle(tx)}</span>
            {tx.ruleId && (
              <span className="tag">
                <Repeat size={11} aria-hidden /> ricorrente
              </span>
            )}
            {cash && scope === "tutto" && (
              <span className="tag">
                <Banknote size={11} aria-hidden /> contanti
              </span>
            )}
          </span>
          <span className="block truncate text-[13px] text-[var(--dim)]">
            {tx.opens
              ? `${dateRange(tx.from!, tx.to!, showMonth)}${tx.split ? "" : ` · ${tx.note}`}`
              : showMonth
              ? dateFormat({ day: "numeric", month: "short", year: "numeric" }).format(new Date(`${tx.date}T00:00:00`))
              : dayLabel(tx.date)}
            {transfer && scope === "tutto" ? (accountOf(tx) === "contanti" ? " · dal conto ai contanti" : " · dai contanti al conto") : ""}
            {tx.note && !tx.opens ? ` · ${tx.note}` : ""}
          </span>
          {tx.split && <span className="block truncate text-[13px] text-[var(--dim)]">{tx.note}</span>}
        </span>
        <span className="font-display shrink-0 text-lg font-semibold tabular-nums" style={{ color }}>
          {hidden ? fmt(0, true) : transfer && scope === "tutto" ? fmt(tx.amountCents, false) : `${positive ? "+" : "−"}${fmt(Math.abs(v), false)}`}
        </span>
        {tx.opens && <ChevronRight size={18} aria-hidden className="-ml-1.5 shrink-0 text-[var(--dim)]" />}
      </button>
      {open && !touch && !tx.opens && (
        <div className="mt-2 flex flex-wrap gap-1.5 pl-12">
          <button type="button" className="btn !py-1.5 text-sm" onClick={() => actions.onEdit(tx)}><Pencil size={14} aria-hidden /> Modifica</button>
          <button type="button" className="btn !py-1.5 text-sm text-[var(--expense)]" onClick={() => setConfirm(true)}><Trash2 size={14} aria-hidden /> Elimina</button>
        </div>
      )}
    </RowShell>
    {confirm && (
      <ConfirmSheet
        title="Eliminare questo movimento?"
        text={[txTitle(tx), dayLabel(tx.date), tx.note, hidden ? "" : fmt(tx.amountCents, false)].filter(Boolean).join(" · ")}
        options={[{ label: "Elimina", danger: true, onClick: () => { setConfirm(false); actions.onDelete(tx); } }]}
        onClose={() => setConfirm(false)}
      />
    )}
    </>
  );
}

export function MonthDetail({ list, rows = list, scope, hidden, actions, month, label, noFilter = false }: { list: Tx[]; rows?: Row[]; scope: Scope; hidden: boolean; actions: RowActions; month: string; label?: string; noFilter?: boolean }) {
  const [filter, setFilter] = useState<"tutte" | "entrate" | "uscite">("tutte");
  const [openRow, setOpenRow] = useState<string | null>(null);
  const wrap: RowActions = {
    ...actions,
    onDelete: (tx) => { actions.onDelete(tx); setOpenRow(null); },
    onEdit: (tx) => { actions.onEdit(tx); setOpenRow(null); },
  };
  const expenses = list.filter((t) => t.kind === "spesa");
  const totalExp = expenses.reduce((s, t) => s + t.amountCents, 0);
  const byCat = new Map<string, number>();
  for (const t of expenses) byCat.set(t.category, (byCat.get(t.category) ?? 0) + t.amountCents);
  const breakdown = [...byCat.entries()].sort((a, b) => b[1] - a[1]);
  const shown = rows.filter((t) => {
    if (filter === "tutte") return true;
    const v = signed(t, scope);
    return filter === "entrate" ? v > 0 : v < 0;
  });
  return (
    <div className={`px-3 pb-3 pt-3 ${noFilter ? "" : "border-t border-[var(--border)]"}`}>
      {breakdown.length > 0 && (
        <section aria-label={`Spese di ${label ?? monthLabel(month)} per categoria`} className="rounded-[18px] bg-[var(--bg)] p-4">
          <h4 className="text-sm font-semibold">Dove sono andati i soldi</h4>
          <ul className="mt-3 space-y-3">
            {breakdown.map(([cat, cents]) => {
              const pct = totalExp > 0 ? Math.round((cents / totalExp) * 100) : 0;
              return (
                <li key={cat}>
                  <div className="flex items-baseline justify-between gap-3 text-sm">
                    <span className="min-w-0 truncate font-medium">{cat}</span>
                    <span className="shrink-0 tabular-nums text-[var(--dim)]">{fmt(cents, hidden)} · {hidden ? "••" : `${pct}%`}</span>
                  </div>
                  <div className="mt-1 h-2 overflow-hidden rounded-full bg-[var(--surface-alt)]" aria-hidden>
                    <div className="h-full rounded-full bg-[var(--expense)]" style={{ width: `${Math.max(pct, 2)}%`, opacity: hidden ? 0.3 : 1 }} />
                  </div>
                </li>
              );
            })}
          </ul>
        </section>
      )}
      <div className="mt-3 flex items-center justify-between gap-2 px-1">
        <h4 className="text-sm font-semibold">{rows.length} {rows.length === 1 ? "movimento" : "movimenti"}</h4>
        {!noFilter && <div className="flex gap-1" role="group" aria-label="Filtra per tipo">
          {([["tutte", "Tutti"], ["entrate", "Entrate"], ["uscite", "Uscite"]] as const).map(([v, label]) => (
            <button key={v} type="button" aria-pressed={filter === v} onClick={() => setFilter(v)} className="filter-chip rounded-full px-3 py-1 text-xs font-medium" style={filter === v ? { background: "var(--text)", color: "var(--bg)" } : { background: "var(--surface-alt)", color: "var(--text)" }}>
              {label}
            </button>
          ))}
        </div>}
      </div>
      {shown.length === 0 ? (
        <p className="mt-3 px-1 text-sm text-[var(--dim)]">Nessun movimento con questo filtro.</p>
      ) : (
        <ul className="-mx-3 mt-1 divide-y divide-[var(--border)]">
          {shown.map((tx) => <TxRow key={tx.id} tx={tx} scope={scope} hidden={hidden} open={openRow === tx.id} onToggle={() => setOpenRow((c) => (c === tx.id ? null : tx.id))} actions={wrap} />)}
        </ul>
      )}
    </div>
  );
}

function totalsOf(list: Tx[], scope: Scope) {
  let inc = 0;
  let exp = 0;
  for (const t of list) { const v = signed(t, scope); if (v > 0) inc += v; else exp -= v; }
  return { inc, exp };
}

function TendinaHead({ title, badge, lead, net, inc, exp, hidden, open, onToggle, className = "" }: { title: string; badge?: string; lead?: ReactNode; net: number; inc: number; exp: number; hidden: boolean; open: boolean; onToggle: () => void; className?: string }) {
  return (
    <button type="button" onClick={onToggle} aria-expanded={open} className={`row-btn flex w-full items-center gap-3 px-4 py-3.5 text-left ${className}`}>
      {lead}
      <span className="min-w-0 flex-1">
        <span className="flex items-center gap-2">
          <span className="flex min-w-0 flex-1 items-center gap-2">
            <span className="truncate text-base font-semibold leading-6">{title}</span>
            {badge && <span className="month-badge shrink-0 whitespace-nowrap rounded-full px-2 py-1 text-[11px] font-medium leading-none">{badge}</span>}
          </span>
          <span className="font-display shrink-0 text-lg font-semibold tabular-nums" style={{ color: hidden ? "var(--dim)" : net < 0 ? "var(--expense)" : "var(--income)" }}>{fmtSigned(net, hidden)}</span>
          <ChevronDown size={18} aria-hidden className="shrink-0 text-[var(--dim)] transition-transform" style={open ? { transform: "rotate(180deg)" } : undefined} />
        </span>
        <span className="mt-0.5 block truncate text-sm text-[var(--dim)]">
          Entrate <span className="text-[var(--income)]">+{fmt(inc, hidden)}</span> · Uscite <span className="text-[var(--expense)]">−{fmt(exp, hidden)}</span>
        </span>
      </span>
    </button>
  );
}

function MonthBody({ month, list, info, scope, hidden, actions }: { month: string; list: Tx[]; info: TripInfo; scope: Scope; hidden: boolean; actions: RowActions }) {
  const rows = useMemo(() => tripRows(info, list), [info, list]);
  return list.length === 0 ? (
    <div className="flex flex-col items-center border-t border-[var(--border)] px-4 pb-5 pt-3 text-center">
      <Doodle kind="empty" size={84} className="empty-doodle" />
      <p className="mt-1 text-sm text-[var(--dim)]">Ancora nessun movimento questo mese.</p>
    </div>
  ) : (
    <MonthDetail list={list} rows={rows} scope={scope} hidden={hidden} actions={actions} month={month} />
  );
}

function MonthBlock({ month, title, list, info, scope, hidden, actions, badge }: { month: string; title: string; list: Tx[]; info: TripInfo; scope: Scope; hidden: boolean; actions: RowActions; badge?: string }) {
  const here = `${scope}/${month}`;
  const [mine] = useState(() => kept?.month === here);
  const [open, setOpen] = useState(mine);
  useKeptScroll(mine);
  const back: RowActions = { ...actions, onTrip: (id) => keepPlace(actions, id, { month: here }) };
  const t = totalsOf(list, scope);
  return (
    <section aria-label={monthLabel(month)} className="card overflow-hidden">
      <TendinaHead title={title} badge={badge} net={t.inc - t.exp} inc={t.inc} exp={t.exp} hidden={hidden} open={open} onToggle={() => setOpen((v) => !v)} />
      {open && <MonthBody month={month} list={list} info={info} scope={scope} hidden={hidden} actions={back} />}
    </section>
  );
}

export function MonthCard({ ledger, scope, hidden, monthKey, actions }: { ledger: Ledger; scope: Scope; hidden: boolean; monthKey: string; actions: RowActions }) {
  const list = useMemo(
    () => liveTx(ledger).filter((t) => inScope(t, scope) && t.date.startsWith(monthKey)).sort((a, b) => b.date.localeCompare(a.date) || b.updatedAt - a.updatedAt),
    [ledger, scope, monthKey],
  );
  const info = useMemo(() => tripInfo(ledger), [ledger]);
  return (
    <>
    <h3 className="group-title mb-1.5 px-4">Movimenti</h3>
    <div className="mb-3" data-tour="mese">
      <MonthBlock month={monthKey} title={monthLabel(monthKey)} badge="in corso" list={list} info={info} scope={scope} hidden={hidden} actions={actions} />
    </div>
    </>
  );
}

export function HistoryLink({ ledger, scope, monthKey, onOpen }: { ledger: Ledger; scope: Scope; monthKey: string; onOpen: () => void }) {
  const count = useMemo(() => countRows(tripInfo(ledger), liveTx(ledger).filter((t) => inScope(t, scope) && t.date.slice(0, 7) < monthKey)), [ledger, scope, monthKey]);
  return (
    <button type="button" onClick={onOpen} data-tour="storico" className="card row-btn flex w-full items-center gap-3 px-4 py-3.5 text-left">
      <span className="settings-icon flex h-10 w-10 shrink-0 items-center justify-center rounded-full" aria-hidden><HistoryIcon size={19} /></span>
      <span className="min-w-0 flex-1">
        <span className="block text-base font-semibold">Storico</span>
        <span className="block text-[13px] text-[var(--dim)]">{count === 0 ? "Nessun movimento passato" : count === 1 ? "1 movimento" : `${count} movimenti`}</span>
      </span>
      <ChevronRight size={20} aria-hidden className="shrink-0 text-[var(--dim)]" />
    </button>
  );
}

function YearLink({ year, months, info, scope, hidden, onOpen }: { year: string; months: { month: string; list: Tx[] }[]; info: TripInfo; scope: Scope; hidden: boolean; onOpen: () => void }) {
  const t = totalsOf(months.flatMap((m) => m.list), scope);
  const net = t.inc - t.exp;
  return (
    <button type="button" onClick={onOpen} className="card row-btn block w-full px-4 py-3.5 text-left">
      <span className="flex items-center gap-2">
        <span className="flex min-w-0 flex-1 items-baseline gap-2">
          <span className="truncate text-base font-semibold">{year}</span>
          <span className="shrink-0 whitespace-nowrap text-[13px] font-normal text-[var(--dim)]">{(() => { const n = months.reduce((a, m) => a + countRows(info, m.list), 0); return n === 1 ? "1 movimento" : `${n} movimenti`; })()}</span>
        </span>
        <span className="font-display shrink-0 text-lg font-semibold tabular-nums" style={{ color: hidden ? "var(--dim)" : net < 0 ? "var(--expense)" : "var(--income)" }}>{fmtSigned(net, hidden)}</span>
        <ChevronRight size={18} aria-hidden className="shrink-0 text-[var(--dim)]" />
      </span>
      <span className="mt-0.5 block truncate text-sm text-[var(--dim)]">
        Entrate <span className="text-[var(--income)]">+{fmt(t.inc, hidden)}</span> · Uscite <span className="text-[var(--expense)]">−{fmt(t.exp, hidden)}</span>
      </span>
    </button>
  );
}

const PAGE = 40;

export function HistoryPage({ ledger, scope, year, onYear, hidden, monthKey, actions }: { ledger: Ledger; scope: Scope; year: string | null; onYear: (year: string) => void; hidden: boolean; monthKey: string; actions: RowActions }) {
  const all = useMemo(() => liveTx(ledger).filter((t) => inScope(t, scope)), [ledger, scope]);
  const rows = useMemo(() => all.filter((t) => t.date.slice(0, 7) < monthKey), [all, monthKey]);
  const info = useMemo(() => tripInfo(ledger), [ledger]);
  const [mine] = useState(() => kept?.query !== undefined);
  const [query, setQuery] = useState(() => kept?.query ?? "");
  useKeptScroll(mine);
  const [openRow, setOpenRow] = useState<string | null>(null);
  const [limit, setLimit] = useState(PAGE);
  const sought = useDeferredValue(query).trim().toLowerCase();
  const searching = sought !== "";
  const index = useMemo(() => {
    if (!searching) return null;
    const single = all
      .map((t) => singleRow(info, t))
      .map((tx, i) => ({ tx, raw: all[i]!, text: `${txTitle(tx)} ${tx.category} ${tx === all[i] ? tx.note : (tx.tripCategory ?? "")} ${tx.date} ${dayLabel(tx.date)}`.toLowerCase() }));
    const trips = tripRows(info, all).filter((r) => r.opens).map((tx) => ({ tx, text: `${tx.category} ${tx.note}`.toLowerCase() }));
    return { single, trips, raw: new Map(all.map((t) => [t.id, t])) };
  }, [all, info, searching]);
  const results = useMemo(() => {
    if (!sought || !index) return [];
    const trips = index.trips.filter((r) => r.text.includes(sought)).map((r) => r.tx);
    const covered = new Set(trips.map((r) => `${r.opens}/${r.date.slice(0, 7)}`));
    const single = index.single.filter((r) => r.text.includes(sought) && !covered.has(`${r.raw.tripId}/${r.raw.date.slice(0, 7)}`)).map((r) => r.tx);
    return [...trips, ...single].sort((a, b) => b.date.localeCompare(a.date) || b.updatedAt - a.updatedAt);
  }, [index, sought]);
  const years = useMemo(() => {
    const map = new Map<string, Map<string, Tx[]>>();
    for (const t of rows) {
      const y = t.date.slice(0, 4);
      const m = t.date.slice(0, 7);
      if (!map.has(y)) map.set(y, new Map());
      const ym = map.get(y)!;
      const list = ym.get(m);
      if (list) list.push(t);
      else ym.set(m, [t]);
    }
    return [...map.entries()].sort((a, b) => b[0].localeCompare(a[0])).map(([year, months]) => ({
      year,
      months: [...months.entries()].sort((a, b) => b[0].localeCompare(a[0])).map(([month, list]) => ({ month, list: list.sort((a, b) => b.date.localeCompare(a.date) || b.updatedAt - a.updatedAt) })),
    }));
  }, [rows]);
  const wrap: RowActions = {
    ...actions,
    onDelete: (tx) => { actions.onDelete(tx); setOpenRow(null); },
    onEdit: (tx) => { actions.onEdit(index?.raw.get(tx.id) ?? tx); setOpenRow(null); },
    onTrip: (id) => keepPlace(actions, id, { query }),
  };
  const found = useMemo(
    () => (
      <ul className="card divide-y divide-[var(--border)] overflow-hidden">
        {results.slice(0, limit).map((tx) => <TxRow key={tx.id} tx={tx} scope={scope} hidden={hidden} showMonth open={openRow === tx.id} onToggle={() => setOpenRow((c) => (c === tx.id ? null : tx.id))} actions={wrap} />)}
      </ul>
    ),
    [results, limit, scope, hidden, openRow, actions, index, query],
  );
  if (year) {
    const y = years.find((x) => x.year === year);
    return (
      <div className="mx-auto max-w-2xl space-y-3">
        {y ? (
          y.months.map((m) => <MonthBlock key={m.month} month={m.month} title={monthName(m.month)} list={m.list} info={info} scope={scope} hidden={hidden} actions={actions} />)
        ) : (
          <div className="card flex flex-col items-center px-6 py-10 text-center">
            <Doodle kind="calendar" size={110} className="empty-doodle" />
            <p className="mt-2 text-sm text-[var(--dim)]">Nessun movimento in questo anno.</p>
          </div>
        )}
      </div>
    );
  }
  return (
    <div className="mx-auto max-w-2xl space-y-3">
      <label className="relative block" data-tour="cerca">
        <span className="sr-only">Cerca nei movimenti</span>
        <Search size={17} aria-hidden className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-[var(--dim)]" />
        <input type="search" enterKeyHint="search" placeholder="Cerca movimenti" value={query} onChange={(e) => { setQuery(e.target.value); setLimit(PAGE); }} className="field !rounded-full !pl-10" />
      </label>
      {searching ? (
        results.length === 0 ? (
          <div className="card flex flex-col items-center px-6 py-8 text-center">
            <Doodle kind="empty" size={90} className="empty-doodle" />
            <p className="mt-2 text-sm text-[var(--dim)]">Nessun movimento trovato.</p>
          </div>
        ) : (
          <>
            <p className="px-1 text-xs text-[var(--dim)]">{results.length === 1 ? "1 risultato" : `${results.length} risultati`} · {fmtSigned(results.reduce((s, t) => s + signed(t, scope), 0), hidden)}</p>
            {found}
            {results.length > limit && <button type="button" onClick={() => setLimit((n) => n + PAGE)} className="card min-h-[48px] w-full text-center text-[15px] font-semibold text-[var(--accent)]">Mostra altri</button>}
          </>
        )
      ) : years.length === 0 ? (
        <div className="card flex flex-col items-center px-6 py-10 text-center">
          <Doodle kind="calendar" size={110} className="empty-doodle" />
          <p className="mt-2 text-sm text-[var(--dim)]">Quando un mese finisce, i suoi movimenti compaiono qui.</p>
        </div>
      ) : (
        years.map((y) => <YearLink key={y.year} year={y.year} months={y.months} info={info} scope={scope} hidden={hidden} onOpen={() => onYear(y.year)} />)
      )}
    </div>
  );
}
