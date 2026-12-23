// PROTOTYPE - what react-grid-layout 3.1 lacks for touch: long press and window edge scrolling.
import { useEffect, useRef, type RefObject } from "react";

const clone = (type: string, t: Touch, target: EventTarget) => {
  const touch = new Touch({ identifier: t.identifier, target, clientX: t.clientX, clientY: t.clientY, pageX: t.pageX, pageY: t.pageY });
  const ended = type === "touchend" || type === "touchcancel";
  return new TouchEvent(type, { bubbles: true, cancelable: true, touches: ended ? [] : [touch], targetTouches: ended ? [] : [touch], changedTouches: [touch] });
};

/**
 * Holds back touchstart. A swipe scrolls the page; a hold calls onHold, which may switch to edit mode,
 * and then the touch is replayed on the widget (even when it was remounted meanwhile).
 */
export function useHold(ref: RefObject<HTMLElement | null>, opts: { delay: number; mode: "drag" | "select" | "off"; onHold: (id: string) => void }) {
  const o = useRef(opts);
  o.current = opts;
  useEffect(() => {
    const root = ref.current!;
    const start = (e: TouchEvent) => {
      const { mode, delay } = o.current;
      const el = e.target as HTMLElement;
      if (!e.isTrusted || mode === "off" || e.touches.length > 1 || el.closest("[data-nodrag],.rz")) return;
      const id = el.closest<HTMLElement>("[data-id]")?.dataset.id;
      if (!id) return;
      e.stopPropagation();
      let last = e.changedTouches[0];
      const x0 = last.clientX, y0 = last.clientY;
      let live = false;
      const timer = setTimeout(() => {
        live = true;
        navigator.vibrate?.(12);
        o.current.onHold(id);
        if (mode === "drag") {
          const node = root.querySelector<HTMLElement>(`[data-id="${id}"]`);
          node?.dispatchEvent(clone("touchstart", last, node));
        }
      }, delay);
      const mine = (ev: TouchEvent) => [...ev.changedTouches].find((t) => t.identifier === last.identifier);
      const move = (ev: TouchEvent) => {
        const t = mine(ev);
        if (!t) return;
        last = t;
        if (!live) { if (Math.hypot(t.clientX - x0, t.clientY - y0) > 10) stop(); return; }
        ev.preventDefault();
        if (!el.isConnected) document.dispatchEvent(clone("touchmove", t, document));
      };
      const end = (ev: TouchEvent) => {
        const t = mine(ev);
        if (!t) return;
        if (live) { ev.preventDefault(); if (!el.isConnected) document.dispatchEvent(clone(ev.type, t, document)); }
        stop();
      };
      const stop = () => {
        clearTimeout(timer);
        el.removeEventListener("touchmove", move);
        el.removeEventListener("touchend", end);
        el.removeEventListener("touchcancel", end);
      };
      el.addEventListener("touchmove", move, { passive: false });
      el.addEventListener("touchend", end, { passive: false });
      el.addEventListener("touchcancel", end);
    };
    const menu = (e: Event) => { if (matchMedia("(pointer: coarse)").matches) e.preventDefault(); };
    root.addEventListener("touchstart", start, { capture: true, passive: true });
    root.addEventListener("contextmenu", menu);
    return () => { root.removeEventListener("touchstart", start, { capture: true }); root.removeEventListener("contextmenu", menu); };
  }, [ref]);
}

/** The library scrolls only inner scroll containers; Flaner scrolls the window. */
export function startEdgeScroll() {
  let p: { x: number; y: number; touch?: Touch } | null = null;
  // A handle grabbed close to the edge must not start scrolling until the finger goes further out.
  let topZone = 120, downZone = 80, first = true;
  const zones = () => { if (!p) return; const t = p.y - 12, d = innerHeight - p.y - 12; topZone = first ? Math.min(120, t) : Math.min(120, Math.max(topZone, t)); downZone = first ? Math.min(80, d) : Math.min(80, Math.max(downZone, d)); first = false; };
  const onMouse = (e: MouseEvent) => { p = { x: e.clientX, y: e.clientY }; zones(); };
  const onTouch = (e: TouchEvent) => { const t = e.changedTouches[0]; p = { x: t.clientX, y: t.clientY, touch: t }; zones(); };
  document.addEventListener("mousemove", onMouse, true);
  document.addEventListener("touchmove", onTouch, true);
  let raf = 0;
  const step = () => {
    raf = requestAnimationFrame(step);
    if (!p) return;
    const top = topZone - p.y, down = p.y - (innerHeight - downZone);
    const v = top > 0 ? -Math.min(14, 2 + top / 6) : down > 0 ? Math.min(14, 2 + down / 6) : 0;
    if (!v) return;
    const before = scrollY;
    scrollBy(0, v);
    if (scrollY === before) return;
    document.dispatchEvent(p.touch ? clone("touchmove", p.touch, document) : new MouseEvent("mousemove", { bubbles: true, clientX: p.x, clientY: p.y, buttons: 1 }));
  };
  raf = requestAnimationFrame(step);
  return () => { cancelAnimationFrame(raf); document.removeEventListener("mousemove", onMouse, true); document.removeEventListener("touchmove", onTouch, true); };
}
