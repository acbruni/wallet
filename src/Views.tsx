import { useLayoutEffect, useMemo, useRef, useState, type CSSProperties, type ReactNode } from "react";
import { ArrowDownLeft, ArrowUpRight, Check, ChevronDown, ChevronRight, Copy, Eye, EyeOff, Landmark, Plus, Repeat, Share2 } from "lucide-react";
import { balanceAt, forecastAt, liveRules, liveTx, monthlyCost, monthsFor, nextDateOf } from "./finance";
import { Doodle, NavIcon, type DoodleKind } from "./Doodle";
import { HistoryLink, keptMonth, MonthCard, type RowActions } from "./History";
import { accountIdOf, accountOf, activeBankAccounts, formatIban, todayLocal, type Account, type BankAccount, type Ledger, type MoneyKind, type Rule } from "./ledger";
import { dateFormat, fmt, monthName, SwipeRow } from "./ui";

export type Tab = "conto" | "contanti" | "salvadanaio" | "viaggi";

export type ViewProps = {
  ledger: Ledger;
  hidden: boolean;
  setHidden: (fn: (v: boolean) => boolean) => void;
  monthKey: string;
  actions: RowActions;
  focusMonth: string | null;
  onAdd: (kind: MoneyKind, account: Account, accountId?: string) => void;
  onRule: (rule: Rule | null, accountId?: string) => void;
  onDeleteRule: (rule: Rule) => void;
  onHistory: (scope: string) => void;
};

const shortDate = (iso: string) => dateFormat({ day: "numeric", month: "short" }).format(new Date(`${iso}T00:00:00`));
const endOfMonth = (key: string) => {
  const [y = 1970, m = 1] = key.split("-").map(Number);
  return `${key}-${String(new Date(y, m, 0).getDate()).padStart(2, "0")}`;
};
function EyeButton({ hidden, setHidden, small = false }: { hidden: boolean; setHidden: ViewProps["setHidden"]; small?: boolean }) {
  return (
    <button
      type="button"
      onClick={() => setHidden((v) => !v)}
      aria-pressed={hidden}
      aria-label={hidden ? "Mostra gli importi" : "Nascondi gli importi"}
      className={`icon-btn flex shrink-0 items-center justify-center rounded-full bg-[var(--surface-alt)] ${small ? "h-8 w-8" : "h-11 w-11"}`}
    >
      {hidden ? <EyeOff size={small ? 16 : 21} aria-hidden /> : <Eye size={small ? 16 : 21} aria-hidden />}
    </button>
  );
}

export function Hero({ label, cents, hidden, setHidden, doodle, sub, children }: { label: string; cents: number; hidden: boolean; setHidden: ViewProps["setHidden"]; doodle: DoodleKind; sub?: ReactNode; children?: ReactNode }) {
  return (
    <section aria-label={label} data-tour="saldo" className="card hero overflow-hidden px-5 pb-5 pt-4">
      <div className="flex items-center gap-4">
        <div className="min-w-0 flex-1">
          <p className="flex items-center gap-2 text-sm font-medium text-[var(--dim)]">
            <span className="truncate">{label}</span>
            <EyeButton hidden={hidden} setHidden={setHidden} small />
          </p>
          <FitAmount
            text={fmt(cents, hidden)}
            base={40}
            className="font-display mt-1 py-0.5 font-semibold leading-none tabular-nums"
            style={{ color: hidden ? "var(--dim)" : cents < 0 ? "var(--expense)" : "var(--text)" }}
          />
          {sub}
        </div>
        <Doodle kind={doodle} size={96} className="hero-art" />
      </div>
      {children}
    </section>
  );
}

function IbanRow({ iban, name }: { iban: string; name: string }) {
  const [done, setDone] = useState(false);
  const canShare = typeof navigator !== "undefined" && typeof navigator.share === "function";
  const text = formatIban(iban);
  const send = async () => {
    if (canShare) {
      try { await navigator.share({ title: `IBAN ${name}`, text }); } catch {}
      return;
    }
    try {
      await navigator.clipboard.writeText(iban);
      setDone(true);
      setTimeout(() => setDone(false), 2000);
    } catch {}
  };
  return (
    <div className="mt-3 flex items-center gap-2 rounded-2xl bg-[var(--surface-alt)] py-2 pl-3.5 pr-2">
      <div className="min-w-0 flex-1">
        <p className="text-[11px] font-semibold uppercase tracking-wider text-[var(--dim)]">IBAN</p>
        <p className="select-all break-words text-[14px] font-medium leading-snug tabular-nums">{text}</p>
      </div>
      <button
        type="button"
        onClick={send}
        aria-label={canShare ? "Condividi IBAN" : done ? "IBAN copiato" : "Copia IBAN"}
        className="icon-btn flex h-9 w-9 shrink-0 items-center justify-center rounded-full"
        style={{ background: "var(--accent)", color: "var(--on-accent)" }}
      >
        {canShare ? <Share2 size={16} aria-hidden /> : done ? <Check size={16} aria-hidden /> : <Copy size={16} aria-hidden />}
      </button>
    </div>
  );
}

export function Stat({ label, cents, hidden, tone, icon }: { label: string; cents: number; hidden: boolean; tone: "in" | "out" | "neutral"; icon: ReactNode }) {
  const bg = tone === "in" ? "var(--income-soft)" : tone === "out" ? "var(--expense-soft)" : "var(--surface-alt)";
  const fg = tone === "in" ? "var(--income)" : tone === "out" ? "var(--expense)" : "var(--dim)";
  return (
    <div className="stat min-w-0 rounded-2xl px-3 py-2.5" style={{ background: bg }}>
      <p className="flex items-center gap-1 truncate text-xs font-medium" style={{ color: fg }}>{icon} {label}</p>
      <FitAmount text={fmt(cents, hidden)} base={20} min={11} className="font-display mt-0.5 font-semibold tabular-nums" style={{ color: hidden ? "var(--dim)" : fg }} />
    </div>
  );
}

function CardTitle({ icon, title, action }: { icon: ReactNode; title: string; action?: ReactNode }) {
  return (
    <div className="flex items-center gap-2">
      <h2 className="flex min-w-0 flex-1 items-center gap-2 text-base font-semibold">
        {icon}
        <span className="truncate">{title}</span>
      </h2>
      {action}
    </div>
  );
}

export function GroupHead({ label, eye }: { label: string; eye?: Pick<ViewProps, "hidden" | "setHidden"> }) {
  return (
    <div className={`flex items-center justify-between pl-4 pr-1 ${eye ? "mb-1 mt-3" : "mb-1.5 mt-4"}`}>
      <h3 className="group-title">{label}</h3>
      {eye && <EyeButton hidden={eye.hidden} setHidden={eye.setHidden} small />}
    </div>
  );
}

export function NewCard({ doodle, title, lines, tour, onClick }: { doodle: DoodleKind; title: string; lines: string[]; tour: string; onClick: () => void }) {
  return (
    <button type="button" onClick={onClick} data-tour={tour} className="card hero new-card flex w-full items-center gap-2 overflow-hidden py-3 pl-2 pr-4 text-left">
      <span className="flex h-[63px] w-[84px] shrink-0 items-center justify-center"><Doodle kind={doodle} size={doodle === "travel" ? 66 : 84} className="hero-art" /></span>
      <span className="min-w-0 flex-1">
        <span className="block text-[20px] font-semibold leading-tight">{title}</span>
        {lines.map((l) => <span key={l} className="mt-0.5 block text-sm text-[var(--dim)]">{l}</span>)}
      </span>
      <span aria-hidden className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-[var(--surface)] text-[var(--tint-ink)] shadow-sm">
        <Plus size={22} />
      </span>
    </button>
  );
}

export function AddCard({ title, onClick, flush = false }: { title: string; onClick: () => void; flush?: boolean }) {
  return (
    <button type="button" onClick={onClick} data-tour="aggiungi" className={`card add-card ${flush ? "" : "mb-3"} flex w-full items-center gap-3 px-4 py-3.5 text-left`}>
      <span
        className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full shadow-sm"
        style={{ background: "var(--accent)", color: "var(--on-accent)" }}
      >
        <Plus size={21} aria-hidden />
      </span>
      <span className="min-w-0 flex-1 text-base font-semibold">{title}</span>
      <ChevronRight size={20} aria-hidden className="shrink-0 text-[var(--dim)]" />
    </button>
  );
}

function FixedAddButton({ onClick }: { onClick: () => void }) {
  return (
    <button type="button" onClick={onClick} data-tour="aggiungi" className="m3-add-fixed">
      <Plus size={22} aria-hidden />
      <span>Nuovo movimento</span>
    </button>
  );
}

function PageLayout({ side, main }: { side: ReactNode; main: ReactNode }) {
  return (
    <div className="grid gap-3 lg:grid-cols-[minmax(340px,420px)_1fr] lg:gap-8">
      <div className="min-w-0 space-y-3">{side}</div>
      <div className="min-w-0 space-y-3">{main}</div>
    </div>
  );
}

function RuleRow({ rule, next, hidden, onClick, onDelete }: { rule: Rule; next: string | null; hidden: boolean; onClick: () => void; onDelete: () => void }) {
  const when = rule.every === "anno" ? "ogni anno" : "ogni mese";
  return (
    <SwipeRow onDelete={onDelete}>
      <button type="button" onClick={onClick} className="row-btn flex w-full items-center gap-3 px-4 py-2.5 text-left">
        <span
          aria-hidden
          className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-sm font-semibold"
          style={{ background: "var(--expense-soft)", color: "var(--expense)" }}
        >
          {(rule.note || rule.category).charAt(0).toUpperCase()}
        </span>
        <span className="min-w-0 flex-1">
          <span className="block truncate text-[15px] font-medium">{rule.note || rule.category}</span>
          <span className="block truncate text-[13px] text-[var(--dim)]">{rule.category} · {when}</span>
        </span>
        <span className="shrink-0 text-right">
          <span className="font-display block text-lg font-semibold tabular-nums" style={{ color: hidden ? "var(--dim)" : "var(--expense)" }}>
            {hidden ? fmt(0, true) : `−${fmt(rule.amountCents, false)}`}
          </span>
          {next && <span className="block text-[12px] text-[var(--dim)]">prossimo {shortDate(next)}</span>}
        </span>
      </button>
    </SwipeRow>
  );
}

function AccountContent({ p, account, single }: { p: ViewProps; account: BankAccount; single: boolean }) {
  const { ledger, hidden, monthKey } = p;
  const today = todayLocal();
  const balance = balanceAt(ledger, account.id, today);
  const endBalance = forecastAt(ledger, account.id, endOfMonth(monthKey));
  const rules = useMemo(
    () =>
      liveRules(ledger)
        .filter((r) => r.active && r.kind === "spesa" && accountIdOf(r) === account.id)
        .sort((a, b) => (nextDateOf(a, ledger.transactions) ?? "9").localeCompare(nextDateOf(b, ledger.transactions) ?? "9")),
    [ledger, account.id],
  );
  const monthlyOut = rules.reduce((s, r) => s + monthlyCost(r), 0);
  const cur = useMemo(() => monthsFor(liveTx(ledger), account.id, monthKey).current, [ledger, account.id, monthKey]);
  const subs = (cls: string) => (
          <section aria-label="Abbonamenti" data-tour="abbonamenti" className={`card overflow-hidden ${cls}`}>
            <div className="px-4 pb-3 pt-4">
              <CardTitle
                icon={<Repeat size={17} aria-hidden />}
                title="Abbonamenti"
                action={
                  <span className="flex items-center gap-2">
                    {rules.length > 0 && <span className="text-sm tabular-nums text-[var(--dim)]">{fmt(monthlyOut, hidden)}/mese</span>}
                    <button type="button" onClick={() => p.onRule(null, account.id)} aria-label="Nuovo abbonamento" className="icon-btn flex h-8 w-8 items-center justify-center rounded-full bg-[var(--surface-alt)]">
                      <Plus size={17} aria-hidden />
                    </button>
                  </span>
                }
              />
            </div>
            {rules.length > 0 && (
              <ul className="divide-y divide-[var(--border)] border-t border-[var(--border)]">
                {rules.map((r) => <RuleRow key={r.id} rule={r} next={nextDateOf(r, ledger.transactions)} hidden={hidden} onClick={() => p.onRule(r)} onDelete={() => p.onDeleteRule(r)} />)}
              </ul>
            )}
          </section>
  );

  return (
    <PageLayout
      side={
        <>
          <Hero label={single ? "Conto" : account.name} cents={balance} hidden={hidden} setHidden={p.setHidden} doodle="wallet">
            <div className="mt-4 grid grid-cols-2 gap-2">
              <Stat label={`Entrate · ${monthName(monthKey).toLowerCase()}`} cents={cur.inc} hidden={hidden} tone="in" icon={<ArrowUpRight size={14} aria-hidden />} />
              <Stat label={`Uscite · ${monthName(monthKey).toLowerCase()}`} cents={cur.exp} hidden={hidden} tone="out" icon={<ArrowDownLeft size={14} aria-hidden />} />
            </div>
            <p className="mt-3 flex items-center justify-between gap-2 px-3 text-sm text-[var(--dim)]">
              <span>Previsto a fine mese</span>
              <span className="font-semibold tabular-nums" style={{ color: hidden ? "var(--dim)" : endBalance < 0 ? "var(--expense)" : "var(--text)" }}>{fmt(endBalance, hidden)}</span>
            </p>
            {account.iban && <IbanRow iban={account.iban} name={account.name} />}
          </Hero>

          <AddCard flush title="Aggiungi movimento" onClick={() => p.onAdd("spesa", "conto", account.id)} />
          {subs("")}
        </>
      }
      main={
        <div>
          <FixedAddButton onClick={() => p.onAdd("spesa", "conto", account.id)} />
          <MonthCard ledger={ledger} scope={account.id} hidden={hidden} monthKey={monthKey} actions={p.actions} />
          <HistoryLink ledger={ledger} scope={account.id} monthKey={monthKey} onOpen={() => p.onHistory(account.id)} />
        </div>
      }
    />
  );
}

export function AccountView(p: ViewProps) {
  const accounts = activeBankAccounts(p.ledger);
  const [openId, setOpenId] = useState<string | null | undefined>(() => keptMonth()?.split("/")[0]);
  if (accounts.length === 1) return <AccountContent p={p} account={accounts[0]!} single />;
  const open = accounts.some((a) => a.id === openId) ? openId : null;
  return (
    <div className="space-y-4">
      {accounts.map((account) => {
        const isOpen = account.id === open;
        const balance = balanceAt(p.ledger, account.id, todayLocal());
        return (
          <section key={account.id} aria-label={account.name} className="card overflow-hidden">
            <button
              type="button"
              aria-expanded={isOpen}
              onClick={() => setOpenId(isOpen ? null : account.id)}
              className="row-btn flex w-full items-center gap-3.5 px-4 py-4 text-left"
            >
              <span className="settings-icon flex h-[38px] w-[38px] shrink-0 items-center justify-center rounded-[11px] text-white" aria-hidden>
                <Landmark size={19} />
              </span>
              <span className="min-w-0 flex-1 truncate text-[17px] font-semibold">{account.name}</span>
              <span className="font-display shrink-0 text-lg font-semibold tabular-nums" style={{ color: p.hidden ? "var(--dim)" : balance < 0 ? "var(--expense)" : "var(--text)" }}>
                {fmt(balance, p.hidden)}
              </span>
              <ChevronDown size={20} aria-hidden className="shrink-0 text-[var(--dim)] transition-transform" style={isOpen ? { transform: "rotate(180deg)" } : undefined} />
            </button>
            {isOpen && (
              <div className="border-t border-[var(--border)] p-4">
                <AccountContent p={p} account={account} single={false} />
              </div>
            )}
          </section>
        );
      })}
    </div>
  );
}

export function CashView(p: ViewProps) {
  const { ledger, hidden, monthKey } = p;
  const balance = balanceAt(ledger, "contanti", todayLocal());
  const month = useMemo(() => {
    let inc = 0;
    let exp = 0;
    for (const t of liveTx(ledger)) {
      if (!t.date.startsWith(monthKey) || accountOf(t) !== "contanti" || t.kind === "trasferimento") continue;
      if (t.kind === "entrata") inc += t.amountCents;
      else exp += t.amountCents;
    }
    return { inc, exp };
  }, [ledger, monthKey]);
  const m = monthName(monthKey).toLowerCase();

  return (
    <PageLayout
      side={
        <Hero label="Contanti" cents={balance} hidden={hidden} setHidden={p.setHidden} doodle="cash">
          <div className="mt-4 grid grid-cols-2 gap-2">
            <Stat label={`Entrate · ${m}`} cents={month.inc} hidden={hidden} tone="in" icon={<ArrowUpRight size={14} aria-hidden />} />
            <Stat label={`Uscite · ${m}`} cents={month.exp} hidden={hidden} tone="out" icon={<ArrowDownLeft size={14} aria-hidden />} />
          </div>
        </Hero>
      }
      main={
        <div>
          <AddCard title="Aggiungi movimento" onClick={() => p.onAdd("spesa", "contanti")} />
          <FixedAddButton onClick={() => p.onAdd("spesa", "contanti")} />
          <MonthCard ledger={ledger} scope="contanti" hidden={hidden} monthKey={monthKey} actions={p.actions} />
          <HistoryLink ledger={ledger} scope="contanti" monthKey={monthKey} onOpen={() => p.onHistory("contanti")} />
        </div>
      }
    />
  );
}

export const TABS: { id: Tab; label: string; icon: (s: number) => ReactNode }[] = [
  { id: "conto", label: "Conto", icon: (s) => <NavIcon kind="conto" size={s} /> },
  { id: "contanti", label: "Contanti", icon: (s) => <NavIcon kind="contanti" size={s} /> },
  { id: "salvadanaio", label: "Salvadanaio", icon: (s) => <NavIcon kind="salvadanaio" size={s} /> },
  { id: "viaggi", label: "Viaggi", icon: (s) => <NavIcon kind="viaggi" size={s} /> },
];

export function FitAmount({ text, base, min = 14, className = "", style }: { text: string; base: number; min?: number; className?: string; style?: CSSProperties }) {
  const ref = useRef<HTMLSpanElement>(null);
  const [size, setSize] = useState(base);
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    const fit = () => {
      el.style.fontSize = `${base}px`;
      const ratio = el.clientWidth > 0 ? el.clientWidth / el.scrollWidth : 1;
      const next = ratio < 1 ? Math.max(min, Math.floor(base * ratio * 0.98)) : base;
      el.style.fontSize = `${next}px`;
      setSize(next);
    };
    fit();
    const ro = new ResizeObserver(fit);
    ro.observe(el);
    const fonts = document.fonts;
    void fonts?.ready.then(fit);
    fonts?.addEventListener?.("loadingdone", fit);
    return () => {
      ro.disconnect();
      fonts?.removeEventListener?.("loadingdone", fit);
    };
  }, [text, base, min]);
  return (
    <span ref={ref} className={`block min-w-0 overflow-hidden whitespace-nowrap ${className}`} style={{ ...style, fontSize: size }}>
      {text}
    </span>
  );
}
