import { useMemo, useState, type FormEvent } from "react";
import { ArrowDownLeft, CalendarDays, ChevronRight, Pencil, Trash2 } from "lucide-react";
import { Doodle } from "./Doodle";
import { DateRow, FormHeader, TextRow } from "./formParts";
import { MonthDetail, type RowActions } from "./History";
import { liveTx } from "./finance";
import { liveTrips, todayLocal, uid, type Ledger, type MoneyKind, type Trip, type Tx } from "./ledger";
import { ConfirmSheet, fmt, isTouch, Sheet, SwipeRow } from "./ui";
import { AddCard, GroupHead, Hero, NewCard, Stat, type ViewProps } from "./Views";

const day = (iso: string) => new Date(`${iso}T00:00:00`);
const fmtDay = (iso: string, o: Intl.DateTimeFormatOptions) => new Intl.DateTimeFormat("it-IT", o).format(day(iso));

function tripDates(t: Trip) {
  const sameYear = t.startDate.slice(0, 4) === t.endDate.slice(0, 4);
  const sameMonth = sameYear && t.startDate.slice(5, 7) === t.endDate.slice(5, 7);
  if (t.startDate === t.endDate) return fmtDay(t.startDate, { day: "numeric", month: "short", year: "numeric" });
  const a = fmtDay(t.startDate, sameMonth ? { day: "numeric" } : sameYear ? { day: "numeric", month: "short" } : { day: "numeric", month: "short", year: "numeric" });
  return `${a} – ${fmtDay(t.endDate, { day: "numeric", month: "short", year: "numeric" })}`;
}

const tripDays = (t: Trip) => Math.max(1, Math.round((day(t.endDate).getTime() - day(t.startDate).getTime()) / 86400000) + 1);

const tripTx = (ledger: Ledger, id: string) => liveTx(ledger).filter((t) => t.tripId === id);

function totals(list: Tx[]) {
  let inc = 0;
  let exp = 0;
  for (const t of list) {
    if (t.kind === "entrata") inc += t.amountCents;
    else if (t.kind === "spesa") exp += t.amountCents;
  }
  return { inc, exp, spent: exp - inc };
}

export function usedTripCategories(ledger: Ledger): Record<MoneyKind, string[]> {
  const e = new Set<string>();
  const s = new Set<string>();
  for (const t of liveTx(ledger)) if (t.tripId && t.tripCategory) (t.kind === "entrata" ? e : s).add(t.tripCategory);
  const sort = (x: Set<string>) => [...x].sort((a, b) => a.localeCompare(b, "it"));
  return { entrata: sort(e), spesa: sort(s) };
}

function TripDelete({ trip, ledger, hidden, onDelete, onClose }: { trip: Trip; ledger: Ledger; hidden: boolean; onDelete: (withTx: boolean) => void; onClose: () => void }) {
  const list = tripTx(ledger, trip.id);
  const { spent } = totals(list);
  const pick = (withTx: boolean) => () => { onClose(); onDelete(withTx); };
  return (
    <ConfirmSheet
      title={`Eliminare ${trip.name}?`}
      text={list.length ? `Il viaggio ha ${list.length} ${list.length === 1 ? "spesa" : "spese"}${hidden ? "" : ` per ${fmt(spent, false)}`}.` : undefined}
      options={
        list.length
          ? [
              { label: "Elimina viaggio e spese", hint: "Le spese spariscono anche dal conto, dai contanti e dallo storico", danger: true, onClick: pick(true) },
              { label: "Elimina solo il viaggio", hint: "Le spese restano nel conto e nei contanti", onClick: pick(false) },
            ]
          : [{ label: "Elimina", danger: true, onClick: pick(false) }]
      }
      onClose={onClose}
    />
  );
}

function TripRow({ trip, ledger, hidden, onOpen, onDelete }: { trip: Trip; ledger: Ledger; hidden: boolean; onOpen: () => void; onDelete: () => void }) {
  const list = tripTx(ledger, trip.id);
  const { spent } = totals(list);
  return (
    <SwipeRow onDelete={onDelete}>
      <button type="button" onClick={onOpen} className="row-btn flex w-full items-center gap-3 px-3.5 py-3 text-left">
        <span className="flex h-10 w-10 shrink-0 items-center justify-center" aria-hidden>
          <Doodle kind="suitcase" size={48} />
        </span>
        <span className="min-w-0 flex-1">
          <span className="flex min-w-0 items-center gap-2">
            <span className="truncate text-[16px] font-semibold leading-6">{trip.name}</span>
          </span>
          <span className="mt-0.5 block truncate text-[13px] text-[var(--dim)]">{tripDates(trip)}</span>
        </span>
        <span className="font-display shrink-0 text-[17px] font-semibold tabular-nums" style={{ color: hidden ? "var(--dim)" : "var(--text)" }}>{fmt(spent, hidden)}</span>
        <ChevronRight size={18} aria-hidden className="shrink-0 text-[var(--dim)]" />
      </button>
    </SwipeRow>
  );
}

export function TripsView({ ledger, hidden, setHidden, onOpen, onNew, onDelete }: { ledger: Ledger; hidden: boolean; setHidden: ViewProps["setHidden"]; onOpen: (id: string) => void; onNew: () => void; onDelete: (id: string, withTx: boolean) => void }) {
  const [ask, setAsk] = useState<Trip | null>(null);
  const today = todayLocal();
  const trips = liveTrips(ledger);
  const now = trips.filter((t) => t.startDate <= today && t.endDate >= today).sort((a, b) => a.startDate.localeCompare(b.startDate));
  const next = trips.filter((t) => t.startDate > today).sort((a, b) => a.startDate.localeCompare(b.startDate));
  const past = trips.filter((t) => t.endDate < today).sort((a, b) => b.endDate.localeCompare(a.endDate));
  const lines = [now.length ? `${now.length} in corso` : "", next.length ? `${next.length} in programma` : "", past.length ? `${past.length} ${past.length === 1 ? "concluso" : "conclusi"}` : ""].filter(Boolean);
  const first = [now, next, past].find((l) => l.length > 0);
  const group = (label: string, list: Trip[]) =>
    list.length > 0 && (
      <section aria-label={label}>
        <GroupHead label={label} eye={list === first ? { hidden, setHidden } : undefined} />
        <ul className="card divide-y divide-[var(--border)] overflow-hidden">
          {list.map((t) => <TripRow key={t.id} trip={t} ledger={ledger} hidden={hidden} onOpen={() => onOpen(t.id)} onDelete={() => setAsk(t)} />)}
        </ul>
      </section>
    );
  return (
    <div className="mx-auto max-w-xl space-y-3">
      <NewCard doodle="travel" title="Nuovo viaggio" lines={lines.length ? lines : ["Dove vuoi andare?"]} tour="nuovo-viaggio" onClick={onNew} />
      {group("In corso", now)}
      {group("In programma", next)}
      {group("Conclusi", past)}
      {ask && <TripDelete trip={ask} ledger={ledger} hidden={hidden} onDelete={(withTx) => onDelete(ask.id, withTx)} onClose={() => setAsk(null)} />}
    </div>
  );
}

export function TripSheet({ trip, onSave, onClose }: { trip: Trip | null; onSave: (t: Trip) => void; onClose: () => void }) {
  const [name, setName] = useState(trip?.name ?? "");
  const [start, setStart] = useState(trip?.startDate ?? todayLocal());
  const [end, setEnd] = useState(trip?.endDate ?? todayLocal());
  const ok = name.trim().length > 0 && end >= start;
  const title = trip ? "Viaggio" : "Nuovo viaggio";
  const submit = (e?: FormEvent) => {
    e?.preventDefault();
    if (!ok) return;
    const now = Date.now();
    onSave({ id: trip?.id ?? uid(), name: name.trim().slice(0, 60), startDate: start, endDate: end, createdAt: trip?.createdAt ?? now, updatedAt: now });
  };
  return (
    <Sheet title={title} onClose={onClose} center header={<FormHeader title={title} onCancel={onClose} onConfirm={() => submit()} confirmLabel={trip ? "Salva" : "Aggiungi"} canConfirm={ok} color="var(--accent)" />}>
      <form onSubmit={submit} className="pt-2">
        <Doodle kind="suitcase" size={90} className="mx-auto block" />
        <div className="form-group mt-3 divide-y divide-[var(--border)] overflow-hidden rounded-2xl bg-[var(--surface)]">
          <TextRow label="Luogo" value={name} onChange={setName} placeholder="Lisbona, Puglia…" maxLength={60} />
          <DateRow label="Dal" value={start} onChange={(v) => { setStart(v); if (end < v) setEnd(v); }} />
          <DateRow label="Al" value={end} onChange={setEnd} />
        </div>
        {end < start && <p role="alert" className="mt-2 px-1 text-sm text-[var(--expense)]">La data di fine viene prima di quella di inizio.</p>}
        <button type="submit" className="sr-only">Salva</button>
      </form>
    </Sheet>
  );
}

export function TripPage({ ledger, trip, hidden, setHidden, actions, onAdd, onEdit, onDelete }: { ledger: Ledger; trip: Trip; hidden: boolean; setHidden: ViewProps["setHidden"]; actions: RowActions; onAdd: () => void; onEdit: () => void; onDelete: (withTx: boolean) => void }) {
  const [confirm, setConfirm] = useState(false);
  const list = useMemo(() => tripTx(ledger, trip.id), [ledger, trip.id]);
  const shown = useMemo(() => list.map((t) => ({ ...t, category: t.tripCategory ?? t.category, note: t.tripNote ?? "" })), [list]);
  const byId = useMemo(() => new Map(list.map((t) => [t.id, t])), [list]);
  const { spent } = totals(list);
  const days = tripDays(trip);
  const back: RowActions = {
    ...actions,
    onEdit: (t) => actions.onEdit(byId.get(t.id) ?? t),
    onDelete: (t) => actions.onDelete(byId.get(t.id) ?? t),
  };
  return (
    <div className="mx-auto max-w-xl space-y-3">
      <Hero label="Speso per il viaggio" cents={spent} hidden={hidden} setHidden={setHidden} doodle="suitcase">
        <div className="mt-4 grid grid-cols-2 gap-2">
          <button type="button" onClick={onEdit} className="stat min-w-0 rounded-2xl bg-[var(--surface-alt)] px-3 py-2.5 text-left">
            <p className="flex items-center gap-1 truncate text-xs font-medium text-[var(--dim)]"><CalendarDays size={13} aria-hidden /> {tripDates(trip)}</p>
            <p className="font-display mt-0.5 flex items-center gap-1.5 text-[20px] font-semibold tabular-nums">{days} {days === 1 ? "giorno" : "giorni"} <Pencil size={13} aria-hidden className="text-[var(--dim)]" /></p>
          </button>
          <Stat label="Media al giorno" cents={Math.round(Math.max(0, spent) / days)} hidden={hidden} tone="out" icon={<ArrowDownLeft size={13} aria-hidden />} />
        </div>
      </Hero>
      <AddCard flush title="Aggiungi movimento" onClick={onAdd} />
      <h3 className="group-title mb-1.5 mt-4 px-4">Movimenti</h3>
      {shown.length > 0 ? (
        <div className="card overflow-hidden">
          <MonthDetail list={shown} scope="tutto" hidden={hidden} actions={back} month={trip.startDate.slice(0, 7)} label={trip.name} noFilter />
        </div>
      ) : (
        <div className="card flex items-center gap-3 px-4 py-4">
          <Doodle kind="empty" size={44} className="empty-doodle shrink-0" />
          <p className="text-[15px] text-[var(--dim)]">Ancora nessun movimento per questo viaggio.</p>
        </div>
      )}
      <div className="card mt-6 overflow-hidden">
        <button type="button" onClick={onEdit} className="row-btn flex min-h-[50px] w-full items-center gap-3 px-4 text-left text-[15px]">
          <Pencil size={17} aria-hidden className="text-[var(--dim)]" /> <span className="flex-1">Modifica luogo e date</span> <ChevronRight size={18} aria-hidden className="text-[var(--dim)]" />
        </button>
        {!isTouch() && <button type="button" onClick={() => setConfirm(true)} className="row-btn flex min-h-[50px] w-full items-center gap-3 border-t border-[var(--border)] px-4 text-left text-[15px] text-[var(--expense)]">
          <Trash2 size={17} aria-hidden /> Elimina viaggio
        </button>}
      </div>
      {confirm && <TripDelete trip={trip} ledger={ledger} hidden={hidden} onDelete={onDelete} onClose={() => setConfirm(false)} />}
    </div>
  );
}
