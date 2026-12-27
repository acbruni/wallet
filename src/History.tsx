import { useEffect, useMemo, useState } from "react";
import type { ReactNode } from "react";
import { Doodle } from "./Doodle";
import { ArrowDownLeft, ArrowLeftRight, ArrowUpRight, Banknote, ChevronDown, ChevronRight, History as HistoryIcon, Pencil, Repeat, Search, Trash2 } from "lucide-react";
import { accountOf, type Ledger, type Tx } from "./ledger";
import { inScope, liveTx, signed, type Scope } from "./finance";
import { dayLabel, fmt, fmtSigned, monthLabel, monthName } from "./ui";

export type RowActions = {
  onEdit: (tx: Tx) => void;
  onDelete: (tx: Tx) => void;
  onDeleteRule: (ruleId: string) => void;
  activeRule: (ruleId: string) => boolean;
};

function txTitle(tx: Tx): string {
  if (tx.kind === "trasferimento") return accountOf(tx) === "contanti" ? "Prelievo" : "Versamento";
  return tx.category;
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
  tx: Tx;
  scope: Scope;
  hidden: boolean;
  open: boolean;
  onToggle: () => void;
  actions: RowActions;
  showMonth?: boolean;
}) {
  const [confirm, setConfirm] = useState(false);
  useEffect(() => {
    if (!open) setConfirm(false);
  }, [open]);
  const transfer = tx.kind === "trasferimento";
  const v = transfer && scope === "tutto" ? 0 : signed(tx, scope);
  const positive = v > 0;
  const color = hidden ? "var(--dim)" : transfer && scope === "tutto" ? "var(--dim)" : positive ? "var(--income)" : "var(--expense)";
  const cash = accountOf(tx) === "contanti" && !transfer;
  return (
    <li className="px-4 py-2.5" data-tour="movimento">
      <button type="button" onClick={onToggle} aria-expanded={open} className="row-btn flex w-full items-center gap-3 text-left">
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
            {showMonth
              ? new Intl.DateTimeFormat("it-IT", { day: "numeric", month: "short", year: "numeric" }).format(new Date(`${tx.date}T00:00:00`))
              : dayLabel(tx.date)}
            {transfer && scope === "tutto" ? (accountOf(tx) === "contanti" ? " · dal conto ai contanti" : " · dai contanti al conto") : ""}
            {tx.note ? ` · ${tx.note}` : ""}
          </span>
        </span>
        <span className="font-display shrink-0 text-lg font-semibold tabular-nums" style={{ color }}>
          {hidden ? fmt(0, true) : transfer && scope === "tutto" ? fmt(tx.amountCents, false) : `${positive ? "+" : "−"}${fmt(Math.abs(v), false)}`}
        </span>
      </button>
      {open && !confirm && (
        <div className="mt-2 flex flex-wrap gap-1.5 pl-12">
          <button type="button" className="btn !py-1.5 text-sm" onClick={() => actions.onEdit(tx)}><Pencil size={14} aria-hidden /> Modifica</button>
          <button type="button" className="btn !py-1.5 text-sm text-[var(--expense)]" onClick={() => setConfirm(true)}><Trash2 size={14} aria-hidden /> Elimina</button>
        </div>
      )}
      {open && confirm && (
        <div className="mt-2 flex flex-wrap items-center gap-2 pl-12">
          {tx.ruleId && actions.activeRule(tx.ruleId) ? (
            <>
              <span className="w-full text-sm">Eliminare solo questo o tutto l'abbonamento?</span>
              <button type="button" className="btn !py-1.5 text-sm" onClick={() => actions.onDelete(tx)}>Solo questo</button>
              <button type="button" className="btn btn-danger !py-1.5 text-sm" onClick={() => actions.onDeleteRule(tx.ruleId!)}>Tutto l'abbonamento</button>
              <button type="button" className="btn !py-1.5 text-sm" onClick={() => setConfirm(false)}>No</button>
            </>
          ) : (
            <>
              <span className="text-sm">Eliminare questo movimento?</span>
              <button type="button" className="btn btn-danger !py-1.5 text-sm" onClick={() => actions.onDelete(tx)}>Sì, elimina</button>
              <button type="button" className="btn !py-1.5 text-sm" onClick={() => setConfirm(false)}>No</button>
            </>
          )}
        </div>
      )}
    </li>
  );
}

function MonthDetail({ list, scope, hidden, actions, month }: { list: Tx[]; scope: Scope; hidden: boolean; actions: RowActions; month: string }) {
  const [filter, setFilter] = useState<"tutte" | "entrate" | "uscite">("tutte");
  const [openRow, setOpenRow] = useState<string | null>(null);
  const wrap: RowActions = {
    ...actions,
    onDelete: (tx) => { actions.onDelete(tx); setOpenRow(null); },
    onEdit: (tx) => { actions.onEdit(tx); setOpenRow(null); },
    onDeleteRule: (id) => { actions.onDeleteRule(id); setOpenRow(null); },
  };
  const expenses = list.filter((t) => t.kind === "spesa");
  const totalExp = expenses.reduce((s, t) => s + t.amountCents, 0);
  const byCat = new Map<string, number>();
  for (const t of expenses) byCat.set(t.category, (byCat.get(t.category) ?? 0) + t.amountCents);
  const breakdown = [...byCat.entries()].sort((a, b) => b[1] - a[1]);
  const shown = list.filter((t) => {
    if (filter === "tutte") return true;
    const v = signed(t, scope);
    return filter === "entrate" ? v > 0 : v < 0;
  });
  return (
    <div className="border-t border-[var(--border)] px-3 pb-3 pt-3">
      {breakdown.length > 0 && (
        <section aria-label={`Spese di ${monthLabel(month)} per categoria`} className="rounded-[18px] bg-[var(--bg)] p-4">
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
        <h4 className="text-sm font-semibold">{list.length} {list.length === 1 ? "movimento" : "movimenti"}</h4>
        <div className="flex gap-1" role="group" aria-label="Filtra per tipo">
          {([["tutte", "Tutti"], ["entrate", "Entrate"], ["uscite", "Uscite"]] as const).map(([v, label]) => (
            <button key={v} type="button" aria-pressed={filter === v} onClick={() => setFilter(v)} className="filter-chip rounded-full px-3 py-1 text-xs font-medium" style={filter === v ? { background: "var(--text)", color: "var(--bg)" } : { background: "var(--surface-alt)", color: "var(--text)" }}>
              {label}
            </button>
          ))}
        </div>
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

function MonthBody({ month, list, scope, hidden, actions }: { month: string; list: Tx[]; scope: Scope; hidden: boolean; actions: RowActions }) {
  return list.length === 0 ? (
    <div className="flex flex-col items-center border-t border-[var(--border)] px-4 pb-5 pt-3 text-center">
      <Doodle kind="empty" size={84} className="empty-doodle" />
      <p className="mt-1 text-sm text-[var(--dim)]">Ancora nessun movimento questo mese.</p>
    </div>
  ) : (
    <MonthDetail list={list} scope={scope} hidden={hidden} actions={actions} month={month} />
  );
}

function MonthBlock({ month, title, list, scope, hidden, actions, badge }: { month: string; title: string; list: Tx[]; scope: Scope; hidden: boolean; actions: RowActions; badge?: string }) {
  const [open, setOpen] = useState(false);
  const t = totalsOf(list, scope);
  return (
    <section aria-label={monthLabel(month)} className="card overflow-hidden">
      <TendinaHead title={title} badge={badge} net={t.inc - t.exp} inc={t.inc} exp={t.exp} hidden={hidden} open={open} onToggle={() => setOpen((v) => !v)} />
      {open && <MonthBody month={month} list={list} scope={scope} hidden={hidden} actions={actions} />}
    </section>
  );
}

export function MonthCard({ ledger, scope, hidden, monthKey, actions }: { ledger: Ledger; scope: Scope; hidden: boolean; monthKey: string; actions: RowActions }) {
  const list = useMemo(
    () => liveTx(ledger).filter((t) => inScope(t, scope) && t.date.startsWith(monthKey)).sort((a, b) => b.date.localeCompare(a.date) || b.updatedAt - a.updatedAt),
    [ledger, scope, monthKey],
  );
  return (
    <>
    <h3 className="group-title mb-1.5 px-4">Movimenti</h3>
    <div className="mb-3" data-tour="mese">
      <MonthBlock month={monthKey} title={monthLabel(monthKey)} badge="in corso" list={list} scope={scope} hidden={hidden} actions={actions} />
    </div>
    </>
  );
}

export function HistoryLink({ ledger, scope, monthKey, onOpen }: { ledger: Ledger; scope: Scope; monthKey: string; onOpen: () => void }) {
  const count = useMemo(() => liveTx(ledger).filter((t) => inScope(t, scope) && t.date.slice(0, 7) < monthKey).length, [ledger, scope, monthKey]);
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

function YearLink({ year, months, scope, hidden, onOpen }: { year: string; months: { month: string; list: Tx[] }[]; scope: Scope; hidden: boolean; onOpen: () => void }) {
  const t = totalsOf(months.flatMap((m) => m.list), scope);
  const net = t.inc - t.exp;
  return (
    <button type="button" onClick={onOpen} className="card row-btn block w-full px-4 py-3.5 text-left">
      <span className="flex items-center gap-2">
        <span className="flex min-w-0 flex-1 items-baseline gap-2">
          <span className="truncate text-base font-semibold">{year}</span>
          <span className="shrink-0 whitespace-nowrap text-[13px] font-normal text-[var(--dim)]">{(() => { const n = months.reduce((a, m) => a + m.list.length, 0); return n === 1 ? "1 movimento" : `${n} movimenti`; })()}</span>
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

export function HistoryPage({ ledger, scope, year, onYear, hidden, monthKey, actions }: { ledger: Ledger; scope: Scope; year: string | null; onYear: (year: string) => void; hidden: boolean; monthKey: string; actions: RowActions }) {
  const all = useMemo(() => liveTx(ledger).filter((t) => inScope(t, scope)), [ledger, scope]);
  const rows = useMemo(() => all.filter((t) => t.date.slice(0, 7) < monthKey), [all, monthKey]);
  const [query, setQuery] = useState("");
  const [openRow, setOpenRow] = useState<string | null>(null);
  const results = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return [];
    return all
      .filter((t) => `${txTitle(t)} ${t.category} ${t.note} ${t.date} ${dayLabel(t.date)}`.toLowerCase().includes(q))
      .sort((a, b) => b.date.localeCompare(a.date) || b.updatedAt - a.updatedAt)
      .slice(0, 200);
  }, [all, query]);
  const years = useMemo(() => {
    const map = new Map<string, Map<string, Tx[]>>();
    for (const t of rows) {
      const y = t.date.slice(0, 4);
      const m = t.date.slice(0, 7);
      if (!map.has(y)) map.set(y, new Map());
      const ym = map.get(y)!;
      ym.set(m, [...(ym.get(m) ?? []), t]);
    }
    return [...map.entries()].sort((a, b) => b[0].localeCompare(a[0])).map(([year, months]) => ({
      year,
      months: [...months.entries()].sort((a, b) => b[0].localeCompare(a[0])).map(([month, list]) => ({ month, list: list.sort((a, b) => b.date.localeCompare(a.date) || b.updatedAt - a.updatedAt) })),
    }));
  }, [rows]);
  const wrap: RowActions = {
    ...actions,
    onDelete: (tx) => { actions.onDelete(tx); setOpenRow(null); },
    onEdit: (tx) => { actions.onEdit(tx); setOpenRow(null); },
    onDeleteRule: (id) => { actions.onDeleteRule(id); setOpenRow(null); },
  };
  if (year) {
    const y = years.find((x) => x.year === year);
    return (
      <div className="mx-auto max-w-2xl space-y-3">
        {y ? (
          y.months.map((m) => <MonthBlock key={m.month} month={m.month} title={monthName(m.month)} list={m.list} scope={scope} hidden={hidden} actions={actions} />)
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
        <input type="search" enterKeyHint="search" placeholder="Cerca movimenti" value={query} onChange={(e) => setQuery(e.target.value)} className="field !rounded-full !pl-10" />
      </label>
      {query.trim() !== "" ? (
        results.length === 0 ? (
          <div className="card flex flex-col items-center px-6 py-8 text-center">
            <Doodle kind="empty" size={90} className="empty-doodle" />
            <p className="mt-2 text-sm text-[var(--dim)]">Nessun movimento trovato.</p>
          </div>
        ) : (
          <>
            <p className="px-1 text-xs text-[var(--dim)]">{results.length === 1 ? "1 risultato" : `${results.length} risultati`} · {fmtSigned(results.reduce((s, t) => s + signed(t, scope), 0), hidden)}</p>
            <ul className="card divide-y divide-[var(--border)] overflow-hidden">
              {results.map((tx) => <TxRow key={tx.id} tx={tx} scope={scope} hidden={hidden} showMonth open={openRow === tx.id} onToggle={() => setOpenRow((c) => (c === tx.id ? null : tx.id))} actions={wrap} />)}
            </ul>
          </>
        )
      ) : years.length === 0 ? (
        <div className="card flex flex-col items-center px-6 py-10 text-center">
          <Doodle kind="calendar" size={110} className="empty-doodle" />
          <p className="mt-2 text-sm text-[var(--dim)]">Quando un mese finisce, i suoi movimenti compaiono qui.</p>
        </div>
      ) : (
        years.map((y) => <YearLink key={y.year} year={y.year} months={y.months} scope={scope} hidden={hidden} onOpen={() => onYear(y.year)} />)
      )}
    </div>
  );
}
