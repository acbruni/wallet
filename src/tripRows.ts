import { accountIdOf, activeBankAccounts, dayInMonth, liveTrips, type Ledger, type Tx } from "./ledger";
import { liveTx } from "./finance";
import { monthName } from "./ui";

export type Row = Tx & { opens?: string; from?: string; to?: string; split?: boolean };
export type TripInfo = { trips: Map<string, { title: string; split: boolean; start: string; end: string }>; accounts: Map<string, string> };

export function tripInfo(ledger: Ledger): TripInfo {
  const months = new Map<string, Set<string>>();
  for (const t of liveTx(ledger)) {
    if (!t.tripId) continue;
    const m = months.get(t.tripId) ?? new Set<string>();
    m.add(t.date.slice(0, 7));
    months.set(t.tripId, m);
  }
  const banks = activeBankAccounts(ledger);
  return {
    trips: new Map(liveTrips(ledger).map((t) => [t.id, { title: /^viaggio\b/i.test(t.name) ? t.name : `Viaggio ${t.name}`, split: (months.get(t.id)?.size ?? 0) > 1, start: t.startDate, end: t.endDate }])),
    accounts: new Map(banks.map((a) => [a.id, banks.length > 1 ? a.name : "conto"])),
  };
}

const keyOf = (info: TripInfo, t: Tx) => (t.tripId && info.trips.has(t.tripId) ? `${t.tripId}/${t.date.slice(0, 7)}/${accountIdOf(t)}` : t.id);

export const countRows = (info: TripInfo, list: Tx[]) => new Set(list.map((t) => keyOf(info, t))).size;

export function tripRows(info: TripInfo, list: Tx[]): Row[] {
  const groups = new Map<string, Tx[]>();
  for (const t of list) {
    const k = keyOf(info, t);
    const g = groups.get(k);
    if (g) g.push(t);
    else groups.set(k, [t]);
  }
  return [...groups.entries()]
    .map(([key, g]): Row => {
      const trip = g[0]!.tripId ? info.trips.get(g[0]!.tripId) : undefined;
      if (!trip) return g[0]!;
      const last = g.reduce((a, b) => (b.date > a.date || (b.date === a.date && b.updatedAt > a.updatedAt) ? b : a));
      const net = g.reduce((s, t) => s + (t.kind === "entrata" ? t.amountCents : -t.amountCents), 0);
      const where = info.accounts.get(accountIdOf(last)) ?? (accountIdOf(last) === "contanti" ? "contanti" : "conto");
      const month = last.date.slice(0, 7);
      let from = trip.start;
      let to = trip.end;
      if (trip.split) {
        const first = `${month}-01`;
        const end = dayInMonth(month, 31);
        if (from < first) from = first;
        if (to > end) to = end;
        if (from > to) {
          from = g.reduce((a, t) => (t.date < a ? t.date : a), last.date);
          to = last.date;
        }
      }
      return {
        ...last,
        id: key,
        kind: net > 0 ? "entrata" : "spesa",
        amountCents: Math.abs(net),
        category: trip.title,
        note: `Totale ${where}${trip.split ? ` di ${monthName(month).toLowerCase()}` : ""}`,
        opens: last.tripId,
        from,
        to,
        split: trip.split,
      };
    })
    .sort((a, b) => b.date.localeCompare(a.date) || b.updatedAt - a.updatedAt);
}

export function singleRow(info: TripInfo, t: Tx): Row {
  const trip = t.tripId ? info.trips.get(t.tripId) : undefined;
  return trip ? { ...t, category: t.tripNote || t.tripCategory || t.category, note: trip.title } : t;
}
