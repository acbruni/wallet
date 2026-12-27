import { DRAWINGS } from "./drawings";

export type DoodleKind = "wallet" | "cash" | "piggy" | "calendar" | "empty" | "cloud" | "book" | "shield" | "bin" | "key" | "suitcase" | "travel" | "lock";

const ROLE: Record<string, string> = {
  P: "var(--dw-paper)",
  F: "var(--dw-fill)",
  S: "var(--dw-shade)",
  I: "var(--dw-ink)", L: "var(--dw-line)",
  B: "#f2b2b2",
};

function Traced({ name, width, height, className, color }: { name: string; width: number; height: number; className: string; color?: boolean }) {
  const d = DRAWINGS[name];
  if (!d) return null;
  return (
    <svg viewBox={d.vb} width={width} height={height} aria-hidden className={className}>
      {d.p.map(([r, path], k) => (
        <path key={k} d={path} fillRule="evenodd" fill={color ? "currentColor" : ROLE[r]} />
      ))}
    </svg>
  );
}

export function Doodle({ kind, className = "", size = 120 }: { kind: DoodleKind; className?: string; size?: number }) {
  return <Traced name={kind} width={size} height={Math.round(size * 0.75)} className={`doodle dw ${className}`} />;
}

type NavKind = "conto" | "contanti" | "salvadanaio" | "viaggi" | "impostazioni";

export function NavIcon({ kind, size = 24 }: { kind: NavKind; size?: number }) {
  return <Traced name={`nav-${kind}`} width={Math.round(size * 1.15)} height={size} className="nav-icon-svg" color />;
}

export function Mascot({ size = 72, className = "", mood = "ciao" }: { size?: number; className?: string; mood?: "ciao" | "indica" | "festa" }) {
  return <Traced name="banco" width={size} height={size} className={`mascot mascot-${mood} dw ${className}`} />;
}

export function Coins({ spinning = false }: { spinning?: boolean }) {
  return <Traced name="coins" width={30} height={20} className={`coins dw ${spinning ? "coins-spin" : ""}`} />;
}
