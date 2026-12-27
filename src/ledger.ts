type Kind = "entrata" | "spesa" | "trasferimento";
export type MoneyKind = "entrata" | "spesa";
export type Account = "conto" | "contanti";
export type Frequency = "mese" | "anno";

export type Tx = {
  id: string;
  kind: Kind;
  account?: Account;
  accountId?: string;
  amountCents: number;
  category: string;
  date: string;
  note: string;
  ruleId: string | null;
  recurrenceMonth: string | null;
  updatedAt: number;
  edited?: boolean;
  deleted?: boolean;
  tripId?: string;
  tripCategory?: string;
  tripNote?: string;
};

export type Trip = {
  id: string;
  name: string;
  startDate: string;
  endDate: string;
  createdAt: number;
  updatedAt: number;
  deleted?: boolean;
};

export type Rule = {
  id: string;
  kind: MoneyKind;
  account?: Account;
  accountId?: string;
  every?: Frequency;
  amountCents: number;
  category: string;
  note: string;
  day: number;
  startMonth: string;
  active: boolean;
  updatedAt: number;
  deleted?: boolean;
};

export type BankAccount = {
  id: string;
  name: string;
  initialBalanceCents: number;
  initialBalanceUpdatedAt: number;
  iban?: string;
  createdAt: number;
  updatedAt: number;
  deleted?: boolean;
};

export type Goal = {
  id: string;
  name: string;
  targetCents: number;
  savedCents: number;
  url?: string;
  boughtTxId?: string;
  createdAt: number;
  updatedAt: number;
  deleted?: boolean;
};

export const DEFAULT_ACCOUNT_ID = "conto-1";

const defaultBankAccount = (initialBalanceCents = 0, updatedAt = 0): BankAccount => ({
  id: DEFAULT_ACCOUNT_ID,
  name: "Conto",
  initialBalanceCents,
  initialBalanceUpdatedAt: updatedAt,
  createdAt: 0,
  updatedAt,
});

export type Ledger = {
  version: 2;
  initialBalanceCents: number;
  initialBalanceUpdatedAt: number;
  initialCashCents: number;
  initialCashUpdatedAt: number;
  transactions: Tx[];
  rules: Rule[];
  accounts: BankAccount[];
  goals: Goal[];
  trips?: Trip[];
  clearedAt?: number;
  prefs?: Prefs;
  lock?: SharedLock;
  access?: string;
};

type Prefs = { colore: string; tema: string; updatedAt: number };

export const emptyLedger = (): Ledger => ({
  version: 2,
  initialBalanceCents: 0,
  initialBalanceUpdatedAt: 0,
  initialCashCents: 0,
  initialCashUpdatedAt: 0,
  transactions: [],
  rules: [],
  accounts: [],
  goals: [],
  trips: [],
  clearedAt: 0,
});

export const accountOf = (x: { account?: Account }): Account => x.account ?? "conto";

export const accountIdOf = (x: { account?: Account; accountId?: string }): string =>
  accountOf(x) === "contanti" ? "contanti" : (x.accountId ?? DEFAULT_ACCOUNT_ID);

export const bankIdOf = (x: { accountId?: string }): string =>
  x.accountId && x.accountId !== "contanti" ? x.accountId : DEFAULT_ACCOUNT_ID;

export function activeBankAccounts(l: Ledger): BankAccount[] {
  const list = (l.accounts ?? [])
    .filter((a) => !a.deleted)
    .map((a) => (a.id === DEFAULT_ACCOUNT_ID && a.name === "Conto 1" ? { ...a, name: "Conto" } : a))
    .sort((a, b) => a.createdAt - b.createdAt || a.id.localeCompare(b.id));
  return list.length > 0 ? list : [defaultBankAccount(l.initialBalanceCents, l.initialBalanceUpdatedAt)];
}

export function uid(): string {
  const c = globalThis.crypto;
  if (c?.randomUUID) return c.randomUUID().replace(/-/g, "").slice(0, 16);
  return Math.random().toString(36).slice(2, 10) + Date.now().toString(36);
}

export function todayLocal(): string {
  const d = new Date();
  const p = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
}

export const currentMonthKey = () => todayLocal().slice(0, 7);

export function shiftMonthKey(key: string, delta: number): string {
  const [y = 1970, m = 1] = key.split("-").map(Number);
  const d = new Date(y, m - 1 + delta, 1);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
}

export function dayInMonth(key: string, day: number): string {
  const [y = 1970, m = 1] = key.split("-").map(Number);
  return `${key}-${String(Math.min(day, new Date(y, m, 0).getDate())).padStart(2, "0")}`;
}

export function materializeRecurring(ledger: Ledger, now = Date.now()): Ledger {
  const today = todayLocal();
  const current = today.slice(0, 7);
  const kept = ledger.transactions.filter((t) => !t.ruleId || t.deleted || t.edited || t.date <= today);
  const existing = new Set(kept.map((t) => t.id));
  const added: Tx[] = [];
  for (const rule of ledger.rules) {
    if (!rule.active || rule.deleted) continue;
    const step = rule.every === "anno" ? 12 : 1;
    let key = rule.startMonth;
    let guard = 0;
    while (key <= current && guard++ < 1200) {
      const id = `r_${rule.id}_${key}`;
      const date = dayInMonth(key, rule.day);
      if (date <= today && !existing.has(id)) {
        added.push({
          id,
          kind: rule.kind,
          account: accountOf(rule),
          accountId: accountOf(rule) === "conto" ? accountIdOf(rule) : undefined,
          amountCents: rule.amountCents,
          category: rule.category,
          date,
          note: rule.note,
          ruleId: rule.id,
          recurrenceMonth: key,
          updatedAt: now,
        });
        existing.add(id);
      }
      key = shiftMonthKey(key, step);
    }
  }
  if (added.length === 0 && kept.length === ledger.transactions.length) return ledger;
  return { ...ledger, transactions: [...kept, ...added] };
}

function mergeById<T extends { id: string; updatedAt: number }>(a: T[], b: T[]): T[] {
  const map = new Map<string, T>();
  for (const item of a) map.set(item.id, item);
  for (const item of b) {
    const cur = map.get(item.id);
    if (!cur || item.updatedAt > cur.updatedAt) map.set(item.id, item);
  }
  return [...map.values()];
}

export type SharedLock = { hash: string; salt: string; after: 0 | 60 | 300; updatedAt: number; off?: boolean };

function readLock(v: unknown): SharedLock | undefined {
  const x = v as SharedLock | undefined;
  if (!x || typeof x !== "object" || typeof x.hash !== "string" || typeof x.salt !== "string" || typeof x.updatedAt !== "number") return undefined;
  if (!x.off && (!x.hash || !x.salt)) return undefined;
  return { hash: x.hash, salt: x.salt, after: x.after === 0 || x.after === 300 ? x.after : 60, updatedAt: x.updatedAt, ...(x.off ? { off: true } : {}) };
}

export function mergeLedgers(a: Ledger, b: Ledger): Ledger {
  const clearedAt = Math.max(a.clearedAt ?? 0, b.clearedAt ?? 0);
  const newerBalance = b.initialBalanceUpdatedAt > a.initialBalanceUpdatedAt ? b : a;
  const newerCash = b.initialCashUpdatedAt > a.initialCashUpdatedAt ? b : a;
  return {
    version: 2,
    clearedAt,
    initialBalanceCents: newerBalance.initialBalanceUpdatedAt > clearedAt ? newerBalance.initialBalanceCents : 0,
    initialBalanceUpdatedAt: Math.max(newerBalance.initialBalanceUpdatedAt, clearedAt),
    initialCashCents: newerCash.initialCashUpdatedAt > clearedAt ? newerCash.initialCashCents : 0,
    initialCashUpdatedAt: Math.max(newerCash.initialCashUpdatedAt, clearedAt),
    transactions: mergeById(a.transactions, b.transactions).filter((t) => t.updatedAt > clearedAt),
    rules: mergeById(a.rules, b.rules).filter((r) => r.updatedAt > clearedAt),
    accounts: mergeById(a.accounts ?? [], b.accounts ?? []).filter((x) => x.updatedAt > clearedAt),
    goals: mergeById(a.goals ?? [], b.goals ?? []).filter((g) => g.updatedAt > clearedAt),
    trips: mergeById(a.trips ?? [], b.trips ?? []).filter((t) => t.updatedAt > clearedAt),
    prefs: [(b.prefs?.updatedAt ?? 0) > (a.prefs?.updatedAt ?? 0) ? b.prefs : a.prefs].find((p) => p && p.updatedAt > clearedAt),
    lock: [(b.lock?.updatedAt ?? 0) > (a.lock?.updatedAt ?? 0) ? b.lock : a.lock].find((x) => x && x.updatedAt > clearedAt),
    access: a.access ?? b.access,
  };
}

export function serializeLedger(l: Ledger): string {
  const txs = [...l.transactions].sort(
    (x, y) => x.date.localeCompare(y.date) || x.id.localeCompare(y.id),
  );
  const rules = [...l.rules].sort((x, y) => x.id.localeCompare(y.id));
  const accounts = [...(l.accounts ?? [])].sort((x, y) => x.createdAt - y.createdAt || x.id.localeCompare(y.id));
  const goals = [...(l.goals ?? [])].sort((x, y) => x.createdAt - y.createdAt || x.id.localeCompare(y.id));
  const trips = [...(l.trips ?? [])].sort((x, y) => x.createdAt - y.createdAt || x.id.localeCompare(y.id));
  const lines = [
    "{",
    `  "version": 4,`,
    `  "initialBalanceCents": ${l.initialBalanceCents},`,
    `  "initialBalanceUpdatedAt": ${l.initialBalanceUpdatedAt},`,
    `  "initialCashCents": ${l.initialCashCents},`,
    `  "initialCashUpdatedAt": ${l.initialCashUpdatedAt},`,
    `  "clearedAt": ${l.clearedAt ?? 0},`,
    ...(l.prefs ? [`  "prefs": ${JSON.stringify({ colore: l.prefs.colore, tema: l.prefs.tema, updatedAt: l.prefs.updatedAt })},`] : []),
    ...(l.lock ? [`  "lock": ${JSON.stringify(l.lock)},`] : []),
    ...(l.access ? [`  "access": ${JSON.stringify(l.access)},`] : []),
    `  "goals": [${goals.length ? "\n" + goals.map((g) => "    " + JSON.stringify(g)).join(",\n") + "\n  " : ""}],`,
    ...(trips.length ? [`  "trips": [\n${trips.map((t) => "    " + JSON.stringify(t)).join(",\n")}\n  ],`] : []),
    `  "rules": [${rules.length ? "\n" + rules.map((r) => "    " + JSON.stringify(r)).join(",\n") + "\n  " : ""}],`,
    `  "accounts": [${accounts.length ? "\n" + accounts.map((a) => "    " + JSON.stringify(a)).join(",\n") + "\n  " : ""}],`,
    `  "transactions": [${txs.length ? "\n" + txs.map((t) => "    " + JSON.stringify(t)).join(",\n") + "\n  " : ""}]`,
    "}",
    "",
  ];
  return lines.join("\n");
}

const KIND = new Set(["entrata", "spesa", "trasferimento"]);
const MONEY_KIND = new Set(["entrata", "spesa"]);
const DATE = /^\d{4}-\d{2}-\d{2}$/;
const MONTH = /^\d{4}-\d{2}$/;

export function parseLedger(raw: unknown): Ledger {
  if (!raw || typeof raw !== "object") throw new Error("File non valido");
  const obj = raw as Record<string, unknown>;
  const now = Date.now();
  if (obj.version === 1) return fromV1Backup(obj, now);
  if (obj.version !== 2 && obj.version !== 3 && obj.version !== 4) throw new Error("Versione del file non riconosciuta. Aggiorna Wallet trascinando la pagina verso il basso o riaprendola.");
  const txs = Array.isArray(obj.transactions) ? obj.transactions : [];
  const rules = Array.isArray(obj.rules) ? obj.rules : [];
  const accounts = (Array.isArray(obj.accounts) ? obj.accounts : []).filter(isBankAccount);
  return {
    version: 2,
    initialBalanceCents: Number(obj.initialBalanceCents) || 0,
    initialBalanceUpdatedAt: Number(obj.initialBalanceUpdatedAt) || 0,
    initialCashCents: Number(obj.initialCashCents) || 0,
    initialCashUpdatedAt: Number(obj.initialCashUpdatedAt) || 0,
    clearedAt: Number(obj.clearedAt) || 0,
    transactions: txs.filter(isTx),
    rules: rules.filter(isRule),
    goals: (Array.isArray(obj.goals) ? obj.goals : []).filter(isGoal),
    trips: (Array.isArray(obj.trips) ? obj.trips : []).filter(isTrip),
    lock: readLock(obj.lock),
    access: typeof obj.access === "string" && /^[A-Z0-9]{8}$/.test(obj.access) ? obj.access : undefined,
    prefs: isPrefs(obj.prefs) ? { colore: obj.prefs.colore, tema: obj.prefs.tema, updatedAt: obj.prefs.updatedAt } : undefined,
    accounts:
      accounts.length > 0
        ? accounts
        : [defaultBankAccount(Number(obj.initialBalanceCents) || 0, Number(obj.initialBalanceUpdatedAt) || 0)],
  };
}

function isPrefs(p: unknown): p is Prefs {
  const x = p as Prefs;
  return !!x && typeof x.colore === "string" && x.colore.length < 20 && typeof x.tema === "string" && x.tema.length < 20 && typeof x.updatedAt === "number";
}

function isGoal(g: unknown): g is Goal {
  const x = g as Goal;
  return (
    !!x && typeof x.id === "string" && typeof x.name === "string" &&
    Number.isInteger(x.targetCents) && Number.isInteger(x.savedCents) &&
    typeof x.createdAt === "number" && typeof x.updatedAt === "number" &&
    (x.url === undefined || typeof x.url === "string") &&
    (x.boughtTxId === undefined || typeof x.boughtTxId === "string")
  );
}

function isTrip(t: unknown): t is Trip {
  const x = t as Trip;
  return (
    !!x && typeof x.id === "string" && typeof x.name === "string" && x.name.length <= 60 &&
    DATE.test(x.startDate) && DATE.test(x.endDate) &&
    typeof x.createdAt === "number" && typeof x.updatedAt === "number"
  );
}

export const liveTrips = (l: Ledger) => (l.trips ?? []).filter((t) => !t.deleted);

function isBankAccount(a: unknown): a is BankAccount {
  const x = a as BankAccount;
  return (
    !!x && typeof x.id === "string" && typeof x.name === "string" &&
    Number.isInteger(x.initialBalanceCents) && typeof x.initialBalanceUpdatedAt === "number" &&
    typeof x.createdAt === "number" && typeof x.updatedAt === "number" &&
    (x.iban === undefined || (typeof x.iban === "string" && x.iban.length <= 34))
  );
}

export const normalizeIban = (v: string) => v.replace(/^IBAN/i, "").replace(/[^0-9a-z]/gi, "").toUpperCase();
export const formatIban = (v: string) => normalizeIban(v).replace(/(.{4})(?=.)/g, "$1 ");
export function isValidIban(v: string) {
  const s = normalizeIban(v);
  if (!/^[A-Z]{2}[0-9]{2}[A-Z0-9]{11,30}$/.test(s)) return false;
  const r = s.slice(4) + s.slice(0, 4);
  let m = 0;
  for (const ch of r) {
    const n = ch >= "A" ? String(ch.charCodeAt(0) - 55) : ch;
    for (const d of n) m = (m * 10 + Number(d)) % 97;
  }
  return m === 1;
}

function isTx(t: unknown): t is Tx {
  const x = t as Tx;
  return (
    !!x && typeof x.id === "string" && KIND.has(x.kind) && Number.isInteger(x.amountCents) &&
    typeof x.category === "string" && DATE.test(x.date) && typeof x.updatedAt === "number" &&
    (x.tripId === undefined || typeof x.tripId === "string") &&
    (x.tripCategory === undefined || typeof x.tripCategory === "string") &&
    (x.tripNote === undefined || typeof x.tripNote === "string")
  );
}

function isRule(r: unknown): r is Rule {
  const x = r as Rule;
  return (
    !!x && typeof x.id === "string" && MONEY_KIND.has(x.kind) && Number.isInteger(x.amountCents) &&
    typeof x.category === "string" && MONTH.test(x.startMonth) && typeof x.updatedAt === "number"
  );
}

function fromV1Backup(obj: Record<string, unknown>, now: number): Ledger {
  const ruleMap = new Map<number, string>();
  const rules: Rule[] = [];
  for (const r of (obj.recurringRules as Record<string, unknown>[]) ?? []) {
    const id = uid();
    ruleMap.set(Number(r.id), id);
    rules.push({
      id,
      kind: r.kind === "entrata" ? "entrata" : "spesa",
      amountCents: Number(r.amountCents),
      category: String(r.category ?? "Altro"),
      note: String(r.note ?? ""),
      day: Number(r.day) || 1,
      startMonth: String(r.startMonth),
      active: Boolean(r.active),
      updatedAt: now,
    });
  }
  const transactions: Tx[] = [];
  for (const t of (obj.transactions as Record<string, unknown>[]) ?? []) {
    const ruleId = t.ruleId != null ? (ruleMap.get(Number(t.ruleId)) ?? null) : null;
    const month = typeof t.recurrenceMonth === "string" ? t.recurrenceMonth : null;
    transactions.push({
      id: ruleId && month ? `r_${ruleId}_${month}` : uid(),
      kind: t.kind === "entrata" ? "entrata" : "spesa",
      amountCents: Number(t.amountCents),
      category: String(t.category ?? "Altro"),
      date: String(t.date),
      note: String(t.note ?? ""),
      ruleId: ruleId && month ? ruleId : null,
      recurrenceMonth: ruleId && month ? month : null,
      updatedAt: now,
    });
  }
  return {
    ...emptyLedger(),
    initialBalanceCents: Number(obj.initialBalanceCents) || 0,
    initialBalanceUpdatedAt: now,
    transactions: transactions.filter(isTx),
    rules,
  };
}

export function parseCsv(text: string): Tx[] {
  const clean = text.replace(/^﻿/, "");
  const rows: string[][] = [];
  let row: string[] = [];
  let cell = "";
  let quoted = false;
  for (let i = 0; i < clean.length; i++) {
    const ch = clean[i];
    if (quoted) {
      if (ch === '"' && clean[i + 1] === '"') { cell += '"'; i++; }
      else if (ch === '"') quoted = false;
      else cell += ch;
    } else if (ch === '"') quoted = true;
    else if (ch === ";" || ch === ",") {
      if (ch === ";" || !clean.includes(";")) { row.push(cell); cell = ""; } else cell += ch;
    } else if (ch === "\n" || ch === "\r") {
      if (ch === "\r" && clean[i + 1] === "\n") i++;
      row.push(cell); rows.push(row); row = []; cell = "";
    } else cell += ch;
  }
  if (cell || row.length) { row.push(cell); rows.push(row); }
  const now = Date.now();
  const out: Tx[] = [];
  const withAccount = /conto/i.test(rows[0]?.[2] ?? "");
  for (const r of rows.slice(1)) {
    const cells = r.map((c) => c.trim());
    const acc = withAccount ? (cells.splice(2, 1)[0] ?? "") : "";
    const [date = "", tipo = "", category = "", importo = "", note = ""] = cells;
    if (!DATE.test(date)) continue;
    const num = importo.replace(/[€\s]/g, "");
    const normalized = num.includes(",") ? num.replace(/\./g, "").replace(",", ".") : num;
    const cents = Math.round(Number(normalized) * 100);
    if (!Number.isFinite(cents) || cents === 0) continue;
    out.push({
      id: uid(),
      kind: /entrat/i.test(tipo) ? "entrata" : /trasfer/i.test(tipo) ? "trasferimento" : "spesa",
      account: /contant/i.test(acc) ? "contanti" : "conto",
      accountId: DEFAULT_ACCOUNT_ID,
      amountCents: Math.abs(cents),
      category: category || "Altro",
      date,
      note,
      ruleId: null,
      recurrenceMonth: null,
      updatedAt: now,
    });
  }
  return out;
}
