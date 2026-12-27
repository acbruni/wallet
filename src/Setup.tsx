import { useState, type FormEvent } from "react";
import { Banknote, Palette, SunMoon, Wallet } from "lucide-react";
import { IntroShell } from "./Access";
import { loadPalette, loadTheme, savePalette, saveTheme } from "./palette";
import { applyIcons } from "./platform";
import { ColorPicker, ThemePicker } from "./LookPickers";
import type { BankAccount } from "./ledger";
import { centsToInput, parseAmountToCents } from "./ui";

function BalanceField({ id, label, icon, value, onChange }: { id: string; label: string; icon: "conto" | "contanti"; value: string; onChange: (v: string) => void }) {
  return (
    <label htmlFor={id} className="flex min-h-[64px] items-center gap-3 px-4">
      <span aria-hidden className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-[var(--tint)] text-[var(--tint-ink)]">
        {icon === "conto" ? <Wallet size={19} /> : <Banknote size={19} />}
      </span>
      <span className="max-w-[50%] shrink-0 truncate text-[16px] font-medium">{label}</span>
      <input
        id={id}
        inputMode="decimal"
        autoComplete="off"
        placeholder="0,00"
        value={value}
        onChange={(e) => onChange(e.target.value)}
        className="font-display min-w-0 flex-1 bg-transparent text-right text-[22px] font-semibold tabular-nums outline-none placeholder:opacity-35"
      />
      <span className="font-display text-[20px] font-semibold">€</span>
    </label>
  );
}

export type StartBalances = { accounts: Record<string, number>; cash: number; lookChanged: boolean };

export type SetupDraft = { banks: Record<string, string>; cash: string };

export function Setup({ draft, accounts, cash, started, onDone, onConnect }: { draft: SetupDraft | null; accounts: BankAccount[]; cash: number; started: boolean; onDone: (b: StartBalances) => void; onConnect: ((d: SetupDraft) => void) | null }) {
  const shown = (cents: number) => (cents ? centsToInput(cents) : "");
  const [banks, setBanks] = useState<Record<string, string>>(() => draft?.banks ?? Object.fromEntries(accounts.map((a) => [a.id, shown(a.initialBalanceCents)])));
  const [cashText, setCashText] = useState(draft?.cash ?? shown(cash));
  const [firstColor] = useState(loadPalette);
  const [color, setColor] = useState(firstColor);
  const [firstTheme] = useState(loadTheme);
  const [theme, setTheme] = useState(firstTheme);
  const [msg, setMsg] = useState("");
  const submit = (e: FormEvent) => {
    e.preventDefault();
    const read = (v: string) => (v.trim() ? parseAmountToCents(v, true) : 0);
    const values: Record<string, number> = {};
    for (const a of accounts) {
      const v = read(banks[a.id] ?? "");
      if (v === null) return setMsg("Importo non valido.");
      values[a.id] = v;
    }
    const c = read(cashText);
    if (c === null) return setMsg("Importo non valido.");
    onDone({ accounts: values, cash: c, lookChanged: theme !== firstTheme || color !== firstColor });
  };
  return (
    <IntroShell title={started ? "I saldi iniziali" : "I tuoi saldi"} text={started ? "Sono corretti? Se serve, cambiali qui." : "Quanto hai adesso? Puoi lasciare vuoto."} mood="indica" compact>
      <form onSubmit={submit}>
        <div className="card divide-y divide-[var(--border)] overflow-hidden">
          {accounts.map((a) => (
            <BalanceField key={a.id} id={`saldo-${a.id}`} label={a.name} icon="conto" value={banks[a.id] ?? ""} onChange={(v) => { setBanks((b) => ({ ...b, [a.id]: v })); setMsg(""); }} />
          ))}
          <BalanceField id="saldo-contanti" label="Contanti" icon="contanti" value={cashText} onChange={(v) => { setCashText(v); setMsg(""); }} />
        </div>
        <div className="card mt-3 divide-y divide-[var(--border)] overflow-hidden">
          <div className="flex min-h-[64px] items-center gap-3 px-4">
            <span aria-hidden className="look-icon flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-[var(--tint)] text-[var(--tint-ink)]"><Palette size={19} /></span>
            <span className="flex-1 text-[16px] font-medium">Colore</span>
            <ColorPicker current={color} onPick={(id) => { savePalette(id); setColor(id); }} />
          </div>
          <div className="flex min-h-[64px] items-center gap-3 px-4">
            <span aria-hidden className="look-icon flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-[var(--tint)] text-[var(--tint-ink)]"><SunMoon size={19} /></span>
            <span className="flex-1 text-[16px] font-medium">Tema</span>
            <ThemePicker current={theme} onPick={(id) => { saveTheme(id, applyIcons); setTheme(id); }} />
          </div>
        </div>
        <p role="alert" className="mt-2 min-h-5 text-center text-sm text-[var(--expense)]">{msg}</p>
        <button type="submit" className="btn-primary mt-2 min-h-[52px] w-full">{started ? "Sono corretti" : "Continua"}</button>
        {onConnect && <button type="button" onClick={() => onConnect({ banks, cash: cashText })} className="mt-3 min-h-[44px] w-full text-[15px] font-medium text-[var(--accent)]">Sincronizza con GitHub</button>}
      </form>
    </IntroShell>
  );
}
