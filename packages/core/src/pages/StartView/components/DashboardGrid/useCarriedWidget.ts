import { useCallback, useEffect, useMemo, useRef, useState, type FocusEvent, type KeyboardEvent, type RefObject } from "react";
import { flushSync } from "react-dom";
import { useTranslation } from "react-i18next";
import { arrangeWidgets, getSizeOptions, GRID_COLUMNS, type DashboardWidget, type Grid, type Place } from "../../../../utils/arrangement";
import { arrangeCarried, pickUp, stepCarried, type CarriedWidget, type Direction } from "../../../../utils/carriedWidget";
import { findWidget } from "../../../../widgetRegistry";
import type { DashboardGridEditing } from "./DashboardGrid";

const KEYS: Partial<Record<string, Direction>> = { ArrowUp: "up", ArrowDown: "down", ArrowLeft: "left", ArrowRight: "right" };

const isShown = (id: string) => !!findWidget(id);

type CarriedWidgetOptions = {
  /** Holds the widgets, found by `data-widget` */
  rootRef: RefObject<HTMLElement | null>;
  grid: Grid;
  widgets: DashboardWidget[];
  /** Missing outside edit mode */
  editing?: DashboardGridEditing;
  isDragging: boolean;
  announce: (text: string) => void;
};

/**
 * Everything dragging does, without it: a widget is picked up from its menu or with Enter, goes cell by cell and is
 * dropped as one step. Says every step out loud and keeps the focus on the widget.
 */
export const useCarriedWidget = ({ rootRef, grid, widgets, editing, isDragging, announce }: CarriedWidgetOptions) => {
  const { t } = useTranslation("common");
  const [picked, setPicked] = useState<CarriedWidget | null>(null);
  // Dropped by itself when the arrangement changes under it
  const carried = editing && picked?.grid === grid && picked.base === widgets ? picked : null;
  const arranged = useMemo(() => carried && arrangeCarried(carried, isShown), [carried]);
  const isEditing = !!editing;
  // Without this it would be picked up again on coming back to this grid or to edit mode
  useEffect(() => () => setPicked(null), [grid, isEditing]);

  const findFrame = (id: string) => rootRef.current?.querySelector<HTMLElement>(`[data-widget="${CSS.escape(id)}"]`);

  /** By the cells of the place, as the widget itself is still gliding there; its top matters more */
  const scrollTo = useCallback(
    ({ x, y, h }: Place) => {
      const cells = rootRef.current?.querySelectorAll("[data-cell]");
      const columns = GRID_COLUMNS[grid];
      cells?.[(y + h - 1) * columns + x]?.scrollIntoView({ block: "nearest" });
      cells?.[y * columns + x]?.scrollIntoView({ block: "nearest" });
    },
    [grid, rootRef],
  );

  const say = (key: "pickedUp" | "moved" | "resized" | "edge" | "sizeLimit" | "dropped" | "cancelled", id: string, { x, y, w, h }: Place) => {
    const nameKey = findWidget(id)?.nameKey;
    const size = getSizeOptions(grid, { min: w, max: w })[0]?.size;
    if (!nameKey) return;
    announce(
      t(`start.edit.said.${key}`, {
        name: t(nameKey),
        column: x + 1,
        row: y + 1,
        size: size && t(`start.edit.sizes.${size}`),
        rows: h,
      }),
    );
  };

  const getStep = (from: CarriedWidget, direction: Direction, isResize: boolean) => {
    const sizes = findWidget(from.id)?.sizes[grid];
    return sizes ? stepCarried(from, { direction, isResize }, { sizes, isShown }) : from;
  };

  const start = (id: string) => {
    const next = editing && !isDragging && pickUp(widgets, grid, id);
    if (!next) return;
    setPicked(next);
    editing.onPickUp();
    say("pickedUp", id, next.to);
  };

  const step = (direction: Direction, isResize: boolean) => {
    if (!carried) return;
    const next = getStep(carried, direction, isResize);
    if (next === carried) return say(isResize ? "sizeLimit" : "edge", carried.id, carried.to);
    setPicked(next);
    say(isResize ? "resized" : "moved", next.id, next.to);
  };

  const place = () => {
    if (!carried || !editing) return;
    setPicked(null);
    editing.onPlace(grid, carried.id, carried.to);
    say("dropped", carried.id, carried.to);
  };

  /** Before the buttons over the widget go, and the focus with them */
  const focusWidget = () => carried && findFrame(carried.id)?.focus({ preventScroll: true });
  const drop = () => {
    focusWidget();
    place();
  };
  const cancel = () => {
    if (!carried) return;
    focusWidget();
    setPicked(null);
    const origin = carried.base.find(({ id }) => id === carried.id)?.[grid];
    if (!origin) return;
    scrollTo(origin);
    say("cancelled", carried.id, origin);
  };

  // The window has just changed to the other grid: there the widget stays as it was, but the arrows with the focus go
  useEffect(() => {
    if (!picked || !isEditing || picked.grid === grid) return;
    findFrame(picked.id)?.focus({ preventScroll: true });
    const place = widgets.find(({ id }) => id === picked.id)?.[grid];
    if (place) say("cancelled", picked.id, place);
  });

  // A click on anything else, such as "Done", first leaves the widget where it stands
  useEffect(() => {
    if (!carried) return;
    const onClick = ({ target }: MouseEvent) => {
      if (target instanceof Node && !findFrame(carried.id)?.contains(target)) flushSync(place);
    };
    document.addEventListener("click", onClick, { capture: true });
    return () => document.removeEventListener("click", onClick, { capture: true });
  });

  // The page follows the widget
  const to = carried?.to;
  useEffect(() => {
    if (to) scrollTo(to);
  }, [to, scrollTo]);

  const nextId = useRef<string>(undefined);
  const remove = (id: string) => {
    const order = arrangeWidgets(widgets, grid).filter((widget) => isShown(widget.id));
    const index = order.findIndex((widget) => widget.id === id);
    nextId.current = (order[index + 1] ?? order[index - 1])?.id;
    setPicked(null);
    editing?.onRemove(id);
  };
  // The removed widget took the focus with it
  useEffect(() => {
    const id = nextId.current;
    nextId.current = undefined;
    if (id) findFrame(id)?.focus();
  });

  const onKeyDown = (id: string, event: KeyboardEvent<HTMLElement>) => {
    const { key, target, currentTarget, shiftKey } = event;
    if (isDragging) return;
    // The widget's open menu is not inside it, though React passes its events on to here
    if (!(target instanceof Node) || !currentTarget.contains(target) || event.ctrlKey || event.altKey || event.metaKey) return;
    const isCarried = carried?.id === id;
    // The menu and the buttons have their own keys
    if (!isCarried && target !== currentTarget) return;

    const direction = KEYS[key];
    if (key === "Enter" && target === currentTarget) {
      if (isCarried && !event.repeat) drop();
      else if (!event.repeat) start(id);
    } else if (key === "Delete" || key === "Backspace") {
      // On a Mac the key called Delete is Backspace
      if (!event.repeat) remove(id);
    } else if (isCarried && direction) step(direction, shiftKey);
    else if (isCarried && key === "Escape") cancel();
    else return;
    event.preventDefault();
  };

  return {
    carried: carried && arranged && { id: carried.id, widgets: arranged },
    pickUp: start,
    step,
    canMove: (direction: Direction) => !!carried && getStep(carried, direction, false) !== carried,
    drop,
    cancel,
    remove,
    /** From the menu, without picking the widget up */
    resize: (id: string, change: Partial<Place>) => {
      const origin = widgets.find((widget) => widget.id === id)?.[grid];
      if (!editing || !origin) return;
      editing.onPlace(grid, id, change);
      const resized = { ...origin, ...change };
      // It moves left when it would stand out of the grid, as in `makeRoom`
      say("resized", id, { ...resized, x: Math.min(resized.x, GRID_COLUMNS[grid] - resized.w) });
    },
    getHandlers: (id: string) => ({
      onKeyDown: (event: KeyboardEvent<HTMLElement>) => onKeyDown(id, event),
      onBlur: ({ currentTarget, relatedTarget }: FocusEvent<HTMLElement>) => {
        if (carried?.id === id && relatedTarget && !currentTarget.contains(relatedTarget)) place();
      },
    }),
  };
};
