import { useState, type ReactNode } from "react";
import { ClipboardPaste } from "lucide-react";
import { ACCESS_HASHES, checkCode, CODE_LENGTH } from "./accessCodes";
import { Mascot } from "./Doodle";
import { isTouch } from "./ui";

const ACCESS_KEY = "ees.accesso";
const CODE_KEY = "ees.codice";

const clean = (v: string) => {
  const found = v.toUpperCase().match(/(?:^|[^A-Z0-9])([A-Z0-9]{4})-([A-Z0-9]{4})(?![A-Z0-9])/);
  return (found ? found[1]! + found[2]! : v.toUpperCase()).replace(/[^A-Z0-9]/g, "").slice(0, CODE_LENGTH);
};

function allowed(): boolean {
  try {
    return ACCESS_HASHES.includes(localStorage.getItem(ACCESS_KEY) ?? "");
  } catch {
    return false;
  }
}

export function firstCode(): string | null {
  try {
    return localStorage.getItem(ACCESS_KEY) === ACCESS_HASHES[0] ? localStorage.getItem(CODE_KEY) : null;
  } catch {
    return null;
  }
}

export function IntroShell({ title, text, mood, compact = false, children }: { compact?: boolean; title: string; text: string; mood: "ciao" | "indica" | "festa"; children: ReactNode }) {
  return (
    <div className="intro min-h-[100dvh] text-[var(--text)]">
      <div className={`intro-top flex flex-col items-center justify-end px-6 text-center ${compact ? "intro-compact pb-6" : "pb-8"}`}>
        <Mascot size={compact ? 104 : 150} mood={mood} />
        <h1 className="font-display mt-2 text-[32px] font-bold leading-tight tracking-tight">{title}</h1>
        <p className="mt-1.5 max-w-xs text-[15px] leading-snug opacity-80">{text}</p>
      </div>
      <div className={`mx-auto w-full max-w-md px-5 pb-[calc(env(safe-area-inset-bottom)+2rem)] ${compact ? "pt-5" : "pt-8"}`}>{children}</div>
    </div>
  );
}

export function AccessGate({ children }: { children: ReactNode }) {
  const [open, setOpen] = useState(allowed);
  const [code, setCode] = useState("");
  const [state, setState] = useState<"idle" | "busy" | "wrong" | "expired">("idle");
  const [focused, setFocused] = useState(false);
  if (open) return children;
  const check = async (value: string) => {
    setState("busy");
    const { result, hash } = await checkCode(value).catch(() => ({ result: "wrong" as const, hash: "" }));
    if (result !== "ok") {
      setCode("");
      setState(result);
      return;
    }
    try {
      localStorage.setItem(ACCESS_KEY, hash);
      localStorage.setItem(CODE_KEY, value);
    } catch {}
    setOpen(true);
  };
  const change = (raw: string) => {
    if (state === "busy") return;
    const value = clean(raw);
    setCode(value);
    setState("idle");
    if (value.length === CODE_LENGTH) void check(value);
  };
  const paste = async () => {
    const text = await navigator.clipboard.readText().catch(() => "");
    if (text) change(text);
  };
  const failed = state === "wrong" || state === "expired";
  const cell = (i: number) => (
    <span key={i} className={`code-cell font-display ${focused && state !== "busy" && i === Math.min(code.length, CODE_LENGTH - 1) ? "code-cell-on" : ""}`}>{code[i] ?? ""}</span>
  );
  return (
    <IntroShell title="Wallet" text="Inserisci il codice di accesso" mood="ciao">
      <div className={`relative ${failed ? "code-wrong" : ""}`}>
        <div aria-hidden className="flex items-center justify-center gap-1.5">
          {[0, 1, 2, 3].map(cell)}
          <span className="mx-0.5 h-0.5 w-2 shrink-0 rounded-full bg-[var(--dim)] opacity-60" />
          {[4, 5, 6, 7].map(cell)}
        </div>
        <input
          className="code-input"
          aria-label="Codice di accesso"
          value={code}
          onChange={(e) => change(e.target.value)}
          onFocus={() => setFocused(true)}
          onBlur={() => setFocused(false)}
          onSelect={(e) => e.currentTarget.setSelectionRange(code.length, code.length)}
          autoFocus={!isTouch()}
          autoComplete="one-time-code"
          autoCapitalize="characters"
          autoCorrect="off"
          spellCheck={false}
          aria-invalid={failed}
        />
      </div>
      <p role="status" className={`mt-4 min-h-6 text-center text-[15px] ${failed ? "text-[var(--expense)]" : "text-[var(--dim)]"}`}>
        {state === "wrong" ? "Codice non corretto" : state === "expired" ? "Questo codice è scaduto, chiedi quello nuovo" : state === "busy" ? "Controllo…" : ""}
      </p>
      {typeof navigator.clipboard?.readText === "function" && (
        <button type="button" disabled={state === "busy"} onClick={() => void paste()} className="btn-primary mt-3 flex min-h-[52px] w-full items-center justify-center gap-2">
          <ClipboardPaste size={18} aria-hidden /> Incolla il codice
        </button>
      )}
    </IntroShell>
  );
}
