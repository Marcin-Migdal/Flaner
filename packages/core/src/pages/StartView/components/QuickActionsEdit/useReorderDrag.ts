import { useEffect, useLayoutEffect, useRef, useState, type MouseEvent, type PointerEvent } from "react";

/** In px: a shorter move is still a click */
const THRESHOLD = 4;

/** On the page, not in the window: it may scroll during the drag */
type Box = { left: number; top: number; right: number; bottom: number };

type Drag = {
  id: string;
  /** The ids it started with: a drag ends by itself when the list changes under it */
  key: string;
  /** The position it would be dropped at, from 0 */
  to: number;
  /** Where its top left corner should be */
  corner: { x: number; y: number };
};

type Grab = {
  id: string;
  key: string;
  pointerId: number;
  start: { x: number; y: number };
  /** The places of the items before the drag: every step is worked out from them, so nothing flickers back and forth */
  boxes: Box[];
  from: number;
  /** Kept here too, because the release may come before the last move is rendered */
  to?: number;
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
  const [lastDrag, setDrag] = useState<Drag | null>(null);
  const key = ids.join();
  const drag = lastDrag?.key === key ? lastDrag : null;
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
    /** Whether a click only ends a drag. One from the keyboard or an assistive technology has no `detail`. */
    isDragClick: ({ detail }: MouseEvent) => detail > 0 && wasDragged.current,
    getHandleProps: (id: string) => {
      /** The drag of this pointer: another finger does not take it over */
      const getGrab = (event: PointerEvent) => {
        const grab = grabRef.current;
        return grab?.key === key && grab.pointerId === event.pointerId ? grab : null;
      };
      return {
        onPointerDown: (event: PointerEvent<HTMLElement>) => {
          if (event.button !== 0 || !listRef.current || (drag && !getGrab(event))) return;
          wasDragged.current = false;
          event.currentTarget.setPointerCapture(event.pointerId);
          grabRef.current = {
            id,
            key,
            pointerId: event.pointerId,
            start: { x: event.pageX, y: event.pageY },
            boxes: [...listRef.current.children].map(getBox),
            from: ids.indexOf(id),
          };
        },
        onPointerMove: (event: PointerEvent<HTMLElement>) => {
          const grab = getGrab(event);
          if (!grab) return;
          const { pageX, pageY } = event;
          const moved = { x: pageX - grab.start.x, y: pageY - grab.start.y };
          if (grab.to === undefined && Math.hypot(moved.x, moved.y) < THRESHOLD) return;
          wasDragged.current = true;
          const distances = grab.boxes.map((box) => getDistance(box, pageX, pageY));
          const { left, top } = grab.boxes[grab.from];
          grab.to = distances.indexOf(Math.min(...distances));
          setDrag({ id: grab.id, key, to: grab.to, corner: { x: left + moved.x, y: top + moved.y } });
        },
        onPointerUp: (event: PointerEvent<HTMLElement>) => {
          const grab = getGrab(event);
          if (!grab) return;
          if (grab.to !== undefined && grab.to !== grab.from) onDrop(grab.id, grab.to);
          stop();
        },
        onPointerCancel: (event: PointerEvent<HTMLElement>) => {
          if (getGrab(event)) stop();
        },
      };
    },
  };
};
