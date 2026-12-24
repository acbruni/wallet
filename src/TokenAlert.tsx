import { useEffect, useState } from "react";
import { KeyRound } from "lucide-react";
import { tokenExpiry } from "./github";
import { Sheet } from "./ui";
import type { SyncStatus } from "./useLedger";

const DISMISS_KEY = "ees.tokenAlert";
const DAY = 86_400_000;
const WARN_DAYS = 14;

const today = () => new Date().toISOString().slice(0, 10);

function dismissedToday(kind: string) {
  try {
    return localStorage.getItem(DISMISS_KEY) === `${kind}:${today()}`;
  } catch {
    return false;
  }
}

export function TokenAlert({ status, active, onRenew }: { status: SyncStatus; active: boolean; onRenew: () => void }) {
  const [closed, setClosed] = useState<string | null>(null);
  const [expiry, setExpiry] = useState(tokenExpiry);
  useEffect(() => {
    if (status.state === "synced") setExpiry(tokenExpiry());
  }, [status]);

  const expired = status.state === "error" && status.code === 401;
  const left = expiry ? expiry - Date.now() : null;
  const soon = !expired && left !== null && left > 0 && left < WARN_DAYS * DAY;
  const kind = expired ? "scaduto" : soon ? "in-scadenza" : null;
  if (!active || !kind || closed === kind || dismissedToday(kind)) return null;

  const close = () => {
    try { localStorage.setItem(DISMISS_KEY, `${kind}:${today()}`); } catch {}
    setClosed(kind);
  };
  const renew = () => {
    setClosed(kind);
    onRenew();
  };
  const days = left !== null ? Math.max(1, Math.ceil(left / DAY)) : 0;
  const date = expiry ? new Date(expiry).toLocaleDateString("it-IT", { day: "numeric", month: "long", year: "numeric" }) : "";

  return (
    <Sheet title={expired ? "Token scaduto" : "Token in scadenza"} onClose={close} center>
      <div className="pb-2 pt-1 text-center text-[15px]">
        <span className="mx-auto flex h-14 w-14 items-center justify-center rounded-full" style={{ background: expired ? "var(--expense-soft)" : "var(--accent-soft)", color: expired ? "var(--expense)" : "var(--accent)" }}>
          <KeyRound size={26} aria-hidden />
        </span>
        <p className="mt-4 text-[17px] font-semibold">{expired ? "Il token di GitHub è scaduto" : `Il token di GitHub scade tra ${days === 1 ? "1 giorno" : `${days} giorni`}`}</p>
        <p className="mt-2 text-[var(--dim)]">
          {expired
            ? "La sincronizzazione è in pausa. I dati restano su questo dispositivo: crea un nuovo token e incollalo per riprendere."
            : `Scade il ${date}. Rinnovalo prima per non interrompere la sincronizzazione.`}
        </p>
        <button type="button" onClick={renew} className="btn-primary mt-5 w-full">Rinnova il token</button>
        <button type="button" onClick={close} className="mt-2 w-full rounded-2xl py-3 font-semibold text-[var(--dim)]">Più tardi</button>
      </div>
    </Sheet>
  );
}
