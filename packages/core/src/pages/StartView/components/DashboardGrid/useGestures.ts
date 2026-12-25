import { useCallback, useEffect, useLayoutEffect, useRef, type RefObject } from "react";
import { flushSync } from "react-dom";
import { startEdgeScroll } from "./startEdgeScroll";

/** In the window, in px */
export type Point = { x: number; y: number };

export type GestureKind = "move" | "stretch";

/** What carries a gesture out once it has been recognised: the drag layer */
export type DragEngine = {
  start: (id: string, kind: GestureKind, at: Point) => void;
  moveTo: (at: Point) => void;
  drop: (at: Point) => void;
  /** Ends the gesture as if it had never started */
  cancel: () => void;
};

/** A widget under a finger or the mouse button */
type Grab = {
  id: string;
  kind: GestureKind;
  start: Point;
  last: Point;
  /** Where the widget stood when it was picked up: edit mode may move the page under the finger */
  top: number;
  /** Held long enough, or moved far enough by the mouse; before that it is still a tap, a click or a swipe */
  isPickedUp: boolean;
  /** Set once the engine has it */
  engine?: DragEngine;
  release: () => void;
};

const HOLD_TIME = 300;
/** In px: a finger that goes further before the time is up scrolls the page */
const HOLD_TOLERANCE = 8;
const MOUSE_THRESHOLD = 3;

const pointOf = ({ clientX, clientY }: { clientX: number; clientY: number }): Point => ({ x: clientX, y: clientY });
const distance = (a: Point, b: Point) => Math.hypot(a.x - b.x, a.y - b.y);
const findFrame = (root: HTMLElement | null, id: string) => root?.querySelector(`[data-widget="${id}"]`);

/** Which widget an event is about. The ⋮ menu keeps its own presses. */
const findGrabbed = (target: EventTarget | null): { id: string; kind: GestureKind } | null => {
  if (!(target instanceof Element) || target.closest("[aria-haspopup]")) return null;
  const id = target.closest<HTMLElement>("[data-widget]")?.dataset.widget;
  return id ? { id, kind: target.closest("[data-stretch]") ? "stretch" : "move" } : null;
};

type GesturesOptions = {
  rootRef: RefObject<HTMLElement | null>;
  isEditing: boolean;
  /** Null until the drag layer is ready; a widget picked up earlier waits for it */
  engine: DragEngine | null;
  /** Holding a widget outside edit mode opens it; missing where nothing can be edited */
  onHold?: () => void;
};

/**
 * Recognises what the user does with a widget: holding it, dragging it with the mouse, pulling its corner. Listens on
 * the widgets themselves, which stay in place when edit mode opens, so one touch can open it and go on dragging.
 */
export const useGestures = ({ rootRef, isEditing, engine, onHold }: GesturesOptions) => {
  const grabRef = useRef<Grab | null>(null);
  const optionsRef = useRef({ isEditing, engine, onHold });
  useLayoutEffect(() => {
    optionsRef.current = { isEditing, engine, onHold };
  });

  /** Hands a picked up widget over to the engine, as soon as there are both */
  const handOver = useCallback(() => {
    const grab = grabRef.current;
    const { engine: ready } = optionsRef.current;
    const frame = grab && findFrame(rootRef.current, grab.id);
    if (!grab?.isPickedUp || grab.engine || !ready || !frame) return;
    const shift = frame.getBoundingClientRect().top - grab.top;
    // The library takes in moves only after it has rendered the start
    flushSync(() => ready.start(grab.id, grab.kind, { x: grab.start.x, y: grab.start.y + shift }));
    grab.engine = ready;
    ready.moveTo(grab.last);
    const stopScroll = startEdgeScroll(
      () => grab.last,
      () => ready.moveTo(grab.last),
    );
    const { release } = grab;
    grab.release = () => {
      stopScroll();
      release();
    };
  }, [rootRef]);

  useEffect(() => {
    // Not within the effect: `flushSync` cannot run there
    if (engine) queueMicrotask(handOver);
  }, [engine, handOver]);

  // Edit mode changes what stands above the widgets: the held one stays under the finger
  useLayoutEffect(() => {
    const root = rootRef.current;
    const grab = grabRef.current;
    if (!isEditing || !root || !grab?.isPickedUp) return;
    const getShift = () => (findFrame(root, grab.id)?.getBoundingClientRect().top ?? grab.top) - grab.top;
    window.scrollBy(0, getShift());
    // The page is already at its top
    const rest = getShift();
    if (rest < 0) root.style.marginTop = `${-rest}px`;
    return () => {
      root.style.marginTop = "";
      root.style.transition = "";
    };
  }, [isEditing, rootRef]);

  useEffect(() => {
    const root = rootRef.current;
    if (!root) return;

    const letGo = () => {
      grabRef.current?.release();
      grabRef.current = null;
    };

    /** Takes back what kept the held widget under the finger when edit mode opened */
    const closeGap = () => {
      if (!root.style.marginTop) return;
      root.style.transition = "margin-top 200ms";
      root.style.marginTop = "0px";
    };

    const pickUp = (grab: Grab) => {
      grab.isPickedUp = true;
      grab.top = findFrame(root, grab.id)?.getBoundingClientRect().top ?? 0;
      if (!optionsRef.current.isEditing) optionsRef.current.onHold?.();
      handOver();
    };

    const onTouchStart = (event: TouchEvent) => {
      // A second finger: the first one is not holding a widget but zooming
      if (event.touches.length > 1) {
        if (!grabRef.current?.isPickedUp) letGo();
        return;
      }
      const { target } = event;
      const grabbed = findGrabbed(target);
      const { isEditing: isOn, engine: ready, onHold: open } = optionsRef.current;
      if (!grabbed || !(target instanceof Node) || !root.contains(target) || (isOn ? !ready : !open)) return;
      letGo();

      const [touch] = event.changedTouches;
      const find = (next: TouchEvent) => Array.from(next.changedTouches).find(({ identifier }) => identifier === touch.identifier);
      const start = pointOf(touch);

      const onMove = (next: Event) => {
        const moved = next instanceof TouchEvent && find(next);
        if (!moved) return;
        grab.last = pointOf(moved);
        if (!grab.isPickedUp) {
          if (distance(grab.last, start) > HOLD_TOLERANCE) letGo();
          return;
        }
        if (next.cancelable) next.preventDefault();
        grab.engine?.moveTo(grab.last);
      };
      const onEnd = (next: Event) => {
        if (!(next instanceof TouchEvent) || !find(next)) return;
        // No click after holding
        if (grab.isPickedUp && next.cancelable) next.preventDefault();
        letGo();
        grab.engine?.drop(grab.last);
        closeGap();
      };
      const onCancel = () => {
        letGo();
        grab.engine?.cancel();
        closeGap();
      };
      // On the touched element: it gets the whole touch even if edit mode takes it out of the page
      target.addEventListener("touchmove", onMove, { passive: false });
      target.addEventListener("touchend", onEnd, { passive: false });
      target.addEventListener("touchcancel", onCancel);
      const timer = window.setTimeout(() => {
        navigator.vibrate?.(12);
        pickUp(grab);
      }, HOLD_TIME);

      const grab: Grab = {
        ...grabbed,
        start,
        last: start,
        top: 0,
        isPickedUp: false,
        release: () => {
          window.clearTimeout(timer);
          target.removeEventListener("touchmove", onMove);
          target.removeEventListener("touchend", onEnd);
          target.removeEventListener("touchcancel", onCancel);
        },
      };
      grabRef.current = grab;
      if (grab.kind === "stretch") {
        window.clearTimeout(timer);
        pickUp(grab);
      }
    };

    const onMouseDown = (event: MouseEvent) => {
      const grabbed = findGrabbed(event.target);
      const { isEditing: isOn, engine: ready } = optionsRef.current;
      if (!grabbed || event.button !== 0 || !isOn || !ready) return;
      letGo();
      const start = pointOf(event);
      // The library follows the real mouse from the start on; here only what comes before and the edge scrolling
      const onMove = (next: MouseEvent) => {
        grab.last = pointOf(next);
        if (!grab.isPickedUp && distance(grab.last, start) >= MOUSE_THRESHOLD) pickUp(grab);
      };
      window.addEventListener("mousemove", onMove);
      window.addEventListener("mouseup", letGo);
      const grab: Grab = {
        ...grabbed,
        start,
        last: start,
        top: 0,
        isPickedUp: false,
        release: () => {
          window.removeEventListener("mousemove", onMove);
          window.removeEventListener("mouseup", letGo);
        },
      };
      grabRef.current = grab;
    };

    // A long press on a link would open the browser's menu or drag the link itself
    const preventWhileHeld = (event: Event) => {
      if (grabRef.current) event.preventDefault();
    };
    // Safari on iOS lets a listener added during a touch stop the scrolling only if there was one before the touch
    const allowStopping = () => {};

    // On the document: a second finger may land anywhere
    document.addEventListener("touchstart", onTouchStart, { passive: true });
    root.addEventListener("touchmove", allowStopping, { passive: false });
    root.addEventListener("mousedown", onMouseDown);
    root.addEventListener("contextmenu", preventWhileHeld);
    root.addEventListener("dragstart", preventWhileHeld);
    return () => {
      letGo();
      document.removeEventListener("touchstart", onTouchStart);
      root.removeEventListener("touchmove", allowStopping);
      root.removeEventListener("mousedown", onMouseDown);
      root.removeEventListener("contextmenu", preventWhileHeld);
      root.removeEventListener("dragstart", preventWhileHeld);
    };
  }, [rootRef, handOver]);
};
