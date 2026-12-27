import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { isTouch } from "./ui";
import { Mascot } from "./Doodle";
import { currentPlatform, isMac, standalone } from "./platform";

type Step = {
  route?: string;
  target?: string;
  click?: string;
  title: string;
  text: string;
  hint?: string;
  optional?: boolean;
  mood?: "ciao" | "indica" | "festa";
  leave?: () => void;
};

function installText(): string {
  if (standalone) return "Wallet è già installata su questo dispositivo. Per sincronizzare e cercare aggiornamenti, trascina verso il basso dall'inizio di una pagina.";
  if (currentPlatform === "ios") return "Su iPhone e iPad apri Wallet in Safari, tocca Condividi (il quadrato con la freccia verso l'alto) e scegli Aggiungi alla schermata Home.";
  if (currentPlatform === "android") return "Su Android apri Wallet in Chrome, tocca i tre puntini in alto a destra e scegli Installa app.";
  if (isMac) return "Sul Mac, in Safari, apri il menu File e scegli Aggiungi al Dock. In Chrome o Edge usa invece l'icona di installazione a destra nella barra degli indirizzi.";
  return "Sul computer, in Chrome o Edge, clicca l'icona di installazione a destra nella barra degli indirizzi: Wallet si aprirà in una finestra sua, come un'app.";
}

const closeSheet = () => document.querySelector<HTMLButtonElement>('[role="dialog"][aria-modal="true"] .form-cancel')?.click();

const forMouse = (t: string) =>
  t.replace(/\bTocca\b/g, "Clicca").replace(/\btocca\b/g, "clicca").replace(/\bToccando/g, "Cliccando").replace(/\btoccando/g, "cliccando");

function steps(): Step[] {
  const list = touchSteps();
  return isTouch() ? list : list.map((s) => ({ ...s, text: forMouse(s.text), hint: s.hint && forMouse(s.hint) }));
}

function touchSteps(): Step[] {
  const add = currentPlatform === "android" ? "Nuovo movimento" : "Aggiungi movimento";
  return [
    { route: "conto", title: "Ciao, sono Banco!", text: "Ti mostro in pochi passi come funziona Wallet. Puoi uscire dal tour quando vuoi.", mood: "ciao" },
    { route: "conto", target: '[data-tour="saldo"]', title: "Il saldo del conto", text: "Qui vedi quanto hai sul conto, le entrate e le uscite di questo mese e il saldo previsto a fine mese. Con l'occhio nascondi o mostri le cifre.", mood: "indica" },
    { route: "conto", target: '[data-tour="aggiungi"]', click: '[data-tour="aggiungi"]', title: "Registrare un movimento", text: "Ogni spesa o entrata si aggiunge da qui.", hint: `Tocca ${add} per continuare.`, mood: "indica" },
    { target: '[role="dialog"][aria-modal="true"] .sheet-panel', title: "Il modulo del movimento", text: "Scegli se è un'uscita o un'entrata, scrivi l'importo e indica categoria e data. Per questa prova chiudo io il modulo, senza salvare nulla.", mood: "festa", leave: closeSheet },
    { route: "conto", target: '[data-tour="abbonamenti"]', title: "Gli abbonamenti", text: "Le spese che si ripetono, come affitto o streaming, si inseriscono una volta sola: Wallet le registra da solo a ogni scadenza. Con il + ne aggiungi uno.", mood: "indica" },
    { route: "conto", target: '[data-tour="mese"]', click: '[data-tour="mese"] button[aria-expanded]', title: "Il mese in corso", text: "Qui trovi il riepilogo del mese: dove sono andati i soldi e l'elenco dei movimenti.", hint: "Tocca il mese per aprirlo.", mood: "indica" },
    { route: "conto", target: '[data-tour="mese"] [data-tour="movimento"]', optional: true, title: "Modificare un movimento", text: `${isTouch() ? "Tocca un movimento per modificarlo. Per eliminarlo scorrilo verso destra e tocca Elimina: vale anche per abbonamenti, obiettivi e viaggi." : "Cliccando un movimento compaiono Modifica ed Elimina."} Se una spesa l'hai pagata in contanti, nel modulo scegli Contanti alla voce Pagato con.`, mood: "indica" },
    { route: "conto", target: '[data-tour="storico"]', click: '[data-tour="storico"]', title: "Lo Storico", text: "I mesi passati sono raccolti nello Storico.", hint: "Tocca Storico per aprirlo.", mood: "indica" },
    { target: '[data-tour="cerca"]', title: "Cercare un movimento", text: "Da qui cerchi qualsiasi movimento per categoria, nota o data, anche nel mese in corso. Sotto trovi gli anni: toccandone uno si aprono i suoi mesi.", mood: "indica" },
    { target: 'a.nav-tab[href="#/contanti"]', click: 'a.nav-tab[href="#/contanti"]', title: "I contanti", text: "Passiamo ai contanti.", hint: "Tocca Contanti nel menu.", mood: "indica" },
    { route: "contanti", target: '[data-tour="saldo"]', title: "Il saldo dei contanti", text: "Qui vedi quanti contanti hai e le entrate e le uscite del mese.", mood: "indica" },
    { target: 'a.nav-tab[href="#/salvadanaio"]', click: 'a.nav-tab[href="#/salvadanaio"]', title: "Il Salvadanaio", text: "Qui tieni traccia di ciò per cui stai risparmiando.", hint: "Tocca Salvadanaio nel menu.", mood: "indica" },
    { route: "salvadanaio", target: '[data-tour="nuovo-obiettivo"]', title: "Gli obiettivi", text: "Tocca Nuovo obiettivo per crearne uno: cosa vuoi comprare, quanto costa e quanto hai già messo da parte. Puoi aggiungere anche il link del prodotto. Poi tocca l'obiettivo per aggiornare quanto hai risparmiato e, una volta raggiunto, segnarlo come acquistato.", mood: "indica" },
    { target: 'a.nav-tab[href="#/viaggi"]', click: 'a.nav-tab[href="#/viaggi"]', title: "I viaggi", text: "Poi ci sono i viaggi.", hint: "Tocca Viaggi nel menu.", mood: "indica" },
    { route: "viaggi", target: '[data-tour="nuovo-viaggio"]', title: "Un nuovo viaggio", text: "Tocca Nuovo viaggio e indica luogo e date. Nella scheda del viaggio aggiungi le spese come al solito: si scalano dal conto o dai contanti con cui paghi e lì vedi per cosa hai speso. Finito il viaggio, lo ritrovi tra i Conclusi.", mood: "indica" },
    { target: 'a.nav-tab[href="#/impostazioni"]', click: 'a.nav-tab[href="#/impostazioni"]', title: "Le Impostazioni", text: "Manca l'ultima sezione.", hint: "Tocca Impostazioni nel menu.", mood: "indica" },
    { route: "impostazioni", target: '[data-tour="sync"]', title: "La sincronizzazione", text: "Se colleghi GitHub ritrovi i tuoi dati su telefono, tablet e computer. È gratuito e i dati restano in una tua repository privata.", mood: "indica" },
    { route: "impostazioni", target: '[data-tour="aspetto"]', title: "Colore e tema", text: "Scegli il colore dell'app e il tema chiaro, scuro o automatico, che segue il dispositivo.", mood: "festa" },
    { route: "impostazioni", target: '[data-tour="saldi"]', title: "I saldi iniziali", text: "Qui indichi quanto avevi sul conto e in contanti all'inizio: da lì partono i calcoli. Aprendo un conto puoi salvarne l'IBAN per condividerlo dalla pagina Conto e con Aggiungi conto ne gestisci più di uno.", mood: "indica" },
    { route: "impostazioni", target: '[data-tour="sicurezza"]', title: "Il blocco dell'app", text: "Se vuoi, proteggi Wallet con un codice di 6 cifre e con Face ID, Touch ID o l'impronta. È facoltativo e puoi disattivarlo quando vuoi.", mood: "indica" },
    { route: "impostazioni", target: '[data-tour="dati"]', title: "Le altre impostazioni", text: "Qui esporti i movimenti in CSV, fai un backup completo o importi i dati. Più in basso ci sono la guida Come si usa, la Privacy e Cancella tutto.", mood: "indica" },
    { title: "Installare Wallet", text: installText(), mood: "indica" },
    { title: "Il tour è finito", text: "Ora sai come usare Wallet. Puoi rivedere il tour quando vuoi da Impostazioni › Tour dell'app.", mood: "festa" },
  ];
}

const find = (sel?: string): HTMLElement | null => {
  if (!sel) return null;
  for (const el of document.querySelectorAll<HTMLElement>(sel)) {
    const r = el.getBoundingClientRect();
    if (r.width > 0 && r.height > 0 && getComputedStyle(el).visibility !== "hidden") return el;
  }
  return null;
};

type Box = { x: number; y: number; w: number; h: number; r: number };

export function Tour({ go, onClose }: { go: (route: string) => void; onClose: () => void }) {
  const list = useRef(steps()).current;
  const [i, setI] = useState(0);
  const [box, setBox] = useState<Box | null>(null);
  const bubble = useRef<HTMLDivElement>(null);
  const [bh, setBh] = useState(0);
  const [ready, setReady] = useState(false);
  const [moving, setMoving] = useState(false);
  const nextButton = useRef<HTMLButtonElement>(null);
  const [, redraw] = useState(0);
  const advancing = useRef(false);
  const step = list[i] ?? list[0]!;

  const next = () => {
    step.leave?.();
    if (i >= list.length - 1) return onClose();
    setI(i + 1);
  };
  const back = () => {
    step.leave?.();
    if (i > 0) setI(i - 1);
  };

  useEffect(() => {
    advancing.current = false;
    if (step.route && location.hash !== `#/${step.route}`) go(step.route);
    setReady(!step.target);
    if (!step.target) setBox(null);
    setMoving(true);
    const settle = window.setTimeout(() => setMoving(false), 420);
    let missing = 0;
    let el: HTMLElement | null = null;
    let tries = 0;
    let timer = 0;
    let frame = 0;
    let radius = 14;
    const measure = () => {
      frame = 0;
      if (advancing.current) return;
      if (step.route && location.hash !== `#/${step.route}`) go(step.route);
      if (!el || !el.isConnected || el.getBoundingClientRect().width === 0) {
        el = find(step.target);
        if (!el) {
          if (++missing > 5) setI((v) => (v === i ? Math.min(v + 1, list.length - 1) : v));
          return;
        }
        missing = 0;
        radius = parseFloat(getComputedStyle(el).borderTopLeftRadius) || 14;
      }
      const r = el.getBoundingClientRect();
      const pad = 6;
      const w = Math.round(r.width + pad * 2);
      const h = Math.round(r.height + pad * 2);
      const n = { x: Math.round(r.left - pad), y: Math.round(r.top - pad), w, h, r: Math.min(radius + pad, 40, w / 2, h / 2) };
      setBox((b) => (b && b.x === n.x && b.y === n.y && b.w === n.w && b.h === n.h ? b : n));
      setReady(true);
    };
    const onResize = () => { redraw((n) => n + 1); schedule(); };
    const schedule = () => { if (!frame) frame = requestAnimationFrame(measure); };
    const look = () => {
      if (!step.target) return;
      if (step.route && location.hash !== `#/${step.route}`) go(step.route);
      el = find(step.target);
      if (!el) {
        tries++;
        if (tries > (step.optional ? 6 : 30)) { setI((v) => (v === i ? Math.min(v + 1, list.length - 1) : v)); return; }
        timer = window.setTimeout(look, 60);
        return;
      }
      radius = parseFloat(getComputedStyle(el).borderTopLeftRadius) || 14;
      const r = el.getBoundingClientRect();
      const high = window.innerHeight;
      if (!el.closest('[role="dialog"]') && (r.top < 70 || r.bottom > high - 110)) window.scrollBy(0, r.height < high - 260 ? r.top + r.height / 2 - high / 2 : r.top - 90);
      window.setTimeout(schedule, 120);
      measure();
      timer = window.setInterval(schedule, 300);
    };
    look();
    window.addEventListener("scroll", schedule, { passive: true });
    window.addEventListener("resize", onResize);
    return () => {
      window.clearTimeout(settle);
      window.clearTimeout(timer);
      window.clearInterval(timer);
      cancelAnimationFrame(frame);
      window.removeEventListener("scroll", schedule);
      window.removeEventListener("resize", onResize);
    };
  }, [i]);

  useEffect(() => {
    if (!step.click) return;
    const onClick = (e: MouseEvent) => {
      const el = find(step.click);
      if (el && e.target instanceof Node && el.contains(e.target) && !advancing.current) {
        advancing.current = true;
        window.setTimeout(() => setI((v) => (v === i ? v + 1 : v)), 140);
      }
    };
    document.addEventListener("click", onClick, true);
    return () => document.removeEventListener("click", onClick, true);
  }, [i]);

  useEffect(() => {
    if (ready && !isTouch()) nextButton.current?.focus({ preventScroll: true });
  }, [i, ready]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") { e.stopPropagation(); closeSheet(); onClose(); }
    };
    window.addEventListener("keydown", onKey, true);
    return () => window.removeEventListener("keydown", onKey, true);
  }, [onClose]);

  useLayoutEffect(() => {
    if (bubble.current) setBh(bubble.current.offsetHeight);
  });

  const vw = document.documentElement.clientWidth;
  const vh = window.innerHeight;
  const root = getComputedStyle(document.documentElement);
  const minTop = 12 + (parseFloat(root.getPropertyValue("--safe-top")) || 0);
  const maxBottom = vh - 12 - (parseFloat(root.getPropertyValue("--safe-bottom")) || 0);
  const width = Math.min(360, vw - 24);
  let top = vh / 2 - bh / 2;
  let left = (vw - width) / 2;
  if (box) {
    const below = box.y + box.h + 12;
    const above = box.y - 12 - bh;
    top = below + bh < maxBottom ? below : above > minTop ? above : Math.max(minTop, maxBottom - bh);
    left = Math.min(Math.max(12, box.x + box.w / 2 - width / 2), vw - width - 12);
  }
  const blockers = box && step.click && ready
    ? [
        { left: 0, top: 0, width: vw, height: Math.max(0, box.y) },
        { left: 0, top: box.y + box.h, width: vw, height: Math.max(0, vh - box.y - box.h) },
        { left: 0, top: box.y, width: Math.max(0, box.x), height: box.h },
        { left: box.x + box.w, top: box.y, width: Math.max(0, vw - box.x - box.w), height: box.h },
      ]
    : [{ left: 0, top: 0, width: vw, height: vh }];

  return (
    <div className="tour pointer-events-none fixed inset-0 z-[90]" aria-live="polite" data-target={step.target ?? ""}>
      {blockers.map((b, k) => (
        <div key={k} className="pointer-events-auto fixed" style={b} onClick={(e) => e.stopPropagation()} />
      ))}
      <div
        className={`tour-hole pointer-events-none fixed ${box ? "" : "tour-hole-off"} ${moving ? "tour-moving" : ""}`}
        style={box ? { left: box.x, top: box.y, width: box.w, height: box.h, borderRadius: box.r } : { left: vw / 2, top: vh / 2, width: 0, height: 0, borderRadius: 0 }}
      />
      <div ref={bubble} role="dialog" aria-label={step.title} aria-hidden={!ready} className={`tour-bubble fixed ${ready ? "pointer-events-auto" : "tour-bubble-off"} ${moving ? "tour-moving" : ""}`} style={{ top, left, width }}>
        <div key={i} className="tour-text p-4">
          <div className="flex gap-3">
          <Mascot size={80} mood={step.mood} className="tour-mascot shrink-0" />
          <div className="min-w-0 flex-1">
            <p className="text-[16px] font-bold leading-tight">{step.title}</p>
            <p className="mt-1 text-[14px] leading-snug text-[var(--dim)]">{step.text}</p>
            {step.hint && <p className="mt-1.5 text-[13px] font-semibold text-[var(--accent)]">{step.hint}</p>}
          </div>
          </div>
          <div className="mt-3 flex items-center gap-1">
              <button type="button" onClick={() => { closeSheet(); onClose(); }} className="rounded-full px-2 py-1.5 text-[13px] font-medium text-[var(--dim)]">Esci</button>
              <span className="flex-1 whitespace-nowrap text-center text-[12px] tabular-nums text-[var(--dim)]">{i + 1} di {list.length}</span>
              {i > 0 && !step.click && <button type="button" onClick={back} className="rounded-full px-3 py-1.5 text-[13px] font-medium">Indietro</button>}
              {!step.click && (
                <button ref={nextButton} type="button" onClick={next} className="tour-next rounded-full px-4 py-1.5 text-[13px] font-semibold">
                  {i === 0 ? "Iniziamo" : i === list.length - 1 ? "Fine" : "Avanti"}
                </button>
              )}
          </div>
        </div>
      </div>
    </div>
  );
}
