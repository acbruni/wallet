import { useState, type FormEvent } from "react";
import { Check, Eye, EyeOff, Plus, Target, Trash2 } from "lucide-react";
import { AmountInput, FormHeader, row, TextRow } from "./formParts";
import { uid, type Goal, type Ledger } from "./ledger";
import { centsToInput, fmt, parseAmountToCents, Sheet } from "./ui";

function GoalRow({ goal, hidden, onClick }: { goal: Goal; hidden: boolean; onClick: () => void }) {
  const pct = goal.targetCents > 0 ? Math.min(1, goal.savedCents / goal.targetCents) : 0;
  const left = Math.max(0, goal.targetCents - goal.savedCents);
  const done = left === 0 && goal.targetCents > 0;
  return (
    <li>
      <button type="button" onClick={onClick} className="row-btn block w-full px-4 py-4 text-left">
        <span className="flex items-baseline justify-between gap-3">
          <span className="truncate text-[16px] font-semibold">{goal.name}</span>
          <span className="shrink-0 text-[13px] font-medium tabular-nums" style={{ color: done ? "var(--accent)" : "var(--dim)" }}>
            {done ? <span className="inline-flex items-center gap-1"><Check size={14} aria-hidden /> Raggiunto</span> : hidden ? fmt(0, true) : `mancano ${fmt(left, false)}`}
          </span>
        </span>
        <span className="mt-2.5 block h-2 overflow-hidden rounded-full bg-[var(--surface-alt)]" aria-hidden>
          <span className="block h-full rounded-full bg-[var(--accent)] transition-[width] duration-500" style={{ width: `${pct * 100}%` }} />
        </span>
        <span className="mt-2 flex justify-between text-[13px] tabular-nums text-[var(--dim)]">
          <span>{fmt(goal.savedCents, hidden)} di {fmt(goal.targetCents, hidden)}</span>
          <span>{Math.round(pct * 100)}%</span>
        </span>
      </button>
    </li>
  );
}

function GoalSheet({ goal, onSave, onDelete, onClose }: { goal: Goal | null; onSave: (g: Goal) => void; onDelete: (() => void) | null; onClose: () => void }) {
  const [name, setName] = useState(goal?.name ?? "");
  const [target, setTarget] = useState(goal ? centsToInput(goal.targetCents) : "");
  const [saved, setSaved] = useState(goal ? centsToInput(goal.savedCents) : "");
  const [freshSaved, setFreshSaved] = useState(true);
  const t = parseAmountToCents(target);
  const s = saved.trim() ? parseAmountToCents(saved) : 0;
  const ok = name.trim().length > 0 && t !== null && s !== null;
  const title = goal ? "Obiettivo" : "Nuovo obiettivo";
  const submit = (e?: FormEvent) => {
    e?.preventDefault();
    if (!ok) return;
    const now = Date.now();
    onSave({ id: goal?.id ?? uid(), name: name.trim().slice(0, 40), targetCents: t!, savedCents: s!, createdAt: goal?.createdAt ?? now, updatedAt: now });
  };
  return (
    <Sheet title={title} onClose={onClose} center header={<FormHeader title={title} onCancel={onClose} onConfirm={() => submit()} confirmLabel={goal ? "Salva" : "Aggiungi"} canConfirm={ok} color="var(--accent)" />}>
      <form onSubmit={submit} className="pt-2">
        <AmountInput value={target} onChange={setTarget} color="var(--accent)" />
        <div className="form-group mt-3 divide-y divide-[var(--border)] overflow-hidden rounded-2xl bg-[var(--surface)]">
          <TextRow label="Cosa" value={name} onChange={setName} placeholder="Bici, viaggio…" />
          <label className={row}>
            <span className="text-[15px]">Messi da parte</span>
            <input
              inputMode="decimal"
              placeholder="0,00"
              value={saved}
              onFocus={(e) => { setFreshSaved(true); e.currentTarget.select(); }}
              onChange={(e) => { setFreshSaved(false); setSaved(e.target.value); }}
              className="min-w-0 flex-1 bg-transparent text-right text-base tabular-nums outline-none placeholder:text-[var(--hint)]"
              style={{ opacity: freshSaved && saved ? 0.35 : 1 }}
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
      <section aria-label="Obiettivi" className="card overflow-hidden">
        <div className="flex items-center gap-2 px-4 pb-3 pt-4">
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
          <ul className="divide-y divide-[var(--border)] border-t border-[var(--border)]">
            {goals.map((g) => <GoalRow key={g.id} goal={g} hidden={hidden} onClick={() => setGoal(g)} />)}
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
