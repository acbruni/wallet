import { PALETTES, THEMES, type PaletteId, type ThemeId } from "./palette";

export function ThemePicker({ current, onPick }: { current: ThemeId; onPick: (id: ThemeId) => void }) {
  return (
    <div className="aspect-ctl theme-seg flex shrink-0 items-center rounded-full p-0.5" role="radiogroup" aria-label="Tema">
      {THEMES.map((t) => (
        <button key={t.id} type="button" role="radio" aria-checked={current === t.id} onClick={() => onPick(t.id)} className="theme-opt flex-1 rounded-full px-1 py-1.5 text-center text-[13px] font-medium">
          {t.name}
        </button>
      ))}
    </div>
  );
}

export function ColorPicker({ current, onPick }: { current: PaletteId; onPick: (id: PaletteId) => void }) {
  return (
    <div className="aspect-ctl flex shrink-0 items-center justify-between" role="radiogroup" aria-label="Colore">
      {PALETTES.map((p) => (
        <button key={p.id} type="button" role="radio" aria-checked={current === p.id} aria-pressed={current === p.id} aria-label={p.name} title={p.name} onClick={() => onPick(p.id)} className="dot-wrap">
          <span className="dot block" style={{ background: `light-dark(${p.light}, ${p.dark})` }} />
        </button>
      ))}
    </div>
  );
}
