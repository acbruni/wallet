import { useState, type FormEvent, type ReactNode } from "react";
import { Check, ExternalLink, ShoppingBag, Trash2, Undo2 } from "lucide-react";
import { FitAmount, GroupHead, NewCard } from "./Views";
import { AmountInput, DateRow, FormHeader, overwrite, row, selectAll, SelectRow, TextRow } from "./formParts";
import { accountOf, activeBankAccounts, bankIdOf, DEFAULT_ACCOUNT_ID, todayLocal, uid, type Account, type BankAccount, type Goal, type Ledger, type Tx } from "./ledger";
import { centsToInput, ConfirmSheet, fmt, isTouch, parseAmountToCents, Sheet, SwipeRow } from "./ui";

function linkOf(raw: string): string | null {
  const v = raw.trim();
  if (!v) return null;
  try {
    const u = new URL(/^[a-z][a-z0-9+.-]*:/i.test(v) ? v : `https://${v}`);
    return u.protocol === "https:" || u.protocol === "http:" ? u.href : null;
  } catch {
    return null;
  }
}

function Ring({ pct, done }: { pct: number; done: boolean }) {
  const r = 24;
  const c = 2 * Math.PI * r;
  return (
    <span className="pointer-events-none relative flex h-[52px] w-[52px] shrink-0 items-center justify-center">
      <svg viewBox="0 0 58 58" width="52" height="52" className="absolute inset-0" aria-hidden>
        <circle cx="29" cy="29" r={r} fill="none" strokeWidth="5" className="goal-ring-track" />
        <circle cx="29" cy="29" r={r} fill="none" strokeWidth="5" strokeLinecap="round" className="goal-ring-fill" strokeDasharray={`${c * pct} ${c}`} transform="rotate(-90 29 29)" />
      </svg>
      {done ? <Check size={20} aria-hidden className="relative text-[var(--accent)]" /> : <span className="relative text-[13px] font-bold tabular-nums">{Math.round(pct * 100)}%</span>}
    </span>
  );
}

const dayLabel = (iso: string) => new Intl.DateTimeFormat("it-IT", { day: "numeric", month: "short", year: iso.slice(0, 4) === todayLocal().slice(0, 4) ? undefined : "numeric" }).format(new Date(`${iso}T00:00:00`));
const payLabel = (tx: Tx, accounts: BankAccount[]) =>
  accountOf(tx) === "contanti" ? "Contanti" : accounts.length > 1 ? (accounts.find((a) => a.id === bankIdOf(tx))?.name ?? "Conto") : "Conto";

function GoalRow({ goal, hidden, onClick, onDelete, bought }: { goal: Goal; hidden: boolean; onClick: () => void; onDelete: () => void; bought?: string }) {
  const pct = goal.targetCents > 0 ? Math.min(1, goal.savedCents / goal.targetCents) : 0;
  const left = Math.max(0, goal.targetCents - goal.savedCents);
  const done = left === 0 && goal.targetCents > 0;
  const link = goal.url ? linkOf(goal.url) : null;
  return (
    <SwipeRow className="flex items-center gap-3 px-3.5 py-3" onDelete={onDelete}>
      <button type="button" onClick={onClick} aria-label={`Modifica ${goal.name}`} className="goal-hit absolute inset-0" />
      <Ring pct={pct} done={done} />
      <span className="pointer-events-none relative min-w-0 flex-1">
        <span className="flex min-w-0 items-center gap-1.5">
          <span className="truncate text-[16px] font-semibold">{goal.name}</span>
          {link && (
            <a href={link} target="_blank" rel="noopener noreferrer" aria-label={`Apri il link di ${goal.name}`} className="goal-link pointer-events-auto flex h-6 w-6 shrink-0 items-center justify-center rounded-full">
              <ExternalLink size={12} aria-hidden />
            </a>
          )}
        </span>
        <span className="mt-0.5 block truncate text-[13px] text-[var(--dim)] tabular-nums">
          {bought ?? (done ? `${fmt(goal.targetCents, hidden)} messi da parte` : `${fmt(goal.savedCents, hidden)} di ${fmt(goal.targetCents, hidden)}`)}
        </span>
      </span>
      {!done && (
        <span className="pointer-events-none relative flex max-w-[42%] shrink-0 flex-col items-end text-right">
          <span className="text-[12px] text-[var(--dim)]">mancano</span>
          <FitAmount text={fmt(left, hidden)} base={18} min={11} className="font-display max-w-full font-semibold tabular-nums" />
        </span>
      )}
    </SwipeRow>
  );
}

function BuyBox({ accounts, boughtTx, hidden, onBuy, onUnbuy }: { accounts: BankAccount[]; boughtTx: Tx | null; hidden: boolean; onBuy: (account: Account, accountId: string | undefined, date: string) => void; onUnbuy: () => void }) {
  const [account, setAccount] = useState<Account>("conto");
  const [accountId, setAccountId] = useState(accounts[0]?.id ?? DEFAULT_ACCOUNT_ID);
  const [date, setDate] = useState(todayLocal());
  if (boughtTx) {
    return (
      <div className="form-group mt-4 overflow-hidden rounded-2xl bg-[var(--surface)]">
        <p className="flex items-center gap-2 px-4 pt-3.5 text-[15px] font-semibold"><ShoppingBag size={17} aria-hidden className="text-[var(--accent)]" /> Acquistato</p>
        <p className="px-4 pb-3.5 pt-1 text-sm text-[var(--dim)]">
          Il {dayLabel(boughtTx.date)} con {payLabel(boughtTx, accounts)}: {fmt(boughtTx.amountCents, hidden)} registrati tra le uscite.
        </p>
        <button type="button" onClick={onUnbuy} className="flex min-h-[46px] w-full items-center justify-center gap-2 border-t border-[var(--border)] text-[15px] text-[var(--expense)]">
          <Undo2 size={16} aria-hidden /> Annulla acquisto
        </button>
      </div>
    );
  }
  const shown = account === "contanti" ? "Contanti" : accounts.length > 1 ? (accounts.find((a) => a.id === accountId)?.name ?? "Conto") : "Conto";
  return (
    <div className="mt-4">
      <h3 className="group-title mb-1.5 px-4">Acquisto</h3>
      <div className="form-group divide-y divide-[var(--border)] overflow-hidden rounded-2xl bg-[var(--surface)]">
        <SelectRow label="Pagato con" shown={shown} value={account === "contanti" ? "contanti" : accountId} onChange={(v) => { if (v === "contanti") setAccount("contanti"); else { setAccount("conto"); setAccountId(v); } }}>
          {accounts.length > 1 ? accounts.map((a) => <option key={a.id} value={a.id}>{a.name}</option>) : <option value={accounts[0]?.id ?? DEFAULT_ACCOUNT_ID}>Conto</option>}
          <option value="contanti">Contanti</option>
        </SelectRow>
        <DateRow label="Data" value={date} onChange={setDate} />
        <button type="button" onClick={() => onBuy(account, account === "conto" ? accountId : undefined, date)} className="flex min-h-[48px] w-full items-center justify-center gap-2 text-[15px] font-semibold text-[var(--accent)]">
          <ShoppingBag size={17} aria-hidden /> Segna come acquistato
        </button>
      </div>
    </div>
  );
}

function GoalSheet({ goal, onSave, onDelete, onClose, buy }: { goal: Goal | null; onSave: (g: Goal) => void; onDelete: (() => void) | null; onClose: () => void; buy?: ReactNode }) {
  const [name, setName] = useState(goal?.name ?? "");
  const [target, setTarget] = useState(goal ? centsToInput(goal.targetCents) : "");
  const [saved, setSaved] = useState(goal && goal.savedCents > 0 ? centsToInput(goal.savedCents) : "");
  const [url, setUrl] = useState(goal?.url ?? "");
  const link = linkOf(url);
  const [freshSaved, setFreshSaved] = useState(true);
  const t = parseAmountToCents(target);
  const s = saved.trim() ? parseAmountToCents(saved, true) : 0;
  const ok = name.trim().length > 0 && t !== null && s !== null && s >= 0 && (!url.trim() || link !== null);
  const title = goal ? "Obiettivo" : "Nuovo obiettivo";
  const submit = (e?: FormEvent) => {
    e?.preventDefault();
    if (!ok) return;
    const now = Date.now();
    onSave({ id: goal?.id ?? uid(), name: name.trim(), targetCents: t!, savedCents: s!, ...(link ? { url: link } : {}), ...(goal?.boughtTxId ? { boughtTxId: goal.boughtTxId } : {}), createdAt: goal?.createdAt ?? now, updatedAt: now });
  };
  return (
    <Sheet title={title} onClose={onClose} center header={<FormHeader title={title} onCancel={onClose} onConfirm={() => submit()} confirmLabel={goal ? "Salva" : "Aggiungi"} canConfirm={ok} color="var(--accent)" />}>
      <form onSubmit={submit} className="pt-2">
        <AmountInput value={target} onChange={setTarget} color="var(--accent)" />
        <div className="form-group mt-3 divide-y divide-[var(--border)] overflow-hidden rounded-2xl bg-[var(--surface)]">
          <TextRow label="Cosa" value={name} onChange={setName} placeholder="Bici, viaggio…" maxLength={40} />
          <label className={row}>
            <span className="text-[15px]">Messi da parte</span>
            <input
              inputMode="decimal"
              placeholder="0,00"
              value={saved}
              onFocus={(e) => { setFreshSaved(true); selectAll(e.currentTarget); }}
              onChange={(e) => { setFreshSaved(false); setSaved(overwrite(saved, e.target.value, freshSaved)); }}
              className="min-w-0 flex-1 bg-transparent text-right text-base tabular-nums outline-none placeholder:text-[var(--hint)]"
              style={{ opacity: freshSaved && saved ? 0.35 : 1 }}
            />
          </label>
          <label className={row}>
            <span className="text-[15px]">Link</span>
            <input
              type="url"
              inputMode="url"
              autoCapitalize="off"
              autoCorrect="off"
              spellCheck={false}
              maxLength={500}
              placeholder="Facoltativo"
              value={url}
              onChange={(e) => setUrl(e.target.value)}
              className="min-w-0 flex-1 bg-transparent text-right text-base outline-none placeholder:text-[var(--hint)]"
            />
          </label>
        </div>
        {buy}
        {onDelete && !isTouch() && (
          <button type="button" onClick={onDelete} className="form-group mt-4 flex min-h-[46px] w-full items-center justify-center gap-2 rounded-2xl bg-[var(--surface)] text-[15px] text-[var(--expense)]">
            <Trash2 size={16} aria-hidden /> Elimina obiettivo
          </button>
        )}
        <button type="submit" className="sr-only">Salva</button>
      </form>
    </Sheet>
  );
}

export function PiggyView({
  ledger,
  update,
  hidden,
  setHidden,
}: {
  ledger: Ledger;
  update: (fn: (l: Ledger) => Ledger) => void;
  hidden: boolean;
  setHidden: (fn: (v: boolean) => boolean) => void;
}) {
  const [goal, setGoal] = useState<Goal | null | "new">(null);
  const goals = ledger.goals.filter((g) => !g.deleted).sort((a, b) => a.createdAt - b.createdAt);
  const isDone = (g: Goal) => g.targetCents > 0 && g.savedCents >= g.targetCents;
  const accounts = activeBankAccounts(ledger);
  const txOf = (g: Goal) => (g.boughtTxId ? (ledger.transactions.find((t) => t.id === g.boughtTxId && !t.deleted) ?? null) : null);
  const bought = goals.filter((g) => isDone(g) && txOf(g));
  const done = goals.filter((g) => isDone(g) && !txOf(g));
  const active = goals.filter((g) => !isDone(g));
  const reached = done.length;
  const open = active.length;
  const buyGoal = (g: Goal, account: Account, accountId: string | undefined, date: string) => {
    const now = Date.now();
    const id = uid();
    const tx: Tx = { id, kind: "spesa", account, accountId, amountCents: g.targetCents, category: "Obiettivi", date, note: g.name, ruleId: null, recurrenceMonth: null, updatedAt: now };
    update((l) => ({ ...l, transactions: [...l.transactions, tx], goals: l.goals.map((x) => (x.id === g.id ? { ...x, boughtTxId: id, updatedAt: now } : x)) }));
    setGoal(null);
  };
  const unbuyGoal = (g: Goal) => {
    const now = Date.now();
    update((l) => ({
      ...l,
      transactions: l.transactions.map((t) => (t.id === g.boughtTxId ? { ...t, deleted: true, updatedAt: now } : t)),
      goals: l.goals.map((x) => {
        if (x.id !== g.id) return x;
        const rest = { ...x, updatedAt: now };
        delete rest.boughtTxId;
        return rest;
      }),
    }));
    setGoal(null);
  };

  const saveGoal = (g: Goal) => {
    update((l) => ({ ...l, goals: l.goals.some((x) => x.id === g.id) ? l.goals.map((x) => (x.id === g.id ? g : x)) : [...l.goals, g] }));
    setGoal(null);
  };
  const [askDelete, setAskDelete] = useState<Goal | null>(null);
  const deleteGoal = (id: string, withTx = false) => {
    const now = Date.now();
    update((l) => {
      const g = l.goals.find((x) => x.id === id);
      return {
        ...l,
        goals: l.goals.map((x) => (x.id === id ? { ...x, deleted: true, updatedAt: now } : x)),
        transactions: withTx && g?.boughtTxId ? l.transactions.map((t) => (t.id === g.boughtTxId ? { ...t, deleted: true, updatedAt: now } : t)) : l.transactions,
      };
    });
    setAskDelete(null);
    setGoal(null);
  };

  return (
    <div className="mx-auto max-w-xl space-y-3">
      <NewCard
        doodle="piggy"
        title="Nuovo obiettivo"
        lines={goals.length === 0 ? ["Cosa vuoi comprare?"] : [[open ? `${open} in corso` : "", reached ? `${reached} ${reached === 1 ? "raggiunto" : "raggiunti"}` : "", bought.length ? `${bought.length} ${bought.length === 1 ? "acquistato" : "acquistati"}` : ""].filter(Boolean).join(" · ")]}
        tour="nuovo-obiettivo"
        onClick={() => setGoal("new")}
      />
      {active.length > 0 && (
        <section aria-label="In corso">
          <GroupHead label="In corso" eye={{ hidden, setHidden }} />
          <ul className="card divide-y divide-[var(--border)] overflow-hidden">
            {active.map((g) => <GoalRow key={g.id} goal={g} hidden={hidden} onClick={() => setGoal(g)} onDelete={() => setAskDelete(g)} />)}
          </ul>
        </section>
      )}
      {done.length > 0 && (
        <section aria-label="Raggiunti">
          <GroupHead label="Raggiunti" eye={active.length ? undefined : { hidden, setHidden }} />
          <ul className="card divide-y divide-[var(--border)] overflow-hidden">
            {done.map((g) => <GoalRow key={g.id} goal={g} hidden={hidden} onClick={() => setGoal(g)} onDelete={() => setAskDelete(g)} />)}
          </ul>
        </section>
      )}
      {bought.length > 0 && (
        <section aria-label="Acquistati">
          <GroupHead label="Acquistati" eye={active.length || done.length ? undefined : { hidden, setHidden }} />
          <ul className="card divide-y divide-[var(--border)] overflow-hidden">
            {bought.map((g) => { const t = txOf(g)!; return <GoalRow key={g.id} goal={g} hidden={hidden} onClick={() => setGoal(g)} onDelete={() => setAskDelete(g)} bought={`Acquistato il ${dayLabel(t.date)} · ${payLabel(t, accounts)}`} />; })}
          </ul>
        </section>
      )}

      {goal && (
        <GoalSheet
          goal={goal === "new" ? null : goal}
          onClose={() => setGoal(null)}
          onDelete={goal === "new" ? null : () => setAskDelete(goal)}
          onSave={saveGoal}
          buy={goal !== "new" && isDone(goal) ? <BuyBox accounts={accounts} boughtTx={txOf(goal)} hidden={hidden} onBuy={(a, id, d) => buyGoal(goal, a, id, d)} onUnbuy={() => unbuyGoal(goal)} /> : undefined}
        />
      )}
      {askDelete && (() => {
        const t = txOf(askDelete);
        return (
          <ConfirmSheet
            title={`Eliminare ${askDelete.name}?`}
            options={
              t
                ? [
                    { label: "Elimina obiettivo e uscita", hint: "L'uscita sparisce anche dal conto o dai contanti e dallo storico", danger: true, onClick: () => deleteGoal(askDelete.id, true) },
                    { label: "Elimina solo l'obiettivo", hint: "L'uscita resta nello storico", onClick: () => deleteGoal(askDelete.id, false) },
                  ]
                : [{ label: "Elimina", danger: true, onClick: () => deleteGoal(askDelete.id) }]
            }
            onClose={() => setAskDelete(null)}
          />
        );
      })()}
    </div>
  );
}
