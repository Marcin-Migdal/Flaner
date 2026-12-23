// PROTOTYPE - throwaway. Three ways to grab a widget in edit mode: #a hold, #b grip, #c select. See README.md.
import { createContext, useCallback, useContext, useEffect, useLayoutEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { createRoot } from "react-dom/client";
import { createPortal, flushSync } from "react-dom";
import { GridLayout, noCompactor, type Compactor } from "react-grid-layout";
import type { LayoutConstraint } from "react-grid-layout/core";
import { DndContext, KeyboardSensor, MouseSensor, TouchSensor, closestCenter, useSensor, useSensors } from "@dnd-kit/core";
import { SortableContext, arrayMove, rectSortingStrategy, sortableKeyboardCoordinates, useSortable } from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import { ACTIONS, COLS, EXTRA_ROWS, GAP, MAX_H, MIN_H, ROW, SCENARIOS, SIZE_NAME, WIDGETS, bottom, clamp, resolve, snapSize, variantOf, WIDTHS, type Dash, type Grid, type Item, type Size } from "./model";
import { startEdgeScroll, useHold } from "./gestures";

type Mode = "a" | "b" | "c";
const MODES: Record<Mode, string> = { a: "Przytrzymaj", b: "Uchwyt", c: "Zaznacz" };
const HINT: Record<Mode, string> = {
  a: "Przytrzymaj widget i przesuń. Róg rozciąga.",
  b: "Ciągnij za uchwyt ⠿. Róg rozciąga.",
  c: "Dotknij widgetu, żeby go zaznaczyć, potem przesuń.",
};
const readMode = (): Mode => (["a", "b", "c"].find((m) => location.hash === `#${m}`) as Mode) ?? "a";
const mounts: Record<string, number> = {};
const LiveSize = createContext<{ i: string; w: number; h: number } | null>(null);

function WidgetCard({ item, grid, children, onOpen }: { item: Item; grid: Grid; children?: ReactNode; onOpen?: (what: string) => void }) {
  const live = useContext(LiveSize);
  const { w, h } = live?.i === item.i ? live : item;
  const def = WIDGETS[item.i];
  const v = variantOf(grid, w);
  useEffect(() => { mounts[item.i] = (mounts[item.i] ?? 0) + 1; }, [item.i]);
  const room = Math.floor((h * ROW + (h - 1) * GAP[grid] - 66 - (v === "S" ? 34 : 0)) / 36);
  const lines = def.lines.slice(0, Math.max(0, room));
  return (
    <div className={`card v-${v}`}>
      <div className="card-head">
        {onOpen ? <button className="title" onClick={() => onOpen(def.name)} title={def.name}>{def.name}</button> : <span className="title" title={def.name}>{def.name}</span>}
        <span className="tag">{SIZE_NAME[v]} {w}×{h}</span>
      </div>
      {v === "S" && <div className="big">{def.big}</div>}
      <ul>{lines.map((l) => <li key={l} title={l} onClick={() => onOpen?.(l)}>{l}</li>)}</ul>
      {children}
    </div>
  );
}

function QuickActions({ ids, edit, onChange, onAdd, onRun }: { ids: string[]; edit: boolean; onChange: (ids: string[]) => void; onAdd: () => void; onRun: (id: string) => void }) {
  const box = useRef<HTMLDivElement>(null);
  const ruler = useRef<HTMLDivElement>(null);
  const [fit, setFit] = useState(99);
  const [more, setMore] = useState(false);
  useLayoutEffect(() => {
    if (edit || !box.current || !ruler.current) return;
    const measure = () => {
      const w = [...ruler.current!.children].map((c) => c.getBoundingClientRect().width + 8);
      const total = box.current!.clientWidth;
      if (w.reduce((a, b) => a + b, 0) - 8 <= total) return setFit(99);
      let used = 100, n = 0;
      while (n < w.length && used + w[n] <= total) used += w[n++];
      setFit(n);
    };
    const ro = new ResizeObserver(measure);
    ro.observe(box.current);
    measure();
    return () => ro.disconnect();
  }, [ids, edit]);
  const sensors = useSensors(
    useSensor(MouseSensor, { activationConstraint: { distance: 4 } }),
    useSensor(TouchSensor, { activationConstraint: { delay: 250, tolerance: 8 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates }),
  );
  if (edit)
    return (
      <div className="strip editing" aria-label="Szybkie akcje">
        <DndContext sensors={sensors} collisionDetection={closestCenter} onDragEnd={({ active, over }) => { if (over && active.id !== over.id) onChange(arrayMove(ids, ids.indexOf(String(active.id)), ids.indexOf(String(over.id)))); }}>
          <SortableContext items={ids} strategy={rectSortingStrategy}>
            {ids.map((id) => <Chip key={id} id={id} onRemove={() => onChange(ids.filter((x) => x !== id))} />)}
          </SortableContext>
        </DndContext>
        {ids.length === 0 && <span className="muted">Brak szybkich akcji. Poza edycją pasek zniknie.</span>}
        <button className="btn dashed" onClick={onAdd}>+ Akcja</button>
      </div>
    );
  if (!ids.length) return null;
  const btn = (id: string) => <button key={id} className={`btn ${ACTIONS[id].missing ? "off" : ""}`} aria-disabled={!!ACTIONS[id].missing} title={ACTIONS[id].missing} onClick={() => { setMore(false); onRun(id); }}>{ACTIONS[id].name}</button>;
  return (
    <div className="strip" ref={box}>
      <div className="ruler" ref={ruler} aria-hidden inert>{ids.map(btn)}</div>
      {ids.slice(0, fit).map(btn)}
      {fit < ids.length && <div className="more"><button className="btn" aria-expanded={more} onClick={() => setMore(!more)}>Więcej</button>{more && <div className="menu">{ids.slice(fit).map(btn)}</div>}</div>}
    </div>
  );
}

function Chip({ id, onRemove }: { id: string; onRemove: () => void }) {
  const s = useSortable({ id });
  return (
    <span ref={s.setNodeRef} className={`chip ${s.isDragging ? "lift" : ""}`} style={{ transform: CSS.Translate.toString(s.transform), transition: s.transition }}>
      <span className="chip-label" {...s.attributes} {...s.listeners}>{ACTIONS[id].name}</span>
      <button aria-label={`Usuń akcję ${ACTIONS[id].name}`} onClick={onRemove}>✕</button>
    </span>
  );
}

function Sheet({ title, onClose, children }: { title: string; onClose: () => void; children: ReactNode }) {
  useEffect(() => {
    const k = (e: KeyboardEvent) => { if (e.key === "Escape") { e.stopPropagation(); onClose(); } };
    addEventListener("keydown", k, true);
    return () => removeEventListener("keydown", k, true);
  }, [onClose]);
  return createPortal(<div className="backdrop" onClick={onClose}><div className="sheet" role="dialog" aria-label={title} onClick={(e) => e.stopPropagation()}><div className="sheet-head"><b>{title}</b><button className="icon" autoFocus aria-label="Zamknij" onClick={onClose}>✕</button></div>{children}</div></div>, document.body);
}

type Gesture = { id: string; base: Item[]; target: Item; edge: "se" | "sw" };

function App() {
  const [mode, setModeState] = useState<Mode>(readMode);
  const [dash, setDash] = useState<Dash>(SCENARIOS["Pełny (7)"]);
  const [edit, setEdit] = useState(false);
  const [past, setPast] = useState<Dash[]>([]);
  const saved = useRef(dash);
  const [selected, setSelected] = useState<string | null>(null);
  const [grab, setGrab] = useState<{ base: Item[]; target: Item } | null>(null);
  const [live, setLive] = useState<{ i: string; w: number; h: number } | null>(null);
  const [active, setActive] = useState<string | null>(null);
  const [gestureRows, setGestureRows] = useState(0);
  const [menu, setMenu] = useState<{ id: string; x: number; y: number } | null>(null);
  const [sheet, setSheet] = useState<"widget" | "action" | null>(null);
  const [toast, setToast] = useState<{ text: string; undo?: boolean; n: number } | null>(null);
  const [say, setSay] = useState("");
  const [log, setLog] = useState<string[]>([]);
  const [panel, setPanel] = useState(false);
  const [swap, setSwap] = useState(true);
  const [delay, setDelay] = useState(300);
  const [narrow, setNarrow] = useState(false);
  const [width, setWidth] = useState(0);
  const box = useRef<HTMLDivElement>(null);
  const gesture = useRef<Gesture | null>(null);
  const stopScroll = useRef<() => void>(undefined);

  useLayoutEffect(() => {
    const ro = new ResizeObserver(([e]) => setWidth(e.contentRect.width));
    ro.observe(box.current!);
    return () => ro.disconnect();
  }, []);
  useEffect(() => { const h = () => setModeState(readMode()); addEventListener("hashchange", h); return () => removeEventListener("hashchange", h); }, []);
  useEffect(() => { if (!toast) return; const t = setTimeout(() => setToast(null), 5000); return () => clearTimeout(t); }, [toast]);

  const grid: Grid = width < 700 ? "phone" : "desktop";
  const cols = COLS[grid], gap = GAP[grid];
  const items = dash[grid];
  const shown = grab ? resolve(grid, grab.base, grab.target, swap) : items;
  const note = (t: string) => setLog((l) => [t, ...l].slice(0, 12));
  const tell = (text: string, undo = false) => setToast({ text, undo, n: Date.now() });
  const name = (id: string) => WIDGETS[id].name;

  const commit = (next: Dash, what: string) => { setPast((p) => [...p, dash]); setDash(next); note(what); };
  const undo = () => { if (!past.length) return; setDash(past[past.length - 1]); setPast(past.slice(0, -1)); setToast(null); setSay("Cofnięto"); note("cofnij"); };
  // The edit bar and the strip change the page height; keep the widget under the finger where it was.
  const anchored = (fn: () => void, id?: string) => {
    const find = () => id ? box.current?.querySelector(`[data-id="${id}"]`) : undefined;
    const first = id ? find() : scrollY > 0 ? [...box.current!.querySelectorAll("[data-id]")].find((e) => e.getBoundingClientRect().bottom > 120) : undefined;
    const key = (first as HTMLElement | undefined)?.dataset.id;
    const before = first?.getBoundingClientRect().top ?? 0;
    flushSync(fn);
    const now = key && box.current?.querySelector(`[data-id="${key}"]`);
    if (now) scrollBy(0, now.getBoundingClientRect().top - before);
  };
  const enter = (how: string) => { saved.current = dash; setPast([]); setEdit(true); note(`edycja: ${how}`); };
  const leave = (keep: boolean) => {
    if (!keep) setDash(saved.current);
    setEdit(false); setSelected(null); setGrab(null); setPast([]); setToast(null);
    note(keep ? "gotowe" : "anuluj");
    tell(keep ? "Zapisano dashboard" : "Zmiany odrzucone");
  };
  const remove = (id: string) => {
    commit({ ...dash, phone: dash.phone.filter((i) => i.i !== id), desktop: dash.desktop.filter((i) => i.i !== id) }, `usunięto ${id}`);
    setSelected(null); setMenu(null); setGrab(null);
    tell(`Usunięto: ${name(id)}`, true);
  };
  const add = (id: string) => {
    const at = (g: Grid) => { const w = g === "phone" ? 2 : 3; return [...dash[g], { i: id, x: 0, y: bottom(dash[g]), w, h: 3 }]; };
    commit({ ...dash, phone: at("phone"), desktop: at("desktop") }, `dodano ${id}`);
    setSheet(null); setSelected(id);
    tell(`Dodano na końcu: ${name(id)}`, true);
    setTimeout(() => box.current?.querySelector(`[data-id="${id}"]`)?.scrollIntoView({ behavior: "smooth", block: "center" }), 60);
  };
  const resize = (id: string, w: number, h: number, what: string) => {
    const cur = items.find((i) => i.i === id)!;
    commit({ ...dash, [grid]: resolve(grid, items, { ...cur, w, h, x: Math.min(cur.x, cols - w) }, swap) }, `${id}: ${what} z menu`);
    setSay(`${name(id)}: ${w} na ${h}`);
  };

  // Moving without dragging: keyboard, or the arrow buttons from the menu.
  const startGrab = (id: string) => { setMenu(null); setGrab({ base: items, target: items.find((i) => i.i === id)! }); setSelected(id); setSay(`${name(id)}: przenoszenie. Strzałki przesuwają, Shift i strzałki zmieniają rozmiar, Enter kończy, Escape anuluje.`); };
  const nudge = (dx: number, dy: number, size = false) => setGrab((g) => {
    if (!g) return g;
    const t = g.target;
    const maxY = bottom(g.base.filter((b) => b.i !== t.i)) + EXTRA_ROWS;
    const s = snapSize(grid, t.w + dx, t.h + dy, cols);
    const next = size ? { ...t, ...s, x: Math.min(t.x, cols - s.w) } : { ...t, x: clamp(t.x + dx, 0, cols - t.w), y: clamp(t.y + dy, 0, maxY) };
    setSay(`${name(t.i)}: kolumna ${next.x + 1}, wiersz ${next.y + 1}, ${next.w} na ${next.h}`);
    return { ...g, target: next };
  });
  const drop = () => { if (!grab) return; commit({ ...dash, [grid]: shown }, `${grab.target.i}: przeniesiono strzałkami`); setGrab(null); setSay("Upuszczono"); };
  useEffect(() => { if (grab) box.current?.querySelector(`[data-id="${grab.target.i}"]`)?.scrollIntoView({ block: "nearest", behavior: "smooth" }); }, [grab]);

  const onKey = (e: React.KeyboardEvent, id: string) => {
    if (e.target !== e.currentTarget) return;
    const d = ({ ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] } as Record<string, [number, number]>)[e.key];
    if (d && grab?.target.i === id) { e.preventDefault(); nudge(d[0], d[1], e.shiftKey); }
    else if (e.key === "Enter" || e.key === " ") { e.preventDefault(); if (grab?.target.i === id) drop(); else startGrab(id); }
    else if (e.key === "Delete" && !grab) remove(id);
  };
  useEffect(() => {
    const k = (e: KeyboardEvent) => { if (e.key !== "Escape") return; if (menu) setMenu(null); else if (grab) { setGrab(null); setSay("Anulowano przenoszenie"); } else setSelected(null); };
    addEventListener("keydown", k);
    return () => removeEventListener("keydown", k);
  }, [menu, grab]);

  // Pushed widgets are recomputed from the layout at the start of the gesture; noCompactor alone never puts them back.
  const compactor = useMemo<Compactor>(() => ({
    ...noCompactor,
    compact: (l) => { const g = gesture.current; return g ? resolve(grid, g.base, g.target, swap).map((n) => ({ ...l.find((o) => o.i === n.i), ...n })) : l; },
  }), [grid, swap]);
  const constraints = useMemo<LayoutConstraint[]>(() => [{
    name: "flaner",
    constrainPosition: (item, x, y) => {
      const g = gesture.current;
      const cur = g?.target ?? item;
      const maxY = g ? bottom(g.base.filter((b) => b.i !== item.i)) + EXTRA_ROWS : Infinity;
      const p = { x: clamp(x, 0, cols - cur.w), y: clamp(y, 0, maxY) };
      if (g) g.target = { ...g.target, ...p };
      return p;
    },
    constrainSize: (item, w, h, handle) => {
      const g = gesture.current;
      const from = g?.base.find((b) => b.i === item.i) ?? item;
      const left = handle === "sw";
      const s = snapSize(grid, w, h, left ? from.x + from.w : cols - from.x);
      if (g) g.target = { ...g.target, ...s, x: left ? from.x + from.w - s.w : from.x };
      return s;
    },
  }], [grid, cols]);

  const begin = (id: string) => {
    const it = items.find((i) => i.i === id)!;
    gesture.current = { id, base: items, target: it, edge: "se" };
    setActive(id); setSelected(id); setMenu(null);
    stopScroll.current = startEdgeScroll();
  };
  const during = (resizing: boolean) => {
    const g = gesture.current;
    if (!g) return;
    setGestureRows(bottom(resolve(grid, g.base, g.target, swap)));
    if (resizing) setLive((l) => (l && l.w === g.target.w && l.h === g.target.h ? l : { i: g.id, w: g.target.w, h: g.target.h }));
  };
  const finish = (what: string) => {
    const g = gesture.current;
    stopScroll.current?.();
    if (g) {
      const next = resolve(grid, g.base, g.target, swap);
      if (JSON.stringify(next) !== JSON.stringify(g.base)) commit({ ...dash, [grid]: next }, `${g.id}: ${what} → x${g.target.x} y${g.target.y}, ${g.target.w}×${g.target.h}`);
    }
    gesture.current = null;
    setActive(null); setLive(null); setGestureRows(0);
  };

  useHold(box, {
    delay,
    mode: grab ? "off" : mode === "a" ? "drag" : mode === "c" && !edit ? "select" : "off",
    onHold: (id) => anchored(() => { if (!edit) enter("przytrzymanie"); setSelected(id); }, id),
  });

  const mouse = useMemo(() => matchMedia("(hover: hover) and (pointer: fine)").matches, []);
  const layout = shown.map((i) => ({
    ...i,
    resizeHandles: [i.x > 0 && i.x + i.w === cols ? ("sw" as const) : ("se" as const)],
    isDraggable: !grab && (mode !== "c" || mouse || selected === i.i),
    isResizable: !grab && (mode !== "c" || selected === i.i),
  }));
  const rows = Math.max(bottom(shown), gestureRows) + (edit ? EXTRA_ROWS : 0);
  const height = rows ? rows * ROW + (rows - 1) * gap : 0;
  const open = (what: string) => tell(`Otworzyłoby się: ${what}`);
  const openMenu = (id: string, el: HTMLElement) => { const r = el.getBoundingClientRect(); setMenu({ id, x: clamp(r.right - 210, 8, innerWidth - 218), y: Math.min(r.bottom + 4, innerHeight - 330) }); };
  const missing = Object.keys(WIDGETS).filter((id) => !items.some((i) => i.i === id));
  const missingActions = Object.keys(ACTIONS).filter((id) => !dash.actions.includes(id));
  const sel = edit && mode === "c" ? items.find((i) => i.i === selected) : undefined;
  const setMode = (m: Mode) => { location.hash = m; setModeState(m); setSelected(null); setGrab(null); };
  const cycle = (d: number) => { const k = Object.keys(MODES) as Mode[]; setMode(k[(k.indexOf(mode) + d + 3) % 3]); };
  const load = useCallback((d: Dash) => { setDash(d); setEdit(false); setPast([]); setSelected(null); setGrab(null); }, []);

  return (
    <div className={`shell ${active ? "gesturing" : ""}`}>
      <header className="top"><b>Flaner</b><span className="muted">prototyp</span></header>
      <aside><b>Flaner</b><span className="on">Start</span><span>Zakupy</span><span>Planowanie</span><span>Społeczność</span><span>Narzędzia</span><span>Ustawienia</span></aside>
      <main>
        <div className="dash" style={narrow ? { maxWidth: 343 } : undefined}>
          {edit ? (
            <div className="bar">
              {sel ? (
                <div className="bar-row">
                  <b className="clip" title={name(sel.i)}>{name(sel.i)}</b>
                  <span className="seg">{WIDTHS[grid].map(([s, w]) => <button key={s} aria-label={SIZE_NAME[s]} aria-pressed={variantOf(grid, sel.w) === s} onClick={() => resize(sel.i, w, sel.h, `rozmiar ${s}`)}>{s === "S" ? "M" : s === "M" ? "Ś" : "D"}</button>)}</span>
                  <button className="icon" aria-label="Przenieś strzałkami" onClick={() => startGrab(sel.i)}>✥</button>
                  <button className="icon danger" aria-label="Usuń" onClick={() => remove(sel.i)}>🗑</button>
                  <button className="icon" aria-label="Odznacz" onClick={() => { setSelected(null); setGrab(null); }}>✕</button>
                </div>
              ) : (
                <div className="bar-row">
                  <button className="btn" onClick={() => anchored(() => leave(false))}>Anuluj</button>
                  <button className="icon" aria-label="Cofnij" disabled={!past.length} onClick={undo}>↶</button>
                  <span className="grow" />
                  <button className="btn" onClick={() => setSheet("widget")}>+ Widget</button>
                  <button className="btn brand" onClick={() => { anchored(() => { if (grab) drop(); leave(true); }); }}>Gotowe</button>
                </div>
              )}
              <div className="hint">{HINT[mode]}</div>
            </div>
          ) : (
            <div className="page-head"><h1>Start</h1><button className="btn" onClick={() => anchored(() => enter("przycisk"))}>Edytuj</button></div>
          )}
          <QuickActions ids={dash.actions} edit={edit} onChange={(actions) => commit({ ...dash, actions }, `akcje: ${actions.join(", ") || "brak"}`)} onAdd={() => setSheet("action")} onRun={(id) => tell(ACTIONS[id].missing ?? `Formularz: ${ACTIONS[id].name}`)} />
          <div ref={box} className={`grid-box ${edit ? "is-edit" : ""} m-${mode}`} onClick={(e) => { if (edit && !(e.target as HTMLElement).closest("[data-id]")) setSelected(null); }}>
            {!items.length && <div className="empty"><b>Twój dashboard jest pusty</b><span className="muted">Dodaj widgety, które chcesz widzieć po wejściu.</span><button className="btn brand" onClick={() => { if (!edit) enter("pusty stan"); setSheet("widget"); }}>Dodaj widget</button></div>}
            {width > 0 && !edit && items.length > 0 && (
              <div className="view" style={{ gridTemplateColumns: `repeat(${cols}, minmax(0, 1fr))`, gridAutoRows: ROW, gap }}>
                {[...items].sort((a, b) => a.y - b.y || a.x - b.x).map((i) => <div key={i.i} data-id={i.i} style={{ gridColumn: `${i.x + 1} / span ${i.w}`, gridRow: `${i.y + 1} / span ${i.h}` }}><WidgetCard item={i} grid={grid} onOpen={open} /></div>)}
              </div>
            )}
            {width > 0 && edit && items.length > 0 && (
              <LiveSize.Provider value={live}>
                <div className="cells" style={{ gridTemplateColumns: `repeat(${cols}, minmax(0, 1fr))`, gridAutoRows: ROW, gap }}>{Array.from({ length: rows * cols }, (_, k) => <i key={k} />)}</div>
                <GridLayout
                  width={width} autoSize={false} style={{ height }} layout={layout} compactor={compactor} constraints={constraints}
                  gridConfig={{ cols, rowHeight: ROW, margin: [gap, gap], containerPadding: [0, 0] }}
                  dragConfig={{ handle: mode === "b" ? ".grip" : undefined, cancel: "[data-nodrag]", threshold: mouse ? 3 : 0 }}
                  resizeConfig={{ handleComponent: (axis, ref) => <span ref={ref as React.Ref<HTMLSpanElement>} data-nodrag className={`react-resizable-handle rz rz-${axis}`} aria-hidden /> }}
                  onDragStart={(_l, o) => o && begin(o.i)} onDrag={() => during(false)} onDragStop={() => finish("przeciągnięto")}
                  onResizeStart={(_l, o) => o && begin(o.i)} onResize={() => during(true)} onResizeStop={() => finish("rozciągnięto")}
                >
                  {shown.map((i) => (
                    <div key={i.i} data-id={i.i} tabIndex={0} role="group" aria-label={`${name(i.i)}, ${SIZE_NAME[variantOf(grid, i.w)]}. Enter: przenieś.`}
                      className={`w ${selected === i.i && mode === "c" ? "sel" : ""} ${active === i.i ? "act" : ""} ${grab?.target.i === i.i ? "grab" : ""}`}
                      onClick={() => setSelected(i.i)} onKeyDown={(e) => onKey(e, i.i)}>
                      <WidgetCard item={i} grid={grid}>
                        {mode === "b" && <span className="grip" aria-hidden>⠿</span>}
                        {mode !== "c" && <button className="dots" data-nodrag aria-label={`Menu: ${name(i.i)}`} aria-haspopup="menu" onClick={(e) => { e.stopPropagation(); openMenu(i.i, e.currentTarget); }}>⋮</button>}
                        {grab?.target.i === i.i && (
                          <div className="pad" data-nodrag onClick={(e) => e.stopPropagation()}>
                            <button aria-label="W górę" onClick={() => nudge(0, -1)}>↑</button><button aria-label="W lewo" onClick={() => nudge(-1, 0)}>←</button>
                            <button className="ok" aria-label="Zatwierdź" onClick={drop}>✓</button><button aria-label="W prawo" onClick={() => nudge(1, 0)}>→</button>
                            <button aria-label="W dół" onClick={() => nudge(0, 1)}>↓</button><button className="no" aria-label="Anuluj" onClick={() => setGrab(null)}>✕</button>
                          </div>
                        )}
                      </WidgetCard>
                    </div>
                  ))}
                </GridLayout>
              </LiveSize.Provider>
            )}
          </div>
        </div>
      </main>

      {menu && createPortal(<div className="catch" onClick={() => setMenu(null)}><div className="menu fixed" role="menu" style={{ left: menu.x, top: menu.y }} onClick={(e) => e.stopPropagation()}>
        {(() => {
          const c = items.find((i) => i.i === menu.id)!;
          return <>
            {WIDTHS[grid].map(([v, w]) => <button key={v} role="menuitemradio" aria-checked={c.w === w} autoFocus={c.w === w} onClick={() => { resize(menu.id, w, c.h, `rozmiar ${v}`); setMenu(null); }}>{c.w === w ? "✓ " : ""}{SIZE_NAME[v]}</button>)}
            <hr />
            <div className="step"><span>Wysokość: {c.h}</span><button role="menuitem" aria-label="Niższy" disabled={c.h <= MIN_H} onClick={() => resize(menu.id, c.w, c.h - 1, "niższy")}>−</button><button role="menuitem" aria-label="Wyższy" disabled={c.h >= MAX_H[grid]} onClick={() => resize(menu.id, c.w, c.h + 1, "wyższy")}>+</button></div>
          </>;
        })()}
        <hr /><button role="menuitem" onClick={() => startGrab(menu.id)}>Przenieś strzałkami</button>
        <button role="menuitem" className="danger" onClick={() => remove(menu.id)}>Usuń z dashboardu</button>
      </div></div>, document.body)}

      {sheet === "widget" && <Sheet title="Dodaj widget" onClose={() => setSheet(null)}>{missing.length ? missing.map((id) => <button key={id} className="pick" onClick={() => add(id)}><b>{name(id)}</b><span className="muted">{WIDGETS[id].big}</span></button>) : <p className="muted">Wszystkie widgety są już na dashboardzie.</p>}</Sheet>}
      {sheet === "action" && <Sheet title="Dodaj szybką akcję" onClose={() => setSheet(null)}>{missingActions.length ? missingActions.map((id) => <button key={id} className="pick" onClick={() => { commit({ ...dash, actions: [...dash.actions, id] }, `akcja + ${id}`); setSheet(null); }}><b>{ACTIONS[id].name}</b></button>) : <p className="muted">Wszystkie akcje są już na pasku.</p>}</Sheet>}

      {toast && <div className="toast" role="status">{toast.text}{toast.undo && <button onClick={undo}>Cofnij</button>}</div>}
      <div className="sr" aria-live="assertive">{say}</div>

      <div className="proto">
        {panel && (
          <div className="proto-panel">
            <div className="p-row">{Object.entries(SCENARIOS).map(([k, d]) => <button key={k} onClick={() => load(d)}>{k}</button>)}</div>
            <label><input type="checkbox" checked={swap} onChange={(e) => setSwap(e.target.checked)} /> Wypchnięty widget zajmuje zwolnione miejsce (zamiana)</label>
            <label><input type="checkbox" checked={narrow} onChange={(e) => setNarrow(e.target.checked)} /> Układ telefonu na komputerze</label>
            <label>Czas przytrzymania <select value={delay} onChange={(e) => setDelay(Number(e.target.value))}>{[200, 300, 400, 500].map((d) => <option key={d} value={d}>{d} ms</option>)}</select></label>
            <pre>{`siatka: ${grid} (${Math.round(width)} px) · edycja: ${edit} · cofnięć: ${past.length}\nzamontowania: ${JSON.stringify(mounts)}\n${shown.map((i) => `${i.i.padEnd(13)} x${i.x} y${i.y} ${i.w}×${i.h} ${variantOf(grid, i.w)}`).join("\n")}\n\n${log.join("\n")}`}</pre>
          </div>
        )}
        <div className="pill"><button aria-label="Poprzedni wariant" onClick={() => cycle(-1)}>←</button><span>{mode.toUpperCase()} · {MODES[mode]}</span><button aria-label="Następny wariant" onClick={() => cycle(1)}>→</button><button aria-label="Ustawienia prototypu" aria-expanded={panel} onClick={() => setPanel(!panel)}>⚙</button></div>
      </div>
    </div>
  );
}

createRoot(document.getElementById("root")!).render(<App />);
