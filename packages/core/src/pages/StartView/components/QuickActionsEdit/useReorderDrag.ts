import { useEffect, useLayoutEffect, useRef, useState, type PointerEvent } from "react";

/** In px: a shorter move is still a click */
const THRESHOLD = 4;

/** On the page, not in the window: it may scroll during the drag */
type Box = { left: number; top: number; right: number; bottom: number };

type Drag = {
  id: string;
  /** The position it would be dropped at, from 0 */
  to: number;
  /** Where its top left corner should be */
  corner: { x: number; y: number };
};

type Grab = {
  id: string;
  start: { x: number; y: number };
  /** The places of the items before the drag: every step is worked out from them, so nothing flickers back and forth */
  boxes: Box[];
  from: number;
};

const getBox = (element: Element): Box => {
  const { left, top, right, bottom } = element.getBoundingClientRect();
  return { left: left + window.scrollX, top: top + window.scrollY, right: right + window.scrollX, bottom: bottom + window.scrollY };
};

const getDistance = ({ left, top, right, bottom }: Box, x: number, y: number) =>
  Math.hypot(Math.max(left - x, 0, x - right), Math.max(top - y, 0, y - bottom));

const clamp = (value: number, min: number, max: number) => Math.max(min, Math.min(value, max));

/**
 * Dragging the items of a list that wraps, by a handle in each. The caller draws them in the new order with CSS `order`:
 * a handle that moved in the DOM during the drag would lose the pointer.
 */
export const useReorderDrag = (ids: string[], onDrop: (id: string, to: number) => void) => {
  /** Its items, in the order of `ids`. It has no box of its own (`contents`): its parent is the space to drag in. */
  const listRef = useRef<HTMLUListElement>(null);
  const grabRef = useRef<Grab | null>(null);
  const wasDragged = useRef(false);
  const [drag, setDrag] = useState<Drag | null>(null);
  const isDragging = drag !== null;

  const stop = () => {
    grabRef.current = null;
    setDrag(null);
  };

  // The lifted item follows the pointer from wherever the new order has put it, and stays within the list
  useLayoutEffect(() => {
    const list = listRef.current;
    if (!drag || !list?.parentElement) return;
    const { id, corner } = drag;
    const item = list.querySelector<HTMLElement>(`:scope > :nth-child(${ids.indexOf(id) + 1})`);
    if (!item) return;
    const box = getBox(item);
    const bounds = getBox(list.parentElement);
    const x = clamp(corner.x, bounds.left, bounds.right - (box.right - box.left));
    const y = clamp(corner.y, bounds.top, bounds.bottom - (box.bottom - box.top));
    item.style.translate = `${x - box.left}px ${y - box.top}px`;
    return () => {
      item.style.translate = "";
    };
  }, [drag, ids]);

  useEffect(() => {
    if (!isDragging) return;
    const onKeyDown = (event: KeyboardEvent) => event.key === "Escape" && stop();
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [isDragging]);

  return {
    listRef,
    drag,
    /** Whether the click that has just come only ends a drag */
    isDragClick: () => wasDragged.current,
    getHandleProps: (id: string) => ({
      onPointerDown: (event: PointerEvent<HTMLElement>) => {
        wasDragged.current = false;
        if (event.button !== 0 || !listRef.current) return;
        event.currentTarget.setPointerCapture(event.pointerId);
        grabRef.current = {
          id,
          start: { x: event.pageX, y: event.pageY },
          boxes: [...listRef.current.children].map(getBox),
          from: ids.indexOf(id),
        };
      },
      onPointerMove: ({ pageX, pageY }: PointerEvent<HTMLElement>) => {
        const grab = grabRef.current;
        if (!grab) return;
        const moved = { x: pageX - grab.start.x, y: pageY - grab.start.y };
        if (!drag && Math.hypot(moved.x, moved.y) < THRESHOLD) return;
        wasDragged.current = true;
        const distances = grab.boxes.map((box) => getDistance(box, pageX, pageY));
        const { left, top } = grab.boxes[grab.from];
        setDrag({
          id: grab.id,
          to: distances.indexOf(Math.min(...distances)),
          corner: { x: left + moved.x, y: top + moved.y },
        });
      },
      onPointerUp: () => {
        if (drag && grabRef.current && drag.to !== grabRef.current.from) onDrop(drag.id, drag.to);
        stop();
      },
      onPointerCancel: stop,
    }),
  };
};
