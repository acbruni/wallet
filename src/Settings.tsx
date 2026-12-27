import { createContext, useContext, useEffect, useMemo, useRef, useState, type FormEvent, type ReactNode } from "react";
import qrcode from "qrcode-generator";
import {
  ClipboardPaste,
  ArrowLeftRight,
  Banknote,
  CalendarClock,
  Check,
  ChevronRight,
  CircleHelp,
  Cloud,
  CloudOff,
  Code,
  Copy,
  Download,
  ExternalLink,
  EyeOff,
  FileJson,
  Globe,
  History,
  KeyRound,
  LockKeyhole,
  ScanFace,
  Keyboard,
  Landmark,
  LogOut,
  Pencil,
  Palette,
  Plane,
  Sparkles,
  SunMoon,
  Plus,
  QrCode,
  RefreshCw,
  Repeat,
  Rocket,
  ScanLine,
  Search,
  ShieldCheck,
  Smartphone,
  Target,
  Trash2,
  Upload,
  X,
} from "lucide-react";
import {
  DEFAULT_BRANCH,
  DEFAULT_OWNER,
  DEFAULT_PATH,
  DEFAULT_REPO,
  parseSetupLink,
  readRemote,
  setupLink,
  SyncError,
  type SyncConfig,
  isAuthor,
} from "./github";
import { overwrite, selectAll } from "./formParts";
import { Doodle, type DoodleKind } from "./Doodle";
import { applyIcons } from "./platform";
import { loadPalette, loadTheme, markPrefs, savePalette, saveTheme, type PaletteId, type ThemeId } from "./palette";
import { accountIdOf, accountOf, activeBankAccounts, bankIdOf, mergeLedgers, parseCsv, parseLedger, serializeLedger, uid, formatIban, isValidIban, normalizeIban, type BankAccount, type Ledger, type Tx } from "./ledger";
import type { SyncStatus } from "./useLedger";
import { codeFor, currentQuarter } from "./accessCodes";
import { bioName, loadLock, sharedLock } from "./lockStore";
import { LockPage } from "./Lock";
import { ColorPicker, ThemePicker } from "./LookPickers";
import { QrScanner } from "./QrScanner";
import { centsToInput, fmt, parseAmountToCents } from "./ui";

const usesAccount = (t: Tx, id: string) => (t.kind === "trasferimento" ? bankIdOf(t) === id : accountIdOf(t) === id);

type ExportFile = { filename: string; content: string; mime: string };

async function shareOrDownload(file: ExportFile) {
  const f = new File([file.content], file.filename, { type: file.mime });
  const nav = navigator as Navigator & { canShare?: (d: { files: File[] }) => boolean };
  if (nav.share && nav.canShare?.({ files: [f] })) {
    try {
      await nav.share({ files: [f], title: file.filename });
      return;
    } catch (e) {
      if (e instanceof DOMException && e.name === "AbortError") return;
    }
  }
  const url = URL.createObjectURL(f);
  const a = document.createElement("a");
  a.href = url;
  a.download = file.filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 5000);
}

function buildCsv(l: Ledger): ExportFile {
  const cell = (v: string) => `"${v.replace(/"/g, '""')}"`;
  const accounts = activeBankAccounts(l);
  const rows = l.transactions.filter((t) => !t.deleted).sort((a, b) => b.date.localeCompare(a.date));
  const lines = [
    "Data;Tipo;Conto;Categoria;Importo (€);Nota",
    ...rows.map((t) =>
      [
        t.date,
        t.kind === "entrata" ? "Entrata" : t.kind === "spesa" ? "Spesa" : "Trasferimento",
        accountOf(t) === "contanti"
          ? "Contanti"
          : accounts.length > 1
            ? cell(accounts.find((a) => a.id === accountIdOf(t))?.name ?? "Conto")
            : "Conto",
        cell(t.category),
        (t.amountCents / 100).toFixed(2).replace(".", ","),
        cell(t.note),
      ].join(";"),
    ),
  ];
  return { filename: `wallet-${new Date().toISOString().slice(0, 10)}.csv`, content: "﻿" + lines.join("\r\n"), mime: "text/csv;charset=utf-8" };
}

function Group({ title, tour, children }: { title?: string; tour?: string; children: ReactNode }) {
  return (
    <section data-tour={tour} className="mt-6 first:mt-0 [&:not(:has(.settings-row))]:hidden">
      {title && <h3 className="mb-2 px-4 text-[12px] font-semibold uppercase tracking-[0.08em] text-[var(--dim)]">{title}</h3>}
      <div className="card settings-group overflow-hidden !rounded-[20px]">{children}</div>
    </section>
  );
}

const FindContext = createContext("");

function Row({
  icon,
  label,
  keys = "",
  value,
  onClick,
  href,
  chevron = true,
  danger = false,
}: {
  icon: ReactNode;
  label: string;
  keys?: string;
  value?: ReactNode;
  onClick?: () => void;
  href?: string;
  chevron?: boolean;
  danger?: boolean;
}) {
  const find = useContext(FindContext);
  if (find && !`${label} ${keys}`.toLowerCase().includes(find)) return null;
  const inner = (
    <>
      <span className="settings-icon flex h-[30px] w-[30px] shrink-0 items-center justify-center rounded-[9px] text-white" style={danger ? { background: "var(--expense)", color: "var(--on-expense)" } : undefined} aria-hidden>
        {icon}
      </span>
      <span className="settings-label flex min-h-[54px] min-w-0 flex-1 items-center gap-3 pr-4">
        <span className="min-w-0 flex-1 truncate text-[16px]" style={danger ? { color: "var(--expense)" } : undefined}>{label}</span>
        {value != null && <span className="max-w-[50%] shrink-0 truncate text-[15px] text-[var(--dim)]">{value}</span>}
        {href ? <ExternalLink size={16} aria-hidden className="shrink-0 text-[var(--dim)]" /> : chevron && <ChevronRight size={18} aria-hidden className="shrink-0 text-[var(--dim)] opacity-70" />}
      </span>
    </>
  );
  const cls = "settings-row row-btn flex w-full items-center gap-3.5 pl-4 text-left";
  return href ? (
    <a href={href} target="_blank" rel="noreferrer" className={cls}>{inner}</a>
  ) : (
    <button type="button" onClick={onClick} className={cls}>{inner}</button>
  );
}

export type SettingsPage = null | "github" | "conto" | `conto/${string}` | "contanti" | "aiuto" | "privacy" | "blocco" | "cancella" | "nuovo-conto";
export const SETTINGS_TITLE: Record<string, string> = {
  github: "Account GitHub",
  conto: "Saldo iniziale",
  contanti: "Contanti iniziali",
  aiuto: "Come si usa",
  blocco: "Blocco dell'app",
  privacy: "Privacy",
  cancella: "Cancella tutto",
  "nuovo-conto": "Nuovo conto",
};

function useAspetto<T>(load: () => T): [T, (v: T) => void] {
  const [cur, setCur] = useState<T>(load);
  useEffect(() => {
    const on = () => setCur(load());
    window.addEventListener("ees-aspetto", on);
    return () => window.removeEventListener("ees-aspetto", on);
  }, []);
  return [cur, setCur];
}

function CodeRow({ seed }: { seed: string }) {
  const [code, setCode] = useState("");
  const quarter = currentQuarter();
  useEffect(() => {
    let on = true;
    void codeFor(quarter, seed).then((c) => on && setCode(`${c.slice(0, 4)}-${c.slice(4)}`));
    return () => { on = false; };
  }, [quarter, seed]);
  const [done, setDone] = useState(false);
  const send = async () => {
    if (!code) return;
    const text = `Wallet: ${location.origin}${location.pathname}\nCodice di accesso: ${code}`;
    if (typeof navigator.share === "function") {
      try { await navigator.share({ text }); } catch {}
      return;
    }
    try {
      await navigator.clipboard.writeText(text);
      setDone(true);
      setTimeout(() => setDone(false), 2000);
    } catch {}
  };
  return <Row icon={<KeyRound size={17} />} label="Codice per gli amici" keys="codice accesso condividi amici" value={done ? "Copiato" : code} chevron={false} onClick={() => void send()} />;
}

function ColorRow({ onPick }: { onPick: () => void }) {
  const [cur, setCur] = useAspetto<PaletteId>(loadPalette);
  const find = useContext(FindContext);
  if (find && !"colore tema aspetto pastello grigio".includes(find)) return null;
  return (
    <div className="settings-row flex items-center gap-3.5 pl-4">
      <span className="settings-icon flex h-[30px] w-[30px] shrink-0 items-center justify-center rounded-[9px]" aria-hidden><Palette size={17} /></span>
      <div className="flex min-h-[64px] min-w-0 flex-1 items-center justify-between gap-2 pr-3">
        <span className="text-[16px]">Colore</span>
        <ColorPicker current={cur} onPick={(id) => { savePalette(id); setCur(id); onPick(); }} />
      </div>
    </div>
  );
}

function ThemeRow({ onPick }: { onPick: () => void }) {
  const [cur, setCur] = useAspetto<ThemeId>(loadTheme);
  const find = useContext(FindContext);
  if (find && !"tema chiaro scuro aspetto automatico notte".includes(find)) return null;
  return (
    <div className="settings-row flex items-center gap-3.5 pl-4">
      <span className="settings-icon flex h-[30px] w-[30px] shrink-0 items-center justify-center rounded-[9px]" aria-hidden><SunMoon size={17} /></span>
      <div className="flex min-h-[64px] min-w-0 flex-1 items-center justify-between gap-2 pr-3">
        <span className="text-[16px]">Tema</span>
        <ThemePicker current={cur} onPick={(id) => { saveTheme(id, applyIcons); setCur(id); onPick(); }} />
      </div>
    </div>
  );
}

export function SettingsView({
  page,
  open: setPage,
  ledger,
  update,
  config,
  setConfig,
  status,
  syncNow,
  onDeleteAll,
  hidden,
  lockSeen,
  onTour,
  onSkipSync,
}: {
  page: SettingsPage;
  open: (p: SettingsPage) => void;
  ledger: Ledger;
  update: (fn: (l: Ledger) => Ledger) => void;
  config: SyncConfig | null;
  setConfig: (c: SyncConfig | null) => void;
  status: SyncStatus;
  syncNow: () => void;
  onDeleteAll: () => Promise<boolean>;
  hidden: boolean;
  lockSeen: number;
  onTour: () => void;
  onSkipSync?: () => void;
}) {
  const [msg, setMsg] = useState("");
  const [find, setFind] = useState("");
  const lock = page === null ? loadLock() : null;
  const syncAspetto = () => {
    const at = Date.now();
    markPrefs(at);
    update((l) => ({ ...l, prefs: { colore: loadPalette(), tema: loadTheme(), updatedAt: at } }));
  };
  const accounts = activeBankAccounts(ledger);
  const selectedAccountId = page?.startsWith("conto/") ? page.slice("conto/".length) : null;
  const selectedAccount = accounts.find((a) => a.id === selectedAccountId) ?? accounts[0]!;
  const saveAccount = (account: BankAccount, name: string, cents: number, iban: string) => {
    const now = Date.now();
    update((l) => {
      const next = activeBankAccounts(l).map((a) =>
        a.id === account.id
          ? { ...withIban(a, iban), name: name.trim() || a.name, initialBalanceCents: cents, initialBalanceUpdatedAt: now, updatedAt: now }
          : a.updatedAt > 0
            ? a
            : { ...a, updatedAt: now },
      );
      const first = next[0]!;
      return { ...l, accounts: next, initialBalanceCents: first.initialBalanceCents, initialBalanceUpdatedAt: first.initialBalanceUpdatedAt };
    });
    setPage(null);
  };
  const addAccount = (name: string, cents: number, iban: string) => {
    const now = Date.now();
    update((l) => {
      const list = activeBankAccounts(l).map((a) => (a.updatedAt > 0 ? a : { ...a, updatedAt: now }));
      const created: BankAccount = withIban({
        id: uid(),
        name: name.trim() || `Conto ${list.length + 1}`,
        initialBalanceCents: cents,
        initialBalanceUpdatedAt: now,
        createdAt: now,
        updatedAt: now,
      }, iban);
      const next = [...list, created];
      const first = next[0]!;
      return { ...l, accounts: next, initialBalanceCents: first.initialBalanceCents, initialBalanceUpdatedAt: first.initialBalanceUpdatedAt };
    });
    setPage(null);
  };
  const deleteAccount = (account: BankAccount) => {
    const now = Date.now();
    update((l) => {
      const list = activeBankAccounts(l);
      if (list.length <= 1) return l;
      const next = list.map((a) => (a.id === account.id ? { ...a, deleted: true, updatedAt: now } : a));
      const first = next.find((a) => !a.deleted)!;
      return {
        ...l,
        accounts: next,
        initialBalanceCents: first.initialBalanceCents,
        initialBalanceUpdatedAt: first.initialBalanceUpdatedAt,
        transactions: l.transactions.map((x) =>
          !x.deleted && usesAccount(x, account.id) ? { ...x, deleted: true, updatedAt: now } : x,
        ),
        rules: l.rules.map((x) =>
          !x.deleted && accountIdOf(x) === account.id ? { ...x, active: false, deleted: true, updatedAt: now } : x,
        ),
      };
    });
    setPage(null);
  };
  const fileRef = useRef<HTMLInputElement>(null);

  const onFile = async (file: File) => {
    try {
      const text = await file.text();
      if (/\.json$/i.test(file.name) || text.trim().startsWith("{")) {
        const incoming = parseLedger(JSON.parse(text));
        const now = Date.now();
        const stamped: Ledger = {
          ...incoming,
          clearedAt: 0,
          lock: undefined,
          access: undefined,
          initialBalanceUpdatedAt: now,
          initialCashUpdatedAt: now,
          transactions: incoming.transactions.map((t) => ({ ...t, updatedAt: now })),
          rules: incoming.rules.map((r) => ({ ...r, updatedAt: now })),
          accounts: activeBankAccounts(incoming).map((a) => ({ ...a, initialBalanceUpdatedAt: now, updatedAt: now })),
          goals: incoming.goals.map((g) => ({ ...g, updatedAt: now })),
          trips: (incoming.trips ?? []).map((t) => ({ ...t, updatedAt: now })),
        };
        update((l) => mergeLedgers(l, stamped));
        setMsg(`Importati ${incoming.transactions.filter((t) => !t.deleted).length} movimenti.`);
      } else {
        const txs = parseCsv(text);
        if (txs.length === 0) throw new Error("nessun movimento trovato");
        const key = (t: Tx) => [t.date, t.kind, accountOf(t), t.amountCents, t.category.trim().toLowerCase(), t.note.trim().toLowerCase()].join("|");
        const present = new Map<string, number>();
        for (const t of ledger.transactions) if (!t.deleted) present.set(key(t), (present.get(key(t)) ?? 0) + 1);
        const fresh = txs.filter((t) => {
          const n = present.get(key(t)) ?? 0;
          if (n > 0) present.set(key(t), n - 1);
          return n === 0;
        });
        const skipped = txs.length - fresh.length;
        if (fresh.length > 0) update((l) => ({ ...l, transactions: [...l.transactions, ...fresh] }));
        const added = fresh.length === 1 ? "Importato 1 movimento" : `Importati ${fresh.length} movimenti`;
        if (fresh.length === 0) setMsg("Nessun movimento nuovo: erano già tutti presenti.");
        else setMsg(skipped === 0 ? `${added}.` : `${added}, ${skipped === 1 ? "1 era già presente ed è stato saltato" : `${skipped} erano già presenti e sono stati saltati`}.`);
      }
    } catch (e) {
      setMsg(`Importazione non riuscita: ${e instanceof Error ? e.message : "file non valido"}.`);
    }
  };

  const syncValue =
    status.state === "synced" ? new Date(status.at).toLocaleTimeString("it-IT", { hour: "2-digit", minute: "2-digit" })
    : status.state === "syncing" ? "In corso…"
    : status.state === "offline" ? "Offline"
    : status.state === "error" ? <span className="text-[var(--expense)]">Errore</span>
    : "";

  const syncLine =
    !config ? "Solo su questo dispositivo"
    : status.state === "synced" ? `Sincronizzato alle ${new Date(status.at).toLocaleTimeString("it-IT", { hour: "2-digit", minute: "2-digit" })}`
    : status.state === "syncing" ? "Sincronizzazione in corso…"
    : status.state === "offline" ? "Offline"
    : status.state === "error" ? "Errore di sincronizzazione"
    : "";

  return (
    <div className="mx-auto max-w-xl">
      {page === null && (
        <div className="pb-4">
          <label className="relative block">
            <span className="sr-only">Cerca nelle impostazioni</span>
            <Search size={17} aria-hidden className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-[var(--dim)]" />
            <input type="search" enterKeyHint="search" placeholder="Cerca nelle impostazioni" value={find} onChange={(e) => setFind(e.target.value)} className="field !rounded-full !pl-10" />
          </label>
          <FindContext.Provider value={find.trim().toLowerCase()}>
          {find.trim() === "" && <button type="button" onClick={() => setPage("github")} className="card tinted row-btn mt-4 flex w-full items-center gap-3 !rounded-[22px] py-3 pl-3 pr-4 text-left">
            <Doodle kind="cloud" size={72} className="shrink-0" />
            <span className="min-w-0 flex-1">
              <span className="block text-[22px] font-bold leading-tight tracking-tight">Wallet</span>
              <span className="mt-1 flex items-center gap-1.5 truncate text-[14px]" style={{ color: status.state === "error" ? "var(--expense)" : config ? "var(--accent)" : "var(--dim)" }}>
                {config ? <Cloud size={15} aria-hidden /> : <CloudOff size={15} aria-hidden />} {syncLine}
              </span>
            </span>
          </button>}

          <Group title="Sincronizzazione" tour="sync">
            <Row icon={<Cloud size={17} />} label="Account GitHub" keys="sincronizzazione token repository collega qr link" value={config ? config.repo : "Non collegato"} onClick={() => setPage("github")} />
            {config && <Row icon={<RefreshCw size={17} />} label="Sincronizza ora" keys="sincronizzazione aggiorna" value={syncValue} onClick={syncNow} chevron={false} />}
            {config && isAuthor(config) && ledger.access && <CodeRow seed={ledger.access} />}
          </Group>
          <Group title="Aspetto" tour="aspetto">
            <ColorRow onPick={syncAspetto} />
            <ThemeRow onPick={syncAspetto} />
          </Group>
          <Group title="Saldi iniziali" tour="saldi">
            {accounts.map((account) => (
              <Row
                key={account.id}
                icon={<Landmark size={17} />}
                label={account.name}
                keys="saldo iniziale conto rinomina iban"
                value={fmt(account.initialBalanceCents, hidden)}
                onClick={() => setPage(`conto/${account.id}`)}
              />
            ))}
            <Row icon={<Banknote size={17} />} label="Contanti" keys="saldo iniziale" value={fmt(ledger.initialCashCents, hidden)} onClick={() => setPage("contanti")} />
            <Row icon={<Plus size={17} />} label="Aggiungi conto" keys="nuovo conto banca" onClick={() => setPage("nuovo-conto")} />
          </Group>
          <Group title="Sicurezza" tour="sicurezza">
            <Row icon={<LockKeyhole size={17} />} label="Blocco dell'app" keys="sicurezza codice numerico pin face id touch id impronta" value={lock ? (lock.credential ? `Codice e ${bioName}` : "Codice") : "Disattivato"} onClick={() => setPage("blocco")} />
          </Group>
          <Group title="Dati" tour="dati">
            <Row icon={<Download size={17} />} label="Esporta CSV" keys="dati esporta excel" chevron={false} onClick={() => void shareOrDownload(buildCsv(ledger))} />
            <Row
              icon={<FileJson size={17} />}
              label="Backup completo"
              keys="dati salva copia json"
              chevron={false}
              onClick={() => void shareOrDownload({ filename: `wallet-backup-${new Date().toISOString().slice(0, 10)}.json`, content: serializeLedger({ ...ledger, lock: undefined, access: undefined }), mime: "application/json" })}
            />
            <Row icon={<Upload size={17} />} label="Importa" keys="dati ripristina csv backup" value="CSV o backup" chevron={false} onClick={() => fileRef.current?.click()} />
          </Group>
          {msg && <p role="status" className="mt-2 px-4 text-sm">{msg}</p>}
          <input
            ref={fileRef}
            type="file"
            accept=".csv,.json,text/csv,application/json"
            className="hidden"
            onChange={(e) => {
              const f = e.target.files?.[0];
              if (f) void onFile(f);
              e.target.value = "";
            }}
          />
          <Group title="Informazioni">
            <Row icon={<Sparkles size={17} />} label="Tour dell'app" keys="guida aiuto tour banco passo passo" onClick={onTour} />
            <Row icon={<CircleHelp size={17} />} label="Come si usa" keys="aiuto guida istruzioni" onClick={() => setPage("aiuto")} />
            <Row icon={<ShieldCheck size={17} />} label="Privacy" keys="dati sicurezza" onClick={() => setPage("privacy")} />
            <Row icon={<Code size={17} />} label="Codice sorgente" keys="github open source codice pubblico licenza" href="https://github.com/acbruni/wallet" />
          </Group>
          <Group>
            <Row icon={<Trash2 size={17} />} label="Cancella tutto" keys="elimina dati reset" danger onClick={() => setPage("cancella")} />
          </Group>
          {find.trim() !== "" && <p className="mt-6 hidden text-center text-sm text-[var(--dim)] only:block">Nessuna impostazione trovata.</p>}
          </FindContext.Provider>
          <div className="mt-8 text-center text-[13px] text-[var(--dim)]">
            <p className="font-semibold">Wallet</p>
            <p className="mt-1">
              <a href="https://github.com/acbruni" target="_blank" rel="noreferrer" className="text-[11px] lowercase">acbruni</a>
            </p>
          </div>
        </div>
      )}
      {page === "github" && <SyncSection config={config} setConfig={setConfig} status={status} syncNow={syncNow} onSkip={onSkipSync} />}
      {(page === "conto" || page?.startsWith("conto/")) && (
        <AccountPage
          account={selectedAccount}
          canDelete={accounts.length > 1}
          deleteHasData={
            ledger.transactions.some((x) => !x.deleted && usesAccount(x, selectedAccount.id)) ||
            ledger.rules.some((x) => !x.deleted && accountIdOf(x) === selectedAccount.id)
          }
          onSave={(name, cents, iban) => saveAccount(selectedAccount, name, cents, iban)}
          onDelete={() => deleteAccount(selectedAccount)}
        />
      )}
      {page === "nuovo-conto" && (
        <AccountPage
          account={null}
          suggestedName={`Conto ${accounts.length + 1}`}
          canDelete={false}
          deleteHasData={false}
          onSave={addAccount}
          onDelete={null}
        />
      )}
      {page === "contanti" && <AmountPage label="Contanti da cui partire" cents={ledger.initialCashCents} onSave={(c) => { update((l) => ({ ...l, initialCashCents: c, initialCashUpdatedAt: Date.now() })); setPage(null); }} />}
      {page === "aiuto" && <HelpPage />}
      {page === "privacy" && <PrivacyPage />}
      {page === "blocco" && <LockPage key={lockSeen} header={<InfoHeader doodle="lock" title="Wallet solo per te" text={`Proteggi l'app con un codice e, se vuoi, con ${bioName === "Impronta o volto" ? "l'impronta o il volto" : bioName}. È facoltativo.`} />} synced={!!config} onShare={() => update((l) => ({ ...l, lock: sharedLock(l.lock) }))} />}
      {page === "cancella" && (
        <DeletePage
          config={config}
          onDeleteAll={onDeleteAll}
          done={() => {
            setPage(null);
            setMsg("Tutti i dati sono stati cancellati.");
          }}
        />
      )}
    </div>
  );
}

function DeletePage({
  config,
  onDeleteAll,
  done,
}: {
  config: SyncConfig | null;
  onDeleteAll: () => Promise<boolean>;
  done: () => void;
}) {
  const [word, setWord] = useState("");
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState("");
  const run = async () => {
    setBusy(true);
    setMsg("");
    const ok = await onDeleteAll();
    setBusy(false);
    if (ok) done();
    else
      setMsg(
        "I dati sono stati cancellati su questo dispositivo, ma non è stato possibile aggiornare la repository privata. Controlla la connessione e riprova: la cancellazione verrà completata anche lì.",
      );
  };
  return (
    <div className="card px-5 pb-5 pt-6">
      <Doodle kind="bin" size={104} className="mx-auto block text-[var(--expense)]" />
      <h2 className="mt-2 text-center text-[22px] font-bold">Eliminare tutti i dati?</h2>
      <p className="mx-auto mt-2 max-w-sm text-center text-[15px] leading-relaxed text-[var(--dim)]">
        Vengono cancellati movimenti, abbonamenti, conti, saldi iniziali, obiettivi e viaggi
        {config
          ? ` su tutti i dispositivi collegati: il file nella repository privata ${config.owner}/${config.repo} viene svuotato. Al termine GitHub viene scollegato e il token rimosso.`
          : "."}{" "}
        L'operazione è irreversibile: se vuoi conservare una copia, prima salva un backup da Impostazioni › Dati.
      </p>
      {config && (
        <p className="mx-auto mt-2 max-w-sm text-center text-[15px] leading-relaxed text-[var(--dim)]">
          La cronologia della repository su GitHub conserva però le versioni precedenti del file: per eliminarle del tutto,
          cancella la repository da GitHub e revoca il token.
        </p>
      )}
      <label className="mt-5 block text-center text-sm text-[var(--dim)]" htmlFor="conferma-cancellazione">
        Scrivi CANCELLA per confermare
      </label>
      <input
        id="conferma-cancellazione"
        value={word}
        onChange={(e) => setWord(e.target.value)}
        autoComplete="off"
        autoCapitalize="characters"
        className="field mt-2 w-full text-center uppercase"
      />
      {msg && (
        <p role="alert" className="mt-3 text-center text-sm text-[var(--expense)]">
          {msg}
        </p>
      )}
      <button
        type="button"
        disabled={busy || word.trim().toUpperCase() !== "CANCELLA"}
        onClick={() => void run()}
        className="btn-primary mt-5 w-full"
        style={{ background: "var(--expense)", color: "var(--on-expense)" }}
      >
        {busy ? "Cancellazione in corso…" : "Cancella tutto"}
      </button>
    </div>
  );
}

const withIban = (a: BankAccount, iban: string): BankAccount => {
  const rest = { ...a };
  delete rest.iban;
  return iban ? { ...rest, iban } : rest;
};

function AccountPage({
  account,
  suggestedName,
  canDelete,
  deleteHasData,
  onSave,
  onDelete,
}: {
  account: BankAccount | null;
  suggestedName?: string;
  canDelete: boolean;
  deleteHasData: boolean;
  onSave: (name: string, cents: number, iban: string) => void;
  onDelete: (() => void) | null;
}) {
  const [name, setName] = useState(account?.name ?? "");
  const [iban, setIban] = useState(account?.iban ? formatIban(account.iban) : "");
  const [ibanMsg, setIbanMsg] = useState("");
  const paste = async () => {
    try {
      const t = await navigator.clipboard.readText();
      setIban(formatIban(t));
      setIbanMsg("");
    } catch {
      setIbanMsg("Non riesco a leggere gli appunti: incolla l'IBAN nel campo.");
    }
  };
  const [value, setValue] = useState(account ? centsToInput(account.initialBalanceCents) : "");
  const [msg, setMsg] = useState("");
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [fresh, setFresh] = useState(true);
  const save = (e: FormEvent) => {
    e.preventDefault();
    const c = value.trim() === "" ? 0 : parseAmountToCents(value, true);
    if (c === null) return setMsg("Importo non valido.");
    const ib = normalizeIban(iban);
    if (ib && !isValidIban(ib)) return setIbanMsg("Questo IBAN non sembra corretto, controlla di averlo copiato tutto.");
    onSave(name.trim() || suggestedName || account?.name || "Conto", c, ib);
  };
  return (
    <form onSubmit={save} className="card px-5 pb-5 pt-4">
      <Doodle kind="wallet" size={96} className="mx-auto block" />
      <label className="block text-center text-sm text-[var(--dim)]" htmlFor="nome-conto">
        Nome del conto
      </label>
      <input
        id="nome-conto"
        type="text"
        maxLength={40}
        value={name}
        onChange={(e) => setName(e.target.value)}
        placeholder={suggestedName ?? "Conto"}
        className="field mt-2 w-full text-center"
      />
      <label className="mt-5 block text-center text-sm text-[var(--dim)]" htmlFor="saldo-iniziale-conto">
        {account ? "Saldo da cui partire" : "Quanto c'è adesso su questo conto"}
      </label>
      <div className="mt-2 flex items-baseline justify-center gap-1.5">
        <input
          id="saldo-iniziale-conto"
          inputMode="decimal"
          value={value}
          onFocus={(e) => { setFresh(true); selectAll(e.currentTarget); }}
          onChange={(e) => {
            setFresh(false);
            setValue(overwrite(value, e.target.value, fresh));
            setMsg("");
          }}
          placeholder="0,00"
          className="font-display min-w-0 max-w-full bg-transparent text-center text-[44px] font-bold outline-none placeholder:opacity-35"
          style={{ opacity: fresh && value ? 0.35 : 1, width: `${Math.max(4, value.length) + 0.5}ch` }}
        />
        <span className="font-display text-[32px] font-bold">€</span>
      </div>
      {msg && (
        <p role="alert" className="mt-1 text-center text-sm text-[var(--expense)]">
          {msg}
        </p>
      )}
      <label className="mt-5 block text-center text-sm text-[var(--dim)]" htmlFor="iban-conto">
        IBAN <span className="opacity-70">(facoltativo)</span>
      </label>
      <div className="mt-2 flex gap-2">
        <input
          id="iban-conto"
          type="text"
          autoComplete="off"
          autoCapitalize="characters"
          spellCheck={false}
          maxLength={42}
          value={iban}
          onChange={(e) => { setIban(formatIban(e.target.value)); setIbanMsg(""); }}
          placeholder="IT00 X000 0000 0000 0000 0000 000"
          className="field min-w-0 flex-1 px-1.5 text-center text-[14px] tabular-nums"
        />
        {iban ? (
          <button type="button" className="btn shrink-0" onClick={() => { setIban(""); setIbanMsg(""); }} aria-label="Cancella IBAN">
            <X size={17} aria-hidden />
          </button>
        ) : (
          <button type="button" className="btn shrink-0" onClick={paste}>
            <ClipboardPaste size={17} aria-hidden /> Incolla
          </button>
        )}
      </div>
      {ibanMsg && (
        <p role="alert" className="mt-1 text-center text-sm text-[var(--expense)]">
          {ibanMsg}
        </p>
      )}
      <button type="submit" className="btn-primary mt-5 w-full">
        {account ? "Salva" : "Aggiungi conto"}
      </button>
      {account && canDelete && onDelete && !confirmDelete && (
        <button
          type="button"
          onClick={() => setConfirmDelete(true)}
          className="mt-4 flex min-h-[46px] w-full items-center justify-center gap-2 rounded-2xl bg-[var(--surface-alt)] text-[15px] text-[var(--expense)]"
        >
          <Trash2 size={16} aria-hidden /> Elimina conto
        </button>
      )}
      {account && canDelete && onDelete && confirmDelete && (
        <div className="mt-4">
          <p className="mb-3 text-center text-sm">
            {deleteHasData
              ? "Verranno eliminati anche tutti i movimenti e gli abbonamenti di questo conto."
              : "Eliminare questo conto?"}
          </p>
          <div className="flex justify-center gap-2">
            <button type="button" className="btn" onClick={() => setConfirmDelete(false)}>
              Annulla
            </button>
            <button type="button" className="btn btn-danger" onClick={onDelete}>
              Elimina
            </button>
          </div>
        </div>
      )}
    </form>
  );
}

function AmountPage({ label, cents, onSave }: { label: string; cents: number; onSave: (c: number) => void }) {
  const [value, setValue] = useState(centsToInput(cents));
  const [fresh, setFresh] = useState(true);
  const [msg, setMsg] = useState("");
  const save = (e: FormEvent) => {
    e.preventDefault();
    const c = parseAmountToCents(value, true);
    if (c === null) return setMsg("Importo non valido.");
    onSave(c);
  };
  return (
    <form onSubmit={save} className="card px-5 pb-5 pt-4 text-center">
      <Doodle kind="cash" size={96} className="mx-auto block" />
      <label className="block text-sm text-[var(--dim)]" htmlFor="importo-iniziale">{label}</label>
      <div className="mt-2 flex items-baseline justify-center gap-1.5">
        <input
          id="importo-iniziale"
          inputMode="decimal"
          value={value}
          onFocus={(e) => { setFresh(true); selectAll(e.currentTarget); }}
          onChange={(e) => { setFresh(false); setValue(overwrite(value, e.target.value, fresh)); setMsg(""); }}
          placeholder="0,00"
          className="font-display min-w-0 max-w-full bg-transparent text-center text-[44px] font-bold outline-none placeholder:opacity-35"
          style={{ opacity: fresh && value ? 0.35 : 1, width: `${Math.max(4, value.length) + 0.5}ch` }}
        />
        <span className="font-display text-[32px] font-bold">€</span>
      </div>
      {msg && <p role="alert" className="mt-1 text-sm text-[var(--expense)]">{msg}</p>}
      <button type="submit" className="btn-primary mt-5 w-full">Salva</button>
    </form>
  );
}

const PRIVACY: [ReactNode, string, string][] = [
  [<Code size={17} />, "Codice su GitHub", "Il codice di Wallet è pubblico su GitHub: chiunque può leggerlo e verificare cosa fa l'app."],
  [<Smartphone size={17} />, "Dati sul tuo dispositivo", "Wallet non ha un server. I movimenti sono salvati nel browser di questo dispositivo e non lasciano il telefono o il computer, a meno che tu non scelga di sincronizzarli."],
  [<Cloud size={17} />, "Sincronizzazione facoltativa", "Se colleghi GitHub, i dati vengono scritti direttamente nella tua repository privata, senza passare da altri servizi. Solo tu puoi vederla. Anche i conti aggiuntivi, gli obiettivi del Salvadanaio e il colore e il tema scelti in Aspetto stanno nello stesso file e vengono cancellati con Cancella tutto."],
  [<KeyRound size={17} />, "Il tuo token", "Il token di GitHub resta salvato solo su questo dispositivo e può accedere unicamente alla repository dei dati che hai scelto. Puoi revocarlo in qualsiasi momento dalle impostazioni di GitHub."],
  [<LockKeyhole size={17} />, "Il codice di accesso", "Il codice che inserisci al primo avvio resta salvato solo su questo dispositivo. Serve ad aprire l'app, non contiene informazioni su di te e non ti verrà più chiesto, anche quando ne esce uno nuovo. Wallet legge gli appunti solo quando tocchi un pulsante per incollare."],
  [<ScanFace size={17} />, "Il blocco dell'app", "Se lo attivi, il codice numerico è salvato in forma non leggibile su questo dispositivo e, se colleghi GitHub, anche nella tua repository privata, così vale su tutti i tuoi dispositivi. Non entra nei backup. Usa un codice diverso da quello del telefono: con sole 6 cifre, chi avesse accesso alla repository potrebbe ricavarlo. Face ID, Touch ID e l'impronta sono gestiti dal dispositivo: Wallet non vede mai il tuo volto o le tue impronte, riceve soltanto l'esito. Per usarli viene creata una passkey chiamata Wallet, che trovi tra le tue password e puoi eliminare quando vuoi. Il blocco tiene lontano chi prende in mano il dispositivo sbloccato, ma non cifra i dati salvati."],
  [<QrCode size={17} />, "Il codice QR", "Il codice QR e il link per collegare un altro dispositivo contengono il tuo token di GitHub: chi li ha può collegarsi alla repository dei tuoi dati. Trattali come una password: non mostrarli, fotografarli o inviarli ad altri e se usi il link mandalo solo a te stesso. Se sospetti che qualcuno li abbia visti, revoca il token dalle impostazioni di GitHub e creane uno nuovo."],
  [<ScanLine size={17} />, "La fotocamera", "Wallet usa la fotocamera solo quando premi Inquadra il codice QR e solo per leggere quel codice. Le immagini non vengono salvate né inviate da nessuna parte e la fotocamera si spegne appena il codice è letto o chiudi la finestra."],
  [<ExternalLink size={17} />, "Link degli obiettivi", "Il link di un obiettivo è salvato insieme agli altri dati. Wallet non lo visita da solo: il negozio viene aperto, in una nuova scheda, solo quando tocchi l'icona accanto al nome e da quel momento vale l'informativa sulla privacy di quel sito. I link copiati da un negozio o da un'app possono contenere codici di tracciamento del negozio stesso, di solito dopo il punto interrogativo: Wallet li conserva come li incolli, quindi se preferisci puoi toglierli prima di salvare."],
  [<EyeOff size={17} />, "Nessun tracciamento", "Niente pubblicità, statistiche o cookie di profilazione. Wallet non raccoglie, non vende e non condivide alcuna informazione."],
  [<Globe size={17} />, "Ospitata su GitHub Pages", "Come per qualsiasi sito, GitHub può registrare dati tecnici di accesso, come l'indirizzo IP, secondo la propria informativa sulla privacy."],
  [<Trash2 size={17} />, "Cancellare tutto", "In fondo alle Impostazioni, Cancella tutto elimina movimenti, abbonamenti, conti, saldi iniziali, obiettivi e viaggi. Se GitHub è collegato, svuota anche il file nella repository privata, quindi la cancellazione vale per tutti i dispositivi collegati; al termine GitHub viene scollegato e il token rimosso. La cronologia della repository su GitHub conserva però le versioni precedenti del file: per eliminarle del tutto cancella la repository da GitHub e revoca il token."],
];

function PrivacyPage() {
  return (
    <div>
      <InfoHeader doodle="shield" title="I tuoi dati restano tuoi" text="Wallet è pensata per funzionare senza raccogliere nulla su di te." />
      <InfoList items={PRIVACY} />
    </div>
  );
}

type HelpItem = { icon: ReactNode; title: string; text: string; steps?: string[] };
const HELP_SECTIONS: { title: string; items: HelpItem[] }[] = [
  {
    title: "Primi passi",
    items: [
      {
        icon: <LockKeyhole size={17} />,
        title: "Il primo avvio",
        text: "Su ogni nuovo dispositivo Wallet chiede una volta sola il codice di accesso, poi i saldi iniziali, il colore e il tema. Alla fine parte il tour. Se usi già Wallet altrove, tocca Sincronizza con GitHub per ritrovare i tuoi dati.",
        steps: ["Digita il codice o tocca Incolla il codice: va bene anche se hai copiato tutto il messaggio.", "Scrivi i saldi, oppure lasciali vuoti.", "Su iPhone aggiungi prima Wallet alla schermata Home: l'app installata ha dati separati da Safari."],
      },
      {
        icon: <Rocket size={17} />,
        title: "Imposta i saldi di partenza",
        text: "Wallet calcola i saldi partendo da una cifra iniziale. Impostala una volta e da lì in poi ogni movimento la aggiorna.",
        steps: ["Apri Impostazioni › Saldi iniziali.", "Tocca Conto e scrivi quanto hai oggi sul conto.", "Tocca Contanti e scrivi quanti contanti hai nel portafoglio."],
      },
      {
        icon: <Smartphone size={17} />,
        title: "Installa l'app",
        text: "Wallet funziona nel browser, ma aggiunta alla schermata Home si apre a tutto schermo come un'app vera. L'icona segue il tema attivo nel momento in cui la aggiungi: nera con il tema scuro, chiara con quello chiaro.",
        steps: ["iPhone e iPad: in Safari tocca Condividi › Aggiungi alla schermata Home.", "Android: in Chrome apri il menu › Installa app.", "Mac: in Safari scegli File › Aggiungi al Dock."],
      },
    ],
  },
  {
    title: "Conto",
    items: [
      {
        icon: <Landmark size={17} />,
        title: "Aggiungere un movimento",
        text: "Ogni entrata o uscita del conto si registra in pochi secondi.",
        steps: ["Tocca Aggiungi movimento (su Android si chiama Nuovo movimento).", "Scegli Uscita o Entrata e scrivi l'importo.", "Scegli la categoria (o creane una nuova), la data ed eventualmente una nota.", "Tocca Aggiungi."],
      },
      {
        icon: <Copy size={17} />,
        title: "IBAN del conto",
        text: "Puoi salvare l'IBAN di ogni conto per averlo sempre a portata di mano. Compare sotto il saldo, con un pulsante per inviarlo in un messaggio o copiarlo. Wallet controlla che sia scritto correttamente, ma non lo usa per nient'altro.",
        steps: ["Apri Impostazioni › Saldi iniziali e tocca il conto.", "Tocca Incolla, oppure scrivi l'IBAN nel campo e poi Salva."],
      },
      {
        icon: <Landmark size={17} />,
        title: "Più conti",
        text: "Se hai più di un conto, aggiungilo da Impostazioni › Saldi iniziali › Aggiungi conto, con un nome e quanto c'è sopra all'inizio. Da quel momento la pagina Conto diventa una lista: tocchi un conto e si apre il suo contenuto, con saldo, abbonamenti, movimenti e storico solo di quel conto; se ne apre uno alla volta. Con un conto solo, invece, resta tutto com'era. Dalle Impostazioni puoi anche rinominare un conto, correggerne il saldo iniziale o eliminarlo con i suoi movimenti e abbonamenti; deve però restare almeno un conto.",
        steps: [
          "Apri Impostazioni › Saldi iniziali.",
          "Tocca Aggiungi conto, scrivi il nome e quanto c'è adesso sul conto.",
          "Nella pagina Conto, tocca il conto che vuoi aprire.",
        ],
      },
      {
        icon: <CalendarClock size={17} />,
        title: "Saldo previsto",
        text: "Sotto il saldo trovi quanto avrai a fine mese, considerando i movimenti con data futura e gli abbonamenti ancora da addebitare.",
      },
    ],
  },
  {
    title: "Abbonamenti",
    items: [
      {
        icon: <Repeat size={17} />,
        title: "Aggiungere un abbonamento",
        text: "Netflix, affitto, palestra, telefono: le uscite fisse si inseriscono una volta sola e Wallet le registra da solo a ogni scadenza.",
        steps: ["Nel Conto tocca + accanto ad Abbonamenti.", "Scrivi nome e importo, scegli la categoria.", "Scegli se si ripete ogni mese o ogni anno e la data del primo addebito."],
      },
      {
        icon: <Pencil size={17} />,
        title: "Modificare un abbonamento",
        text: "Tocca un abbonamento nella lista, cambia ciò che serve e, prima di salvare, scegli uno dei due tasti.",
        steps: [
          "Nuovo prezzo: quando l'abbonamento aumenta, diminuisce o cambia data. Vale dal prossimo addebito; i movimenti già registrati nello storico restano com'erano.",
          "Modifica: quando hai scritto male importo, nome o categoria. La correzione vale anche per i movimenti già registrati dall'abbonamento, tranne i mesi che hai cambiato a mano dallo storico.",
          "Tocca Salva.",
        ],
      },
      {
        icon: <Trash2 size={17} />,
        title: "Eliminare un abbonamento",
        text: "Scorri la sua riga verso destra e tocca Elimina; dal computer apri l'abbonamento e clicca Elimina abbonamento. Non verrà più addebitato e i movimenti già pagati restano. Ogni addebito entra nei movimenti solo il giorno in cui scade: se disdici prima, non viene registrato. Se elimini un addebito dai movimenti, sparisce solo quello e l'abbonamento continua.",
      },
      {
        icon: <History size={17} />,
        title: "Modificare un solo addebito",
        text: "Se un mese hai pagato una cifra diversa, tocca quel movimento nello storico e scegli Modifica. Cambia solo quel mese: l'abbonamento e gli altri mesi restano come sono e quel mese resta come l'hai lasciato anche se in seguito modifichi l'abbonamento.",
      },
    ],
  },
  {
    title: "Contanti",
    items: [
      {
        icon: <Banknote size={17} />,
        title: "Tenere traccia dei contanti",
        text: "I contanti hanno un saldo separato dal conto. Registra quando ne ricevi e quando ne spendi: in alto vedi quanti ne hai e le entrate e le uscite del mese, sotto il mese in corso e lo Storico.",
      },
      {
        icon: <ArrowLeftRight size={17} />,
        title: "Conto o contanti",
        text: "In ogni movimento la riga Pagato con (o Ricevuto su) indica se riguarda il conto o i contanti. Puoi cambiarla in qualsiasi momento modificando il movimento.",
      },
    ],
  },
  {
    title: "Salvadanaio",
    items: [
      {
        icon: <Target size={17} />,
        title: "Obiettivi",
        text: "Per ogni cosa che vuoi comprare vedi quanto hai messo da parte, quanto manca e a che punto sei. Quando arrivi alla cifra compare Raggiunto.",
        steps: ["Tocca Nuovo obiettivo.", "Scrivi la cifra da raggiungere, cosa vuoi comprare e quanto hai già messo da parte.", "Se vuoi, incolla in Link l'indirizzo del prodotto: accanto al nome compare un'icona che lo apre.", "Per aggiornarlo, tocca l'obiettivo.", "Per eliminarlo, scorri la riga verso destra e tocca Elimina; dal computer apri l'obiettivo e clicca Elimina obiettivo."],
      },
      {
        icon: <Check size={17} />,
        title: "Segnare un acquisto",
        text: "Quando un obiettivo è raggiunto, aprilo e in Acquisto scegli con cosa l'hai pagato (contanti o uno dei conti) e la data. Toccando Segna come acquistato, Wallet registra l'uscita con la categoria Obiettivi e il saldo scende di conseguenza. L'obiettivo passa tra gli Acquistati; con Annulla acquisto l'uscita viene tolta. Se invece elimini l'obiettivo, Wallet chiede se eliminare anche l'uscita dell'acquisto o lasciarla nello storico.",
        steps: ["Tocca un obiettivo tra i Raggiunti.", "In Acquisto scegli Pagato con e la data.", "Tocca Segna come acquistato."],
      },
    ],
  },
  {
    title: "Viaggi",
    items: [
      {
        icon: <Plane size={17} />,
        title: "Un viaggio",
        text: "Nella pagina Viaggi tocca Nuovo viaggio e indica il luogo e le date. Nella scheda del viaggio, con Aggiungi movimento registri le spese come al solito: si scalano dal conto o dai contanti scelti in Pagato con. Nel mese e nello storico ogni viaggio è un movimento solo, con le sue date e il totale pagato con il conto oppure in contanti: toccandolo si apre la scheda del viaggio. Se le spese cadono in mesi diversi, ogni mese ha le sue date e il suo totale. Cercando una singola spesa nello storico la trovi con il nome del viaggio. Nella scheda del viaggio vedi per cosa hai speso, i giorni e la media al giorno, con il riquadro Dove sono andati i soldi. Finite le date, il viaggio passa tra i Conclusi. In fondo alla scheda trovi Modifica luogo e date. Per eliminare un viaggio scorri la sua riga verso destra nell'elenco e tocca Elimina; dal computer usa Elimina viaggio in fondo alla scheda. Wallet chiede se eliminare anche le spese, che spariscono dal conto, dai contanti e dallo storico, o lasciarle con la categoria Viaggio.",
        steps: ["Viaggi › Nuovo viaggio: luogo e date.", "Apri il viaggio e tocca Aggiungi movimento.", "Per cambiare luogo o date usa Modifica luogo e date in fondo alla scheda."],
      },
    ],
  },
  {
    title: "Storico e ricerca",
    items: [
      {
        icon: <History size={17} />,
        title: "Consultare lo storico",
        text: "Il mese in corso è nella pagina principale di Conto e Contanti, nella sezione Movimenti. I mesi passati sono in Storico, subito sotto: la pagina elenca gli anni dal più recente; tocca un anno per aprire la sua pagina con i mesi e tocca un mese per vedere la ripartizione delle uscite per categoria, i filtri Entrate e Uscite e i movimenti.",
      },
      {
        icon: <Trash2 size={17} />,
        title: "Modificare o eliminare un movimento",
        text: "Tocca un movimento nel mese, nello storico o nella scheda di un viaggio per modificarlo. Per eliminarlo scorri la riga verso destra e tocca Elimina; dal computer clicca il movimento e scegli Modifica o Elimina. Wallet chiede sempre conferma. Lo stesso gesto vale per abbonamenti, obiettivi e viaggi. Modifiche ed eliminazioni valgono ovunque: il movimento cambia o sparisce dal mese, dallo storico, dal viaggio e dai saldi. Se è l'acquisto di un obiettivo, eliminandolo l'obiettivo torna tra i Raggiunti.",
      },
      {
        icon: <Search size={17} />,
        title: "Cercare",
        text: "In cima allo Storico, Cerca movimenti trova qualsiasi movimento per categoria, nota o data, in tutti gli anni e anche nel mese in corso e mostra il totale dei risultati. La barra in cima alle Impostazioni, invece, cerca tra le voci delle Impostazioni.",
      },
    ],
  },
  {
    title: "Dati e dispositivi",
    items: [
      {
        icon: <Cloud size={17} />,
        title: "Sincronizzare con GitHub",
        text: "Collegando una tua repository privata di GitHub ritrovi gli stessi dati su telefono, tablet e computer. La sincronizzazione parte da sola all'apertura e ogni pochi minuti; puoi avviarla subito da Sincronizza ora.",
        steps: ["Apri Impostazioni › Account GitHub.", "Accedi a GitHub o registrati gratis dal collegamento nella pagina.", "Segui i passaggi numerati, uno alla volta, fino a premere Collega.", "Per un altro dispositivo: su quello già collegato premi Collega un altro dispositivo; su quello nuovo apri Impostazioni › Account GitHub, premi Inquadra il codice QR e inquadralo. In alternativa copia il link, mandalo a te stesso e incollalo nella stessa pagina."],
      },
      {
        icon: <LockKeyhole size={17} />,
        title: "Bloccare l'app",
        text: "Puoi proteggere Wallet con un codice di 6 cifre e, se vuoi, anche con Face ID, Touch ID o l'impronta. È facoltativo. Se hai collegato GitHub il codice vale su tutti i tuoi dispositivi, mentre Face ID si attiva su ognuno. Se disattivi il codice si disattiva tutto, ovunque; se disattivi Face ID il codice resta.",
        steps: ["Apri Impostazioni › Blocco dell'app e attiva Codice numerico.", "Scegli il codice e ripetilo.", "Se vuoi, attiva anche Face ID.", "Scegli dopo quanto tempo bloccare l'app quando esci.", "Se dimentichi il codice, tocca Codice dimenticato? e cancella i dati dal dispositivo. Ritrovi solo quelli già sincronizzati con GitHub o salvati in un backup. Ricollegando GitHub il vecchio codice viene tolto da tutti i dispositivi."],
      },
      {
        icon: <Download size={17} />,
        title: "Backup ed esportazione",
        text: "Da Impostazioni › Dati puoi esportare i movimenti in CSV (per Excel o Numbers), salvare un backup completo e reimportarlo quando vuoi. L'importazione aggiunge i movimenti a quelli già presenti; da un file CSV salta quelli già registrati con la stessa data, lo stesso importo, la stessa categoria e la stessa nota, così reimportare lo stesso file non crea doppioni.",
      },
      {
        icon: <Trash2 size={17} />,
        title: "Cancellare tutto",
        text: "In fondo alle Impostazioni trovi Cancella tutto: elimina movimenti, abbonamenti, conti, saldi iniziali, obiettivi e viaggi. Se hai collegato GitHub, svuota anche il file nella repository privata, quindi la cancellazione vale per tutti i dispositivi collegati; al termine GitHub viene scollegato e il token rimosso. Se vuoi conservare una copia, salva prima un backup completo: potrai reimportarlo in qualsiasi momento.",
        steps: ["Apri Impostazioni e scorri fino in fondo.", "Tocca Cancella tutto.", "Scrivi CANCELLA e conferma."],
      },
      {
        icon: <RefreshCw size={17} />,
        title: "Aggiornare l'app",
        text: "Nell'app aggiunta alla schermata Home, dall'inizio di una pagina trascina verso il basso: Wallet sincronizza i dati e controlla se è uscita una nuova versione. Se c'è, la scarica e si ricarica; altrimenti mostra Già aggiornato. Nel browser fa lo stesso il gesto per ricaricare la pagina.",
      },
      {
        icon: <Sparkles size={17} />,
        title: "Tour dell'app",
        text: "In Impostazioni › Informazioni tocca Tour dell'app: Banco, la banconota di Wallet, ti accompagna sezione per sezione. Parte da solo al primo avvio e in alcuni passi ti chiede di toccare un pulsante per proseguire. Puoi uscire in qualsiasi momento con Esci; durante il tour non viene salvato nulla.",
      },
      {
        icon: <Palette size={17} />,
        title: "Colore e tema",
        text: "In Impostazioni › Aspetto scegli uno dei sette colori pastello e il tema: Automatico segue il telefono o il computer, Chiaro e Scuro restano fissi. Se hai collegato GitHub, la scelta vale su tutti i tuoi dispositivi. Entrate e uscite restano sempre verdi e rosse.",
      },
      {
        icon: <EyeOff size={17} />,
        title: "Nascondere gli importi",
        text: "Tocca l'occhio accanto al saldo oppure sopra l'elenco degli obiettivi o dei viaggi per nascondere o mostrare tutte le cifre: utile quando usi l'app in pubblico.",
      },
      {
        icon: <Keyboard size={17} />,
        title: "Scorciatoie sul computer",
        text: "1, 2, 3 e 4 aprono Conto, Contanti, Salvadanaio e Viaggi, N aggiunge un'uscita, E un'entrata, / apre la ricerca dei movimenti nello Storico, H nasconde o mostra gli importi.",
      },
    ],
  },
];

function Steps({ items, className, start = 1 }: { items: ReactNode[]; className: string; start?: number }) {
  return (
    <ol className={className} start={start}>
      {items.map((st, n) => (
        <li key={n} className="flex gap-2.5 text-[15px] leading-snug">
          <span className="mt-px flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-[var(--accent-soft)] text-[12px] font-bold text-[var(--accent)]">{n + start}</span>
          <span>{st}</span>
        </li>
      ))}
    </ol>
  );
}

function HelpSection({ title, items }: { title: string; items: HelpItem[] }) {
  return (
    <section className="mt-7">
      <h3 className="mb-2 px-4 text-[12px] font-semibold uppercase tracking-[0.08em] text-[var(--dim)]">{title}</h3>
      <ul className="card overflow-hidden">
        {items.map((it, i) => (
          <li key={it.title} className={`flex gap-3.5 px-4 py-4 ${i > 0 ? "border-t border-[var(--border)]" : ""}`}>
            <span className="settings-icon mt-0.5 flex h-[30px] w-[30px] shrink-0 items-center justify-center rounded-[9px] text-white" aria-hidden>{it.icon}</span>
            <span className="min-w-0 flex-1">
              <span className="block text-[16px] font-semibold">{it.title}</span>
              <span className="mt-0.5 block text-[15px] leading-snug text-[var(--dim)]">{it.text}</span>
              {it.steps && <Steps items={it.steps} className="mt-2.5 space-y-1.5" />}
            </span>
          </li>
        ))}
      </ul>
    </section>
  );
}

function InfoList({ items }: { items: [ReactNode, string, string][] }) {
  return (
    <ul className="card mt-4 overflow-hidden">
      {items.map(([icon, title, text], i) => (
        <li key={title} className={`flex gap-3.5 px-4 py-4 ${i > 0 ? "border-t border-[var(--border)]" : ""}`}>
          <span className="settings-icon mt-0.5 flex h-[30px] w-[30px] shrink-0 items-center justify-center rounded-[9px] text-white" aria-hidden>{icon}</span>
          <span className="min-w-0">
            <span className="block text-[16px] font-semibold">{title}</span>
            <span className="mt-0.5 block text-[15px] leading-snug text-[var(--dim)]">{text}</span>
          </span>
        </li>
      ))}
    </ul>
  );
}

function InfoHeader({ doodle, title, text }: { doodle: DoodleKind; title: string; text: string }) {
  return (
    <div className="card tinted overflow-hidden px-5 py-4">
      <div className="flex items-center gap-3">
        <h2 className="min-w-0 flex-1 text-[21px] font-bold leading-tight">{title}</h2>
        <Doodle kind={doodle} size={92} className="hero-art shrink-0" />
      </div>
      <p className="mt-1 text-[15px] leading-relaxed text-[var(--dim)]">{text}</p>
    </div>
  );
}

function HelpPage() {
  return (
    <div>
      <InfoHeader doodle="book" title="Come si usa Wallet" text="Una guida completa, sezione per sezione, per tenere sotto controllo conto, contanti e abbonamenti." />
      {HELP_SECTIONS.map((sec) => <HelpSection key={sec.title} title={sec.title} items={sec.items} />)}
    </div>
  );
}

const NEW_REPO_URL = `https://github.com/new?name=${encodeURIComponent(DEFAULT_REPO)}&visibility=private&description=${encodeURIComponent("I miei dati di Wallet")}`;
const NEW_TOKEN_URL = `https://github.com/settings/personal-access-tokens/new?name=Wallet&description=${encodeURIComponent("Sincronizzazione di Wallet")}&expires_in=366&contents=write`;
const ext = (href: string, label: string) => <a className="font-semibold text-[var(--accent)] underline" href={href} target="_blank" rel="noreferrer">{label}</a>;

const SYNC_GROUPS: { title: string; steps: ReactNode[]; note?: ReactNode }[] = [
  {
    title: "Account GitHub",
    steps: [
      <>{ext("https://github.com/login", "Accedi a GitHub")}. Se non hai ancora un account, {ext("https://github.com/signup", "registrati gratis")}: scegli nome utente, email e password.</>,
      <>Conferma l'email con il codice o il link che GitHub ti manda: senza email confermata non si può creare il token.</>,
    ],
  },
  {
    title: "La repository dei dati",
    steps: [
      <>Apri {ext(NEW_REPO_URL, "Nuova repository")}. Nome e descrizione sono già compilati.</>,
      <>Controlla che il nome sia <b>{DEFAULT_REPO}</b> e che sia scelta l'opzione <i>Private</i>, non <i>Public</i>: così la repository la vedi solo tu.</>,
      <>Attiva <i>Add README</i> e premi <i>Create repository</i>. La repository resta quasi vuota: ci penserà Wallet a salvarci i dati.</>,
    ],
  },
  {
    title: "Il token",
    steps: [
      <>
        Il token è una chiave che permette a Wallet di scrivere solo nella repository dei dati. Apri {ext(NEW_TOKEN_URL, "Nuovo token")}: si apre la pagina <i>New fine-grained personal access token</i>. Se GitHub ti chiede di nuovo la password o un codice, inseriscili: è un controllo di sicurezza.
      </>,
      <>
        In alto trovi già compilati <i>Token name</i> (<b>Wallet</b>), <i>Description</i> ed <i>Expiration</i> (un anno). In <i>Resource owner</i> deve esserci il tuo nome utente. Non serve cambiare nulla.
      </>,
      <>
        Scendi a <i>Repository access</i> e scegli <i>Only select repositories</i>. Compare il menu <i>Select repositories</i>: aprilo, scrivi <b>{DEFAULT_REPO}</b> e selezionala. Deve risultare scelta solo quella.
      </>,
      <>
        Scendi a <i>Permissions</i>: deve esserci <i>Contents</i> con <i>Read and write</i>. Se manca, scrivi <i>Contents</i> nella casella di ricerca dei permessi, aggiungilo e scegli <i>Read and write</i>. Se compare anche <i>Metadata</i> in sola lettura va bene: lo aggiunge GitHub da solo.
      </>,
      <>
        In fondo alla pagina premi <i>Generate token</i>. Se compare un riepilogo, premi di nuovo <i>Generate token</i> per confermare.
      </>,
      <>
        Compare il token: una lunga sequenza che inizia con <b>github_pat_</b>. Copialo con l'icona dei due quadratini accanto. GitHub lo mostra una volta sola, quindi non chiudere la pagina finché non l'hai incollato in Wallet.
      </>,
    ],
    note: (
      <>
        Se il collegamento <i>Nuovo token</i> non funziona, ci arrivi anche a mano: foto del profilo in alto a destra › <i>Settings</i> › <i>Developer settings</i> (in fondo al menu a sinistra) › <i>Personal access tokens</i> › <i>Fine-grained tokens</i> › <i>Generate new token</i>. Poi scrivi tu <b>Wallet</b> in <i>Token name</i>, in <i>Expiration</i> scegli <i>Custom</i> e una data tra un anno e prosegui dal passaggio sulla <i>Repository access</i>.
      </>
    ),
  },
  {
    title: "Collega Wallet",
    steps: [
      <>Torna qui, scrivi il tuo <b>nome utente</b> GitHub (non l'email), incolla il token e premi <b>Collega</b>.</>,
    ],
  },
];

function SyncSection({
  config,
  setConfig,
  status,
  syncNow,
  onSkip,
}: {
  config: SyncConfig | null;
  setConfig: (c: SyncConfig | null) => void;
  status: SyncStatus;
  syncNow: () => void;
  onSkip?: () => void;
}) {
  const [owner, setOwner] = useState(config?.owner ?? DEFAULT_OWNER);
  const [token, setToken] = useState("");
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState("");
  const [showQr, setShowQr] = useState(false);
  const [copied, setCopied] = useState(false);

  const link = config ? setupLink(config) : "";
  const qrSvg = useMemo(() => {
    if (!showQr || !link) return "";
    const qr = qrcode(0, "M");
    qr.addData(link);
    qr.make();
    return qr.createSvgTag({ cellSize: 4, margin: 2, scalable: true });
  }, [showQr, link]);

  const [pasted, setPasted] = useState("");
  const [scanning, setScanning] = useState(false);
  const [linkMsg, setLinkMsg] = useState("");

  const tryConnect = async (cfg: SyncConfig, report: (m: string) => void) => {
    setBusy(true);
    report("");
    try {
      await readRemote(cfg);
      setConfig(cfg);
      setToken("");
    } catch (err) {
      report(err instanceof SyncError ? err.message : "Non riesco a raggiungere GitHub. Controlla la connessione.");
    } finally {
      setBusy(false);
    }
  };

  const connect = (e: FormEvent) => {
    e.preventDefault();
    const cfg: SyncConfig = { owner: owner.trim(), repo: DEFAULT_REPO, token: token.trim(), branch: DEFAULT_BRANCH, path: DEFAULT_PATH };
    if (!cfg.owner || !cfg.token) return setMsg("Compila nome utente e token.");
    if (!/^(github_pat_|ghp_)[A-Za-z0-9_]{20,}$/.test(cfg.token))
      return setMsg("Quello incollato non è un token: deve iniziare con «github_pat_». Copialo di nuovo con l'icona di copia accanto al token su GitHub.");
    void tryConnect(cfg, setMsg);
  };

  const connectLink = (e: FormEvent) => {
    e.preventDefault();
    const cfg = parseSetupLink(pasted.trim());
    if (!cfg) return setLinkMsg("Questo non è un link di collegamento di Wallet. Copialo di nuovo con Copia il link dal dispositivo già collegato.");
    void tryConnect(cfg, setLinkMsg);
  };

  if (config) {
    return (
      <div className="card p-5">
        <p className="text-sm">
          Collegata a <b>{config.owner}/{config.repo}</b>
          <span className="text-[var(--dim)]"> · file {config.path}</span>
        </p>
        <p className="mt-1 text-sm text-[var(--dim)]">
          {status.state === "synced" && `Ultima sincronizzazione alle ${new Date(status.at).toLocaleTimeString("it-IT", { hour: "2-digit", minute: "2-digit" })}.`}
          {status.state === "syncing" && "Sincronizzazione in corso…"}
          {status.state === "offline" && "Sei offline: le modifiche restano sul dispositivo e partono appena torna la rete."}
          {status.state === "error" && <span className="text-[var(--expense)]">{status.message}</span>}
        </p>
        <div className="mt-3 flex flex-wrap gap-2">
          <button type="button" className="btn" onClick={syncNow}><RefreshCw size={15} aria-hidden /> Sincronizza ora</button>
          <button type="button" className="btn" onClick={() => setShowQr((v) => !v)}><QrCode size={15} aria-hidden /> Collega un altro dispositivo</button>
          <a className="btn" href={`https://github.com/${config.owner}/${config.repo}/commits/${config.branch}/${config.path}`} target="_blank" rel="noreferrer">
            <ExternalLink size={15} aria-hidden /> Cronologia su GitHub
          </a>
          <button type="button" className="btn text-[var(--expense)]" onClick={() => setConfig(null)}><LogOut size={15} aria-hidden /> Scollega</button>
        </div>
        {showQr && (
          <div className="mt-4 flex flex-col items-center gap-3 rounded-2xl bg-white p-4 text-center text-[#1c2420] sm:flex-row sm:text-left">
            <div className="h-44 w-44 shrink-0" dangerouslySetInnerHTML={{ __html: qrSvg }} />
            <div className="text-sm">
              <p className="font-semibold">Sull'altro dispositivo apri Wallet</p>
              <p className="mt-1 text-[#5d6862]">
                Vai in Impostazioni › Account GitHub, premi Inquadra il codice QR e inquadra questo codice. Il codice contiene il tuo token: non mostrarlo ad altri.
              </p>
              <button
                type="button"
                className="btn mt-3 !bg-[#f3f1ea] !text-[#1c2420]"
                onClick={async () => {
                  try { await navigator.clipboard.writeText(link); setCopied(true); setTimeout(() => setCopied(false), 2000); } catch {}
                }}
              >
                {copied ? <Check size={15} aria-hidden /> : <Copy size={15} aria-hidden />} {copied ? "Copiato" : "Copia il link"}
              </button>
            </div>
          </div>
        )}
      </div>
    );
  }

  return (
    <div>
      <InfoHeader
        doodle="cloud"
        title="Sincronizzazione con GitHub"
        text="Ora i dati sono solo su questo dispositivo. Per ritrovarli su telefono, tablet e computer, Wallet può salvarli in una repository privata di GitHub, gratis."
      />
      {onSkip && <button type="button" onClick={onSkip} className="card mt-3 min-h-[50px] w-full text-center text-[16px] font-semibold text-[var(--accent)]">Continua senza GitHub</button>}
      <section className="mt-7">
        <h3 className="mb-2 px-4 text-[12px] font-semibold uppercase tracking-[0.08em] text-[var(--dim)]">Già collegata su un altro dispositivo</h3>
        <div className="card p-4">
          <p className="text-[15px] leading-snug text-[var(--dim)]">
            Sul dispositivo già collegato apri Impostazioni › Account GitHub › <i>Collega un altro dispositivo</i>, poi inquadra il codice QR da qui.
          </p>
          <button type="button" onClick={() => { setLinkMsg(""); setScanning(true); }} disabled={busy} className="btn-primary mt-3 w-full">
            <ScanLine size={18} aria-hidden /> Inquadra il codice QR
          </button>
          <form onSubmit={connectLink} className="mt-3 flex gap-2">
            <input
              className="field min-w-0 flex-1"
              placeholder="Oppure incolla il link"
              autoCapitalize="none"
              autoCorrect="off"
              autoComplete="off"
              value={pasted}
              onChange={(e) => { setPasted(e.target.value); setLinkMsg(""); }}
              aria-label="Link di collegamento"
            />
            <button type="submit" disabled={busy || !pasted.trim()} className="btn shrink-0 !px-4 disabled:opacity-50">Collega</button>
          </form>
          {linkMsg && <p role="alert" className="mt-2 text-sm text-[var(--expense)]">{linkMsg}</p>}
        </div>
      </section>
      {scanning && (
        <QrScanner
          onClose={() => setScanning(false)}
          onFound={(cfg) => { setScanning(false); void tryConnect(cfg, setLinkMsg); }}
        />
      )}
      <h3 className="mb-0 mt-9 px-4 text-[17px] font-semibold">Prima volta: collega GitHub</h3>
      <p className="mt-1 px-4 text-[14px] leading-snug text-[var(--dim)]">Servono circa cinque minuti, una volta sola: segui i passaggi in ordine.</p>
      {SYNC_GROUPS.map((g, i) => (
        <section key={g.title} className="mt-7">
          <h3 className="mb-2 px-4 text-[12px] font-semibold uppercase tracking-[0.08em] text-[var(--dim)]">{g.title}</h3>
          <div className="card px-4 py-4">
            <Steps items={g.steps} className="space-y-3" start={SYNC_GROUPS.slice(0, i).reduce((n, x) => n + x.steps.length, 1)} />
            {g.note && <p className="mt-3.5 border-t border-[var(--border)] pt-3 text-[14px] leading-snug text-[var(--dim)]">{g.note}</p>}
          </div>
        </section>
      ))}
      <form onSubmit={connect} className="card mt-4 grid gap-2 p-5 sm:grid-cols-2">
        <p className="mb-1 text-[13px] leading-snug text-[var(--dim)] sm:col-span-2">
          Il token scade dopo un anno: quando succede Wallet te lo segnala con un avviso. Ripeti allora i passaggi della sezione Il token e incolla qui quello nuovo.
        </p>
        <input className="field sm:col-span-2" placeholder="Utente GitHub" autoCapitalize="none" autoCorrect="off" value={owner} onChange={(e) => setOwner(e.target.value)} aria-label="Utente GitHub" />
        <input className="field sm:col-span-2" type="password" placeholder="Token (github_pat_…)" autoComplete="off" value={token} onChange={(e) => setToken(e.target.value)} aria-label="Token GitHub" />
        <button type="submit" disabled={busy} className="btn-primary sm:col-span-2">{busy ? "Verifico…" : "Collega"}</button>
      </form>
      {msg && <p role="alert" className="mt-2 text-sm text-[var(--expense)]">{msg}</p>}
    </div>
  );
}
