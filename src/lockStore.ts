import type { SharedLock } from "./ledger";

const LOCK_KEY = "ees.blocco";
const SEEN_KEY = "ees.visto";
const RESET_KEY = "ees.sblocca";
export const PIN_LENGTH = 6;

export type LockDelay = 0 | 60 | 300;
export type Lock = { hash: string; salt: string; after: LockDelay; credential?: string; fails?: number; until?: number };

const toText = (b: ArrayBuffer | Uint8Array) => btoa(String.fromCharCode(...new Uint8Array(b)));
const toBytes = (s: string) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0));
const random = (n: number) => crypto.getRandomValues(new Uint8Array(n));

export function loadLock(): Lock | null {
  try {
    const v = JSON.parse(localStorage.getItem(LOCK_KEY) ?? "null") as Lock | null;
    return v?.hash && v.salt ? v : null;
  } catch {
    return null;
  }
}

export function saveLock(lock: Lock) {
  localStorage.setItem(LOCK_KEY, JSON.stringify(lock));
}

export function removeLock() {
  const id = loadLock()?.credential;
  if (id) forgetPasskey(id);
  localStorage.removeItem(LOCK_KEY);
  localStorage.removeItem(SEEN_KEY);
}

async function hashPin(pin: string, salt: string): Promise<string> {
  const key = await crypto.subtle.importKey("raw", new TextEncoder().encode(pin), "PBKDF2", false, ["deriveBits"]);
  return toText(await crypto.subtle.deriveBits({ name: "PBKDF2", hash: "SHA-256", salt: toBytes(salt), iterations: 300_000 }, key, 256));
}

export async function setPin(pin: string): Promise<Lock> {
  const old = loadLock();
  const salt = toText(random(16));
  const lock: Lock = { hash: await hashPin(pin, salt), salt, after: old?.after ?? 60, ...(old?.credential ? { credential: old.credential } : {}) };
  saveLock(lock);
  localStorage.removeItem(RESET_KEY);
  return lock;
}

export function sharedLock(before: SharedLock | undefined): SharedLock | undefined {
  const lock = loadLock();
  const updatedAt = Math.max(Date.now(), (before?.updatedAt ?? 0) + 1);
  if (lock) return { hash: lock.hash, salt: lock.salt, after: lock.after, updatedAt };
  return before ? { hash: "", salt: "", after: 60, updatedAt, off: true } : undefined;
}

export function adoptLock(shared: SharedLock): "ok" | "reset" {
  const lock = loadLock();
  if (shared.off) {
    if (lock) removeLock();
    return "ok";
  }
  if (localStorage.getItem(RESET_KEY)) {
    localStorage.removeItem(RESET_KEY);
    return "reset";
  }
  if (lock?.hash === shared.hash && lock.after === shared.after) return "ok";
  if (!lock) markSeen();
  saveLock({ hash: shared.hash, salt: shared.salt, after: shared.after, ...(lock?.credential ? { credential: lock.credential } : {}) });
  return "ok";
}

export const waitLeft = (): number => Math.max(0, Math.ceil(((loadLock()?.until ?? 0) - Date.now()) / 1000));

export async function checkPin(pin: string): Promise<boolean> {
  const lock = loadLock();
  if (!lock) return true;
  if (waitLeft() > 0) return false;
  if ((await hashPin(pin, lock.salt)) === lock.hash) {
    clearFails();
    return true;
  }
  const fails = (lock.fails ?? 0) + 1;
  const pause = fails < 5 ? 0 : Math.min(900, 30 * 2 ** (fails - 5));
  saveLock({ ...lock, fails, until: pause ? Date.now() + pause * 1000 : 0 });
  return false;
}

export function clearFails() {
  const lock = loadLock();
  if (!lock?.fails) return;
  const { fails: _fails, until: _until, ...rest } = lock;
  saveLock(rest);
}

export function markSeen() {
  try {
    localStorage.setItem(SEEN_KEY, String(Date.now()));
  } catch {}
}

export function mustLock(): boolean {
  const lock = loadLock();
  if (!lock) return false;
  const away = Date.now() - Number(localStorage.getItem(SEEN_KEY) ?? 0);
  return away < 0 || away >= lock.after * 1000;
}

export const bioName: string = (() => {
  const ua = navigator.userAgent;
  if (/iPhone/.test(ua)) return Math.max(screen.width, screen.height) / Math.min(screen.width, screen.height) > 2 ? "Face ID" : "Touch ID";
  if (/iPad/.test(ua) || (/Macintosh/.test(ua) && navigator.maxTouchPoints > 1)) return "Face ID o Touch ID";
  if (/Macintosh/.test(ua)) return "Touch ID";
  if (/Windows/.test(ua)) return "Windows Hello";
  return "Impronta o volto";
})();

export async function bioAvailable(): Promise<boolean> {
  try {
    return typeof PublicKeyCredential !== "undefined" && (await PublicKeyCredential.isUserVerifyingPlatformAuthenticatorAvailable());
  } catch {
    return false;
  }
}

export async function enableBio(): Promise<boolean> {
  const lock = loadLock();
  if (!lock) return false;
  try {
    const made = (await navigator.credentials.create({
      publicKey: {
        challenge: random(32),
        rp: { name: "Wallet" },
        user: { id: random(16), name: "Wallet", displayName: "Wallet" },
        pubKeyCredParams: [{ type: "public-key", alg: -7 }, { type: "public-key", alg: -257 }],
        authenticatorSelection: { authenticatorAttachment: "platform", userVerification: "required", residentKey: "discouraged" },
        timeout: 60_000,
      },
    })) as PublicKeyCredential | null;
    if (!made) return false;
    saveLock({ ...lock, credential: toText(made.rawId) });
    return true;
  } catch {
    return false;
  }
}

export function disableBio() {
  const lock = loadLock();
  if (!lock?.credential) return;
  const { credential, ...rest } = lock;
  forgetPasskey(credential);
  saveLock(rest);
}

function forgetPasskey(id: string) {
  const api = (globalThis as { PublicKeyCredential?: { signalUnknownCredential?: (o: { rpId: string; credentialId: string }) => Promise<void> } }).PublicKeyCredential;
  const credentialId = id.replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
  try {
    void api?.signalUnknownCredential?.({ rpId: location.hostname, credentialId }).catch(() => {});
  } catch {}
}

let pending: AbortController | null = null;

export function cancelBio() {
  pending?.abort();
  pending = null;
}

export async function askBio(): Promise<boolean> {
  const id = loadLock()?.credential;
  if (!id) return false;
  cancelBio();
  const mine = new AbortController();
  pending = mine;
  try {
    const got = (await navigator.credentials.get({
      signal: mine.signal,
      publicKey: { challenge: random(32), allowCredentials: [{ type: "public-key", id: toBytes(id), transports: ["internal"] }], userVerification: "required", timeout: 60_000 },
    })) as PublicKeyCredential | null;
    if (!got || toText(got.rawId) !== id) return false;
    const flags = new Uint8Array((got.response as AuthenticatorAssertionResponse).authenticatorData)[32] ?? 0;
    return (flags & 0x04) !== 0;
  } catch {
    return false;
  } finally {
    if (pending === mine) pending = null;
  }
}

export function wipeDevice() {
  removeLock();
  const keep = new Set(["ees.accesso", "ees.codice", "ees.colore", "ees.tema", "ees.icona"]);
  for (const k of Object.keys(localStorage)) if (k.startsWith("ees.") && !keep.has(k)) localStorage.removeItem(k);
  localStorage.setItem(RESET_KEY, "1");
}
