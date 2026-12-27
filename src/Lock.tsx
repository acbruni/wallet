import { useCallback, useEffect, useRef, useState, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { Delete, Fingerprint, ScanFace } from "lucide-react";
import { Mascot } from "./Doodle";
import { loadConfig } from "./github";
import { askBio, bioAvailable, bioName, cancelBio, checkPin, clearFails, disableBio, enableBio, loadLock, markSeen, mustLock, PIN_LENGTH, removeLock, saveLock, setPin, waitLeft, wipeDevice, type LockDelay } from "./lockStore";
import { haptic } from "./platform";

function PinPad({ onPin, error, busy = false, onBio }: { onPin: (pin: string) => void; error: string; busy?: boolean; onBio?: () => void }) {
  const [pin, setPinText] = useState("");
  const send = useRef(onPin);
  send.current = onPin;
  const press = useCallback(
    (d: string) => {
      if (busy) return;
      haptic();
      const next = d === "del" ? pin.slice(0, -1) : (pin + d).slice(0, PIN_LENGTH);
      setPinText(next);
      if (d !== "del" && next.length === PIN_LENGTH) {
        send.current(next);
        window.setTimeout(() => setPinText(""), 160);
      }
    },
    [busy, pin],
  );
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.metaKey || e.ctrlKey || e.altKey || (e.target instanceof Element && e.target.closest("input"))) return;
      if (/^\d$/.test(e.key)) press(e.key);
      else if (e.key === "Backspace") press("del");
      else return;
      e.preventDefault();
      e.stopImmediatePropagation();
    };
    window.addEventListener("keydown", onKey, true);
    return () => window.removeEventListener("keydown", onKey, true);
  }, [press]);
  const key = (d: string) => (
    <button key={d} type="button" disabled={busy} onClick={() => press(d)} className="pin-key font-display">{d}</button>
  );
  return (
    <div className="mx-auto w-full max-w-[17.5rem]">
      <div key={error} className={`flex justify-center gap-4 ${error ? "code-wrong" : ""}`} role="img" aria-label={`${pin.length} cifre inserite su ${PIN_LENGTH}`}>
        {Array.from({ length: PIN_LENGTH }, (_, i) => <span key={i} className={`pin-dot ${i < pin.length ? "pin-dot-on" : ""}`} />)}
      </div>
      <p role="status" className="mt-3 min-h-6 text-center text-[15px] text-[var(--expense)]">{error}</p>
      <div className="mt-2 grid grid-cols-3 justify-items-center gap-x-5 gap-y-3">
        {["1", "2", "3", "4", "5", "6", "7", "8", "9"].map(key)}
        {onBio ? <button type="button" aria-label={`Usa ${bioName}`} onClick={onBio} className="pin-key pin-key-plain">{/^(Face ID|Windows)/.test(bioName) ? <ScanFace size={28} aria-hidden /> : <Fingerprint size={28} aria-hidden />}</button> : <span />}
        {key("0")}
        <button type="button" aria-label="Cancella l'ultima cifra" disabled={busy || !pin} onClick={() => press("del")} className="pin-key pin-key-plain disabled:opacity-30"><Delete size={26} aria-hidden /></button>
      </div>
    </div>
  );
}

function usePinCheck(onOk: () => void) {
  const [state, setState] = useState<{ busy: boolean; error: string; tries: number }>({ busy: false, error: "", tries: 0 });
  const [left, setLeft] = useState(waitLeft);
  useEffect(() => {
    if (left <= 0) return;
    const t = window.setInterval(() => setLeft(waitLeft()), 500);
    return () => window.clearInterval(t);
  }, [left]);
  const check = async (pin: string) => {
    setState((s) => ({ ...s, busy: true, error: "" }));
    const ok = await checkPin(pin).catch(() => false);
    setState((s) => ({ busy: false, error: ok ? "" : "Codice non corretto", tries: s.tries + 1 }));
    setLeft(waitLeft());
    if (ok) onOk();
  };
  const time = left >= 60 ? `${Math.ceil(left / 60)} min` : `${left} s`;
  return { check, busy: state.busy || left > 0, error: left > 0 ? `Riprova tra ${time}` : state.error };
}

function LockScreen({ onOpen }: { onOpen: () => void }) {
  const [forgot, setForgot] = useState(false);
  const [word, setWord] = useState("");
  const box = useRef<HTMLDivElement>(null);
  const bio = !!loadLock()?.credential;
  const open = useRef(onOpen);
  open.current = onOpen;
  const { check, busy, error } = usePinCheck(onOpen);
  const useBio = useCallback(async () => {
    if (!(await askBio())) return;
    clearFails();
    open.current();
  }, []);
  useEffect(() => {
    if (bio && document.visibilityState === "visible") void useBio();
    return cancelBio;
  }, [bio, useBio]);
  useEffect(() => {
    box.current?.focus();
    const stop = (e: KeyboardEvent) => {
      if (box.current?.contains(e.target as Node)) return;
      e.preventDefault();
      e.stopImmediatePropagation();
    };
    window.addEventListener("keydown", stop, true);
    return () => window.removeEventListener("keydown", stop, true);
  }, []);
  const synced = !!loadConfig();
  const dirty = localStorage.getItem("ees.dirty") === "1";
  return (
    <div ref={box} tabIndex={-1} role="dialog" aria-modal="true" aria-label="Wallet è bloccata" className="lock-screen" onKeyDown={(e) => e.nativeEvent.stopPropagation()}>
      <div className="m-auto w-full max-w-sm px-5 py-6 text-center">
        <Mascot size={92} mood="ciao" className="mx-auto block" />
        {forgot ? (
          <>
            <h1 className="font-display mt-2 text-[26px] font-bold">Codice dimenticato</h1>
            <p className="mt-2 text-[15px] leading-relaxed text-[var(--dim)]">
              Per rientrare devi cancellare i dati da questo dispositivo.{" "}
              {synced
                ? `Quelli già sincronizzati restano su GitHub e li ritrovi ricollegandoti: il vecchio codice verrà tolto.${dirty ? " Le ultime modifiche non ancora sincronizzate andranno perse." : ""}`
                : "Non sei collegato a GitHub: senza un backup andranno persi."}
            </p>
            <label htmlFor="conferma-blocco" className="mt-5 block text-sm text-[var(--dim)]">Scrivi CANCELLA per confermare</label>
            <input id="conferma-blocco" value={word} onChange={(e) => setWord(e.target.value)} autoComplete="off" autoCapitalize="characters" autoCorrect="off" className="field mt-2 w-full text-center" />
            <button type="button" disabled={word.trim().toUpperCase() !== "CANCELLA"} onClick={() => { wipeDevice(); location.replace(location.pathname + location.search); }} className="mt-3 min-h-[50px] w-full rounded-2xl bg-[var(--expense)] text-[16px] font-semibold text-[var(--on-expense)] disabled:opacity-40">
              Cancella da questo dispositivo
            </button>
            <button type="button" onClick={() => { setForgot(false); setWord(""); }} className="mt-2 min-h-[48px] w-full text-[16px] font-medium text-[var(--accent)]">Annulla</button>
          </>
        ) : (
          <>
            <h1 className="font-display mb-5 mt-2 text-[26px] font-bold">Inserisci il codice</h1>
            <PinPad onPin={(v) => void check(v)} busy={busy} error={error} onBio={bio ? () => void useBio() : undefined} />
            <button type="button" onClick={() => setForgot(true)} className="mt-4 min-h-[44px] px-4 text-[15px] font-medium text-[var(--accent)]">Codice dimenticato?</button>
          </>
        )}
      </div>
    </div>
  );
}

export function LockGate({ children }: { children: ReactNode }) {
  const [locked, setLocked] = useState(mustLock);
  const [started, setStarted] = useState(!locked);
  useEffect(() => {
    const root = document.documentElement;
    const leave = () => {
      if (!loadLock()) return;
      if (!root.classList.contains("locked")) markSeen();
      root.classList.add("covered");
    };
    const onChange = () => {
      if (document.visibilityState === "hidden") return leave();
      if (mustLock()) setLocked(true);
      root.classList.remove("covered");
    };
    document.addEventListener("visibilitychange", onChange);
    window.addEventListener("pagehide", leave);
    window.addEventListener("pageshow", onChange);
    return () => {
      document.removeEventListener("visibilitychange", onChange);
      window.removeEventListener("pagehide", leave);
      window.removeEventListener("pageshow", onChange);
    };
  }, []);
  useEffect(() => {
    document.documentElement.classList.toggle("locked", locked);
  }, [locked]);
  const open = () => {
    markSeen();
    document.documentElement.classList.remove("locked");
    setLocked(false);
    setStarted(true);
  };
  return (
    <>
      {started && children}
      {locked && createPortal(<LockScreen onOpen={open} />, document.body)}
    </>
  );
}

function Switch({ label, hint, on, disabled = false, onChange }: { label: string; hint?: string; on: boolean; disabled?: boolean; onChange: () => void }) {
  return (
    <button type="button" role="switch" aria-checked={on} disabled={disabled} onClick={onChange} className="row-btn flex min-h-[60px] w-full items-center gap-3 px-4 py-2.5 text-left disabled:opacity-45">
      <span className="min-w-0 flex-1">
        <span className="block text-[16px]">{label}</span>
        {hint && <span className="mt-0.5 block text-[13px] leading-snug text-[var(--dim)]">{hint}</span>}
      </span>
      <span aria-hidden className={`switch ${on ? "switch-on" : ""}`}><span /></span>
    </button>
  );
}

const DELAYS: { id: LockDelay; name: string }[] = [
  { id: 0, name: "Subito" },
  { id: 60, name: "1 minuto" },
  { id: 300, name: "5 minuti" },
];

function PinStep({ title, text, children, onCancel }: { title: string; text: string; children: ReactNode; onCancel: () => void }) {
  return (
    <div className="card px-5 pb-4 pt-6">
      <h2 className="text-center text-[20px] font-semibold">{title}</h2>
      <p className="mx-auto mb-5 mt-1.5 max-w-xs text-center text-[14px] leading-snug text-[var(--dim)]">{text}</p>
      {children}
      <button type="button" onClick={onCancel} className="mt-3 min-h-[46px] w-full text-center text-[16px] font-medium text-[var(--accent)]">Annulla</button>
    </div>
  );
}

function CurrentPin({ text, onOk, onCancel }: { text: string; onOk: () => void; onCancel: () => void }) {
  const { check, busy, error } = usePinCheck(onOk);
  return (
    <PinStep title="Codice attuale" text={text} onCancel={onCancel}>
      <PinPad onPin={(v) => void check(v)} busy={busy} error={error} />
    </PinStep>
  );
}

function NewPin({ synced, onDone, onCancel }: { synced: boolean; onDone: () => void; onCancel: () => void }) {
  const [first, setFirst] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const take = async (pin: string) => {
    setError("");
    if (!first) return setFirst(pin);
    if (pin !== first) {
      setFirst("");
      return setError("I codici non coincidono, ricomincia");
    }
    setBusy(true);
    await setPin(pin);
    markSeen();
    onDone();
  };
  return (
    <PinStep
      title={first ? "Ripeti il codice" : "Scegli un codice"}
      text={first ? "Inserisci di nuovo le stesse 6 cifre." : `Se lo dimentichi, per rientrare dovrai cancellare i dati da questo dispositivo. ${synced ? "Su GitHub ritroverai solo quelli già sincronizzati." : "Non sei collegato a GitHub: salva prima un backup."}`}
      onCancel={onCancel}
    >
      <PinPad key={first ? "b" : "a"} onPin={(v) => void take(v)} busy={busy} error={error} />
    </PinStep>
  );
}

export function LockPage({ header, synced, onShare }: { header: ReactNode; synced: boolean; onShare: () => void }) {
  const [lock, setLock] = useState(loadLock);
  const [step, setStep] = useState<"off" | "change" | "new" | null>(null);
  const [bio, setBio] = useState(false);
  const [msg, setMsg] = useState("");
  useEffect(() => void bioAvailable().then(setBio), []);
  const back = () => {
    setLock(loadLock());
    setStep(null);
  };
  if (step === "new") return <NewPin synced={synced} onDone={() => { onShare(); back(); }} onCancel={back} />;
  if (step === "off") return <CurrentPin text={synced ? "Il blocco si disattiverà su tutti i dispositivi collegati." : "Serve per disattivare il blocco."} onOk={() => { removeLock(); onShare(); back(); }} onCancel={back} />;
  if (step === "change") return <CurrentPin text="Poi potrai sceglierne uno nuovo." onOk={() => setStep("new")} onCancel={back} />;
  const toggleBio = async () => {
    setMsg("");
    if (lock?.credential) disableBio();
    else if (!(await enableBio())) setMsg(`${bioName} non è stato attivato.`);
    setLock(loadLock());
  };
  return (
    <div>
      {header}
      <div className="card mt-4 divide-y divide-[var(--border)] overflow-hidden !rounded-[20px]">
        <Switch label="Codice numerico" hint="6 cifre, chieste quando apri l'app" on={!!lock} onChange={() => { setMsg(""); setStep(lock ? "off" : "new"); }} />
        <Switch label={bioName} hint={!bio ? "Non disponibile su questo dispositivo" : lock ? "Per entrare senza scrivere il codice" : "Prima attiva il codice numerico"} on={!!lock?.credential} disabled={!lock || (!bio && !lock.credential)} onChange={() => void toggleBio()} />
      </div>
      {msg && <p role="status" className="mt-2 px-4 text-sm text-[var(--expense)]">{msg}</p>}
      {lock && (
        <div className="card mt-4 divide-y divide-[var(--border)] overflow-hidden !rounded-[20px]">
          <div className="px-4 py-3">
            <p className="text-[16px]">Blocca quando esci dall'app</p>
            <div className="theme-seg mt-2.5 flex items-center rounded-full p-0.5" role="radiogroup" aria-label="Blocca quando esci dall'app">
              {DELAYS.map((d) => (
                <button key={d.id} type="button" role="radio" aria-checked={lock.after === d.id} onClick={() => { const next = { ...lock, after: d.id }; saveLock(next); setLock(next); onShare(); }} className="theme-opt flex-1 rounded-full px-1 py-2 text-center text-[14px] font-medium">{d.name}</button>
              ))}
            </div>
          </div>
          <button type="button" onClick={() => setStep("change")} className="row-btn min-h-[54px] w-full px-4 text-left text-[16px] text-[var(--accent)]">Cambia codice</button>
        </div>
      )}
      <p className="mt-3 px-4 text-[13px] leading-relaxed text-[var(--dim)]">{synced ? `Il codice vale su tutti i dispositivi collegati. ${bioName} si attiva su ognuno. Se dimentichi il codice dovrai cancellare i dati da questo dispositivo: ricollegando GitHub ritroverai solo quelli già sincronizzati.` : "Il blocco vale solo per questo dispositivo. Se colleghi GitHub varrà su tutti. Se dimentichi il codice perderai i dati salvati qui, a meno che tu non abbia un backup."}</p>
    </div>
  );
}
