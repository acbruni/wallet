import { useCallback, useEffect, useMemo, useState } from "react";
import { ChevronLeft, Cloud, CloudOff, LoaderCircle, TriangleAlert } from "lucide-react";
import { RuleForm, TransferForm, type RuleDraft, type TransferDraft } from "./Forms";
import { Doodle, NavIcon } from "./Doodle";
import { liveTx } from "./finance";
import { HistoryPage, type RowActions } from "./History";
import { accountIdOf, accountOf, activeBankAccounts, bankIdOf, dayInMonth, todayLocal, uid, type Account, type MoneyKind, type Rule, type Tx } from "./ledger";
import { applyIcons, haptic, standalone } from "./platform";
import { adoptPrefs } from "./palette";
import { PiggyView } from "./Piggy";
import { PullToRefresh } from "./PullToRefresh";
import { SETTINGS_TITLE, SettingsView, type SettingsPage } from "./Settings";
import { TokenAlert } from "./TokenAlert";
import { Tour } from "./Tour";
import { TxForm, type TxDraft } from "./TxForm";
import { Sheet } from "./ui";
import { useLedger, type SyncStatus } from "./useLedger";
import { AccountView, CashView, TABS, type Tab, type ViewProps } from "./Views";

type Section = Tab | "impostazioni";
type Route = { tab: Section; sub: SettingsPage; history?: string; year?: string };

const PAGE_TITLE: Record<Section, string> = {
  conto: "Conto",
  contanti: "Contanti",
  salvadanaio: "Salvadanaio",
  impostazioni: "Impostazioni",
};

const readRoute = (): Route => {
  const [head = "", sub = "", arg = "", extra = ""] = location.hash.replace(/^#\/?/, "").split("/");
  if (head === "impostazioni") {
    if (sub === "conto" && arg) return { tab: "impostazioni", sub: `conto/${arg}` as SettingsPage };
    return { tab: "impostazioni", sub: (sub in SETTINGS_TITLE ? sub : null) as SettingsPage };
  }
  const t = TABS.find((x) => x.id === head)?.id ?? "conto";
  if (t === "contanti" && sub === "storico") return { tab: t, sub: null, history: "contanti", year: /^\d{4}$/.test(arg) ? arg : undefined };
  if (t === "conto" && sub === "storico") return { tab: t, sub: null, history: arg || "conto-1", year: /^\d{4}$/.test(extra) ? extra : undefined };
  return { tab: t, sub: null };
};

const settingsTitle = (sub: SettingsPage): string =>
  sub?.startsWith("conto/") ? (SETTINGS_TITLE.conto ?? "") : sub ? (SETTINGS_TITLE[sub] ?? "") : "";
const readTab = () => readRoute().tab;

function syncInfo(status: SyncStatus) {
  return {
    local: { icon: <CloudOff size={17} aria-hidden />, text: "Solo su questo dispositivo", color: "var(--dim)" },
    syncing: { icon: <LoaderCircle size={17} aria-hidden className="animate-spin" />, text: "Sincronizzo…", color: "var(--dim)" },
    synced: { icon: <Cloud size={17} aria-hidden />, text: "Sincronizzato con GitHub", color: "var(--accent)" },
    offline: { icon: <CloudOff size={17} aria-hidden />, text: "Offline", color: "var(--dim)" },
    error: { icon: <TriangleAlert size={17} aria-hidden />, text: "Errore di sincronizzazione", color: "var(--expense)" },
  }[status.state];
}

type Modal =
  | { type: "tx"; editing: Tx | null; kind: MoneyKind; account: Account; accountId?: string }
  | { type: "rule"; editing: Rule | null; accountId?: string }
  | { type: "transfer"; editing: Tx }
  | null;

export function App() {
  const { ledger, update, config, setConfig, status, syncNow, deleteAll, monthKey } = useLedger();
  const prefsAt = ledger.prefs?.updatedAt ?? 0;
  useEffect(() => {
    if (ledger.prefs && adoptPrefs(ledger.prefs)) {
      applyIcons();
      window.dispatchEvent(new Event("ees-aspetto"));
    }
  }, [prefsAt]);
  const [route, setRoute] = useState<Route>(readRoute);
  const { tab, sub, history: historyScope, year: historyYear } = route;
  const [hidden, setHidden] = useState(true);
  const [modal, setModal] = useState<Modal>(null);
  const [focus, setFocus] = useState<string | null>(null);
  const [tour, setTour] = useState(false);
  const [welcome, setWelcome] = useState(() => {
    try {
      return !config && ledger.transactions.length === 0 && !localStorage.getItem("ees.welcome");
    } catch {
      return false;
    }
  });

  useEffect(() => {
    const onHash = () => setRoute(readRoute());
    window.addEventListener("hashchange", onHash);
    return () => window.removeEventListener("hashchange", onHash);
  }, []);
  const accounts = useMemo(() => activeBankAccounts(ledger), [ledger]);
  const pageTitle = tab === "conto" && accounts.length > 1 ? "Conti" : PAGE_TITLE[tab];
  useEffect(() => {
    document.title = tab === "conto" && !sub ? "Wallet" : `${sub ? settingsTitle(sub) : pageTitle} · Wallet`;
  }, [tab, sub, pageTitle]);

  const go = useCallback((t: string) => {
    if (`#/${t}` === location.hash) return window.scrollTo({ top: 0, behavior: "smooth" });
    location.hash = `/${t}`;
    setRoute(readRoute());
    window.scrollTo({ top: 0 });
  }, []);

  const closeWelcome = (openSettings: boolean) => {
    try { localStorage.setItem("ees.welcome", "1"); } catch {}
    setWelcome(false);
    if (openSettings) go("impostazioni/github");
  };

  const rows = useMemo(() => liveTx(ledger), [ledger]);
  const usedCategories = useMemo(() => {
    const e = new Set<string>();
    const s = new Set<string>();
    for (const t of rows) {
      if (t.kind === "entrata") e.add(t.category);
      else if (t.kind === "spesa") s.add(t.category);
    }
    for (const r of ledger.rules) if (!r.deleted) (r.kind === "entrata" ? e : s).add(r.category);
    const sort = (x: Set<string>) => [...x].sort((a, b) => a.localeCompare(b, "it"));
    return { entrata: sort(e), spesa: sort(s) };
  }, [rows, ledger.rules]);

  const openAdd = useCallback((kind: MoneyKind = "spesa", account?: Account, accountId?: string) => {
    setModal({
      type: "tx",
      editing: null,
      kind,
      account: account ?? (readTab() === "contanti" ? "contanti" : "conto"),
      accountId,
    });
  }, []);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const t = e.target as HTMLElement;
      if (e.metaKey || e.ctrlKey || e.altKey || t.closest("input, textarea, select") || document.querySelector("[role=dialog]")) return;
      const k = e.key.toLowerCase();
      if (k === "n") { e.preventDefault(); openAdd("spesa"); }
      else if (k === "e") { e.preventDefault(); openAdd("entrata"); }
      else if (k === "/") {
        e.preventDefault();
        go(tab === "contanti" ? "contanti/storico" : `conto/storico/${activeBankAccounts(ledger)[0]?.id ?? "conto-1"}`);
        window.setTimeout(() => document.querySelector<HTMLInputElement>('input[type="search"]')?.focus(), 80);
      }
      else if (k === "h") setHidden((v) => !v);
      else if (["1", "2", "3"].includes(k)) go(TABS[Number(k) - 1]!.id);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [openAdd, go]);

  const done = (date?: string) => {
    haptic(12);
    if (date) setFocus(`${date.slice(0, 7)}#${Date.now()}`);
    setModal(null);
  };

  const saveTx = (d: TxDraft, editing: Tx | null) => {
    const now = Date.now();
    if (editing) {
      update((l) => ({
        ...l,
        transactions: l.transactions.map((t) =>
          t.id === editing.id
            ? { ...t, kind: d.kind, account: d.account, accountId: d.accountId, amountCents: d.amountCents, category: d.category, date: d.date, note: d.note, edited: t.ruleId ? true : undefined, updatedAt: now }
            : t,
        ),
      }));
    } else {
      update((l) => ({
        ...l,
        transactions: [
          ...l.transactions,
          {
            id: uid(),
            kind: d.kind,
            account: d.account,
            accountId: d.accountId,
            amountCents: d.amountCents,
            category: d.category,
            date: d.date,
            note: d.note,
            ruleId: null,
            recurrenceMonth: null,
            updatedAt: now,
          },
        ],
      }));
    }
    done(d.date);
  };

  const saveRule = (d: RuleDraft, editing: Rule | null, accountId?: string) => {
    const now = Date.now();
    const day = Number(d.date.slice(8, 10)) || 1;
    const base = { kind: "spesa" as const, every: d.every, amountCents: d.amountCents, category: d.category, note: d.name, day };
    if (!editing) {
      update((l) => ({
        ...l,
        rules: [...l.rules, { id: uid(), account: "conto", accountId: accountId ?? activeBankAccounts(l)[0]!.id, active: true, updatedAt: now, startMonth: d.date.slice(0, 7), ...base }],
      }));
      return done();
    }
    const all = d.scope === "tutto";
    const startMonth = all ? (d.every === "anno" ? `${editing.startMonth.slice(0, 4)}-${d.date.slice(5, 7)}` : editing.startMonth) : d.date.slice(0, 7);
    const step = d.every === "anno" ? 12 : 1;
    const scheduled = (month: string) => {
      if (month < startMonth) return false;
      const [y1 = 0, m1 = 0] = startMonth.split("-").map(Number);
      const [y2 = 0, m2 = 0] = month.split("-").map(Number);
      return ((y2 - y1) * 12 + (m2 - m1)) % step === 0;
    };
    const today = todayLocal();
    update((l) => ({
      ...l,
      rules: l.rules.map((r) => (r.id === editing.id ? { ...r, ...base, startMonth, active: true, updatedAt: now } : r)),
      transactions: l.transactions.map((t) => {
        if (t.ruleId !== editing.id || t.deleted || t.edited || (!all && t.date <= today)) return t;
        const month = t.recurrenceMonth ?? t.date.slice(0, 7);
        if (!scheduled(month)) return { ...t, deleted: true, updatedAt: now };
        return { ...t, amountCents: d.amountCents, category: d.category, note: d.name, date: dayInMonth(month, day), updatedAt: now };
      }),
    }));
    done();
  };

  const saveTransfer = (d: TransferDraft, editing: Tx) => {
    const fields = {
      account: (d.direction === "prelievo" ? "contanti" : "conto") as Account,
      accountId: bankIdOf(editing),
      amountCents: d.amountCents,
      category: d.direction === "prelievo" ? "Prelievo" : "Versamento",
      date: d.date,
      note: d.note,
      updatedAt: Date.now(),
    };
    update((l) => ({ ...l, transactions: l.transactions.map((t) => (t.id === editing.id ? { ...t, ...fields } : t)) }));
    done(d.date);
  };

  const deleteRule = (ruleId: string) => {
    const now = Date.now();
    update((l) => ({
      ...l,
      rules: l.rules.map((r) => (r.id === ruleId ? { ...r, active: false, deleted: true, updatedAt: now } : r)),
      transactions: l.transactions.map((t) => (t.ruleId === ruleId && !t.deleted ? { ...t, deleted: true, updatedAt: now } : t)),
    }));
    haptic(12);
  };

  const actions: RowActions = {
    onEdit: (tx) =>
      setModal(
        tx.kind === "trasferimento"
          ? { type: "transfer", editing: tx }
          : { type: "tx", editing: tx, kind: tx.kind, account: accountOf(tx), accountId: accountIdOf(tx) },
      ),
    onDelete: (tx) => {
      update((l) => ({ ...l, transactions: l.transactions.map((t) => (t.id === tx.id ? { ...t, deleted: true, updatedAt: Date.now() } : t)) }));
      haptic(12);
    },
    onDeleteRule: (id) => deleteRule(id),
    activeRule: (id) => !!ledger.rules.find((r) => r.id === id && r.active && !r.deleted),
  };

  const viewProps: ViewProps = {
    ledger,
    hidden,
    setHidden,
    monthKey,
    actions,
    focusMonth: focus,
    onAdd: openAdd,
    onRule: (rule, accountId) => setModal({ type: "rule", editing: rule, accountId }),
    onHistory: (scope) => go(scope === "contanti" ? "contanti/storico" : `conto/storico/${scope}`),
  };

  const sync = syncInfo(status);
  const onSync = () => (config ? void syncNow() : go("impostazioni/github"));

  return (
    <div className="app min-h-[100dvh] text-[var(--text)]">
      <div className="top-fade pointer-events-none fixed inset-x-0 top-0 z-20" aria-hidden />
      <div className="header-fade pointer-events-none fixed inset-x-0 top-0 z-20 h-[calc(env(safe-area-inset-top)+4.75rem)]" aria-hidden />
      <header className="appbar sticky top-[max(0.5rem,env(safe-area-inset-top))] z-30 mx-3 mt-[max(0.5rem,env(safe-area-inset-top))] flex items-center gap-2 sm:mx-auto sm:max-w-xl lg:max-w-6xl lg:gap-3">
        <div className="topbar flex min-w-0 flex-1 items-center gap-1 rounded-full p-1.5 lg:grid lg:grid-cols-[1fr_auto_1fr] lg:pl-5">
          <span className="brand-name hidden text-[18px] font-semibold tracking-tight lg:block">Wallet</span>
          <nav aria-label="Sezioni" className="top-nav flex min-w-0 flex-1 items-center justify-between gap-0.5 lg:flex-none lg:justify-center lg:gap-1">
            {[...TABS.map((t) => ({ id: t.id as Section, label: t.label, icon: t.icon })), { id: "impostazioni" as Section, label: "Impostazioni", icon: (n: number) => <NavIcon kind="impostazioni" size={n} /> }].map((t) => (
              <a
                key={t.id}
                href={`#/${t.id}`}
                onClick={(e) => { e.preventDefault(); haptic(6); go(t.id); }}
                aria-current={tab === t.id ? "page" : undefined}
                aria-label={t.label}
                className="nav-tab"
              >
                <span className="nav-icon relative">
                  {t.icon(20)}
                  {t.id === "impostazioni" && status.state === "error" && <span aria-hidden className="absolute -right-1 -top-0.5 h-2 w-2 rounded-full bg-[var(--expense)]" />}
                </span>
                <span className="nav-label">{t.label}</span>
              </a>
            ))}
          </nav>
          <button
            type="button"
            onClick={onSync}
            aria-label={sync.text}
            title={status.state === "error" ? status.message : sync.text}
            className="icon-btn hidden h-10 w-10 shrink-0 items-center justify-center justify-self-end rounded-full lg:flex"
            style={{ color: sync.color }}
          >
            {sync.icon}
          </button>
        </div>
      </header>

      <main className="mx-auto w-full max-w-6xl px-4 pb-[calc(env(safe-area-inset-bottom)+3rem)] pt-4 lg:px-8 lg:pb-12 lg:pt-6">
        <div className="page-head mb-3 px-1 text-center">
          <div className="min-w-0">
            {historyScope && (
              <a href={`#/${tab}`} onClick={(e) => { e.preventDefault(); history.length > 1 ? history.back() : go(tab); }} className="mb-1 hidden items-center text-left text-[16px] text-[var(--accent)] lg:flex">
                <ChevronLeft size={20} aria-hidden /> {historyYear ? "Storico" : PAGE_TITLE[tab]}
              </a>
            )}
            {sub && (
              <a href="#/impostazioni" onClick={(e) => { e.preventDefault(); history.length > 1 ? history.back() : go("impostazioni"); }} className="mb-1 hidden items-center text-left text-[16px] text-[var(--accent)] lg:flex">
                <ChevronLeft size={20} aria-hidden /> Impostazioni
              </a>
            )}
            <h1 className="page-title font-display relative mx-auto inline-block text-[32px] font-bold leading-tight tracking-tight">
              {historyScope ? (historyYear ?? "Storico") : sub ? settingsTitle(sub) : pageTitle}
            </h1>
          </div>
        </div>

        <div key={`${tab}/${sub ?? ""}/${historyScope ?? ""}/${historyYear ?? ""}`} className="view">
          {historyScope && (
            <HistoryPage
              ledger={ledger}
              scope={historyScope}
              year={historyYear ?? null}
              onYear={(y) => go(historyScope === "contanti" ? `contanti/storico/${y}` : `conto/storico/${historyScope}/${y}`)}
              hidden={hidden}
              monthKey={monthKey}
              actions={actions}
            />
          )}
          {!historyScope && tab === "conto" && <AccountView {...viewProps} />}
          {!historyScope && tab === "contanti" && <CashView {...viewProps} />}
          {tab === "salvadanaio" && <PiggyView ledger={ledger} update={update} hidden={hidden} setHidden={setHidden} />}
          {tab === "impostazioni" && (
            <SettingsView
              page={sub}
              open={(p) => go(p ? `impostazioni/${p}` : "impostazioni")}
              ledger={ledger}
              update={update}
              config={config}
              setConfig={setConfig}
              status={status}
              syncNow={() => void syncNow()}
              onDeleteAll={deleteAll}
              hidden={hidden}
              onTour={() => { setModal(null); setTour(true); }}
            />
          )}
        </div>
      </main>

      {standalone && <PullToRefresh onSync={config ? syncNow : undefined} />}

      {tour && <Tour go={go} onClose={() => setTour(false)} />}

      <TokenAlert status={status} active={!!config && !welcome && !modal && !tour && !(tab === "impostazioni" && sub === "github")} onRenew={() => go("impostazioni/github")} />

      {welcome && (
        <Sheet title="Benvenuto in Wallet" onClose={() => closeWelcome(false)}>
          <div className="pb-2 pt-1 text-[15px]">
            <Doodle kind="wallet" size={110} className="mx-auto block" />
            <p className="mt-4 text-center font-semibold">Dove salvare i movimenti?</p>
            <button type="button" onClick={() => closeWelcome(false)} className="mt-2 flex w-full items-start gap-3 rounded-2xl bg-[var(--bg)] p-4 text-left">
              <CloudOff size={20} aria-hidden className="mt-0.5 shrink-0 text-[var(--dim)]" />
              <span className="font-semibold">Solo su questo dispositivo</span>
            </button>
            <button type="button" onClick={() => closeWelcome(true)} className="mt-2 flex w-full items-start gap-3 rounded-2xl bg-[var(--accent-soft)] p-4 text-left">
              <Cloud size={20} aria-hidden className="mt-0.5 shrink-0 text-[var(--accent)]" />
              <span>
                <span className="block font-semibold">Nella mia repository privata di GitHub</span>
                <span className="block text-sm text-[var(--dim)]">Sincronizzati su tutti i dispositivi</span>
              </span>
            </button>
          </div>
        </Sheet>
      )}

      {modal?.type === "tx" && (
        <TxForm
          editing={modal.editing}
          initialKind={modal.kind}
          initialAccount={modal.account}
          initialAccountId={modal.accountId}
          accounts={accounts}
          usedCategories={usedCategories}
          onSave={(d) => saveTx(d, modal.editing)}
          onClose={() => setModal(null)}
        />
      )}
      {modal?.type === "rule" && (
        <RuleForm
          editing={modal.editing}
          accountName={
            accounts.length > 1
              ? accounts.find((a) => a.id === (modal.accountId ?? (modal.editing ? accountIdOf(modal.editing) : undefined)))?.name
              : undefined
          }
          usedCategories={usedCategories.spesa}
          onSave={(d) => saveRule(d, modal.editing, modal.accountId)}
          onDelete={modal.editing ? () => { deleteRule(modal.editing!.id); done(); } : null}
          onClose={() => setModal(null)}
        />
      )}
      {modal?.type === "transfer" && (
        <TransferForm editing={modal.editing} onSave={(d) => saveTransfer(d, modal.editing)} onClose={() => setModal(null)} />
      )}
    </div>
  );
}
