import { useState, type FormEvent } from "react";
import { Check, ExternalLink, Eye, EyeOff, Plus, Target, Trash2 } from "lucide-react";
import { AmountInput, FormHeader, overwrite, row, selectAll, TextRow } from "./formParts";
import { uid, type Goal, type Ledger } from "./ledger";
import { centsToInput, fmt, parseAmountToCents, Sheet } from "./ui";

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

function GoalRow({ goal, hidden, filled, onClick }: { goal: Goal; hidden: boolean; filled: boolean; onClick: () => void }) {
  const pct = goal.targetCents > 0 ? Math.min(1, goal.savedCents / goal.targetCents) : 0;
  const left = Math.max(0, goal.targetCents - goal.savedCents);
  const done = left === 0 && goal.targetCents > 0;
  const link = goal.url ? linkOf(goal.url) : null;
  return (
    <li className={`goal-pill ${filled ? "goal-pill-filled" : "card"} relative px-5 py-4`}>
      <button type="button" onClick={onClick} aria-label={`Modifica ${goal.name}`} className="goal-hit absolute inset-0 rounded-[inherit]" />
      <span className="pointer-events-none relative flex items-center justify-between gap-3">
        <span className="flex min-w-0 items-center gap-2">
          <span className="truncate text-[16px] font-semibold">{goal.name}</span>
          {link && (
            <a href={link} target="_blank" rel="noopener noreferrer" aria-label={`Apri il link di ${goal.name}`} className="goal-link pointer-events-auto flex h-7 w-7 shrink-0 items-center justify-center rounded-full">
              <ExternalLink size={14} aria-hidden />
            </a>
          )}
        </span>
        <span className="goal-note shrink-0 text-[13px] font-medium tabular-nums">
          {done ? <span className="inline-flex items-center gap-1"><Check size={14} aria-hidden /> Raggiunto</span> : hidden ? fmt(0, true) : `mancano ${fmt(left, false)}`}
        </span>
      </span>
      <span className="goal-track pointer-events-none relative mt-2.5 block h-2 overflow-hidden rounded-full" aria-hidden>
        <span className="goal-fill block h-full rounded-full transition-[width] duration-500" style={{ width: `${pct * 100}%` }} />
      </span>
      <span className="goal-note pointer-events-none relative mt-2 flex justify-between text-[13px] tabular-nums">
        <span>{fmt(goal.savedCents, hidden)} di {fmt(goal.targetCents, hidden)}</span>
        <span>{Math.round(pct * 100)}%</span>
      </span>
    </li>
  );
}

function GoalSheet({ goal, onSave, onDelete, onClose }: { goal: Goal | null; onSave: (g: Goal) => void; onDelete: (() => void) | null; onClose: () => void }) {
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
    onSave({ id: goal?.id ?? uid(), name: name.trim(), targetCents: t!, savedCents: s!, ...(link ? { url: link } : {}), createdAt: goal?.createdAt ?? now, updatedAt: now });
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
        {onDelete && (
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

  const saveGoal = (g: Goal) => {
    update((l) => ({ ...l, goals: l.goals.some((x) => x.id === g.id) ? l.goals.map((x) => (x.id === g.id ? g : x)) : [...l.goals, g] }));
    setGoal(null);
  };
  const deleteGoal = (id: string) => {
    const now = Date.now();
    update((l) => ({ ...l, goals: l.goals.map((x) => (x.id === id ? { ...x, deleted: true, updatedAt: now } : x)) }));
    setGoal(null);
  };

  return (
    <div className="mx-auto max-w-xl space-y-6">
      <section aria-label="Obiettivi">
        <div className="flex items-center gap-2 px-1 pb-3">
          <h2 className="flex min-w-0 flex-1 items-center gap-2 text-base font-semibold">
            <Target size={17} aria-hidden /> Obiettivi
          </h2>
          <button type="button" onClick={() => setHidden((v) => !v)} aria-pressed={hidden} aria-label={hidden ? "Mostra gli importi" : "Nascondi gli importi"} className="icon-btn flex h-8 w-8 items-center justify-center rounded-full bg-[var(--surface-alt)]">
            {hidden ? <EyeOff size={16} aria-hidden /> : <Eye size={16} aria-hidden />}
          </button>
          <button type="button" onClick={() => setGoal("new")} aria-label="Nuovo obiettivo" className="icon-btn flex h-8 w-8 items-center justify-center rounded-full bg-[var(--surface-alt)]">
            <Plus size={17} aria-hidden />
          </button>
        </div>
        {goals.length > 0 && (
          <ul className="space-y-3">
            {goals.map((g, i) => <GoalRow key={g.id} goal={g} hidden={hidden} filled={i % 2 === 1} onClick={() => setGoal(g)} />)}
          </ul>
        )}
      </section>

      {goal && (
        <GoalSheet
          goal={goal === "new" ? null : goal}
          onClose={() => setGoal(null)}
          onDelete={goal === "new" ? null : () => deleteGoal(goal.id)}
          onSave={saveGoal}
        />
      )}
    </div>
  );
}
