import { cn } from "@flaner/shared/utils";
import { useEffect, useLayoutEffect, useMemo, useRef, useState, type RefObject } from "react";
import { GridLayout, noCompactor, type Compactor, type LayoutItem } from "react-grid-layout";
import type { LayoutConstraint } from "react-grid-layout/core";
import {
  arrangeWidgets,
  GAP,
  getMaxColumns,
  getStretchCorner,
  GRID_COLUMNS,
  limitMove,
  limitStretch,
  makeRoom,
  ROW_HEIGHT,
  type DashboardWidget,
  type Grid,
  type Place,
} from "../../../../utils/arrangement";
import { findWidget } from "../../../../widgetRegistry";
import { dragLayerStyles as styles } from "./DragLayer.styles";
import type { DragEngine, GestureKind, Point } from "./useGestures";

/** The arrangement as it would be if the widget was dropped now */
export type Preview = { id: string; kind: GestureKind; widgets: DashboardWidget[] };

export type DragLayerProps = {
  /** Holds the widgets, found by `data-widget` */
  rootRef: RefObject<HTMLElement | null>;
  grid: Grid;
  widgets: DashboardWidget[];
  onReady: (engine: DragEngine | null) => void;
  onPreview: (preview: Preview | null) => void;
  onPlace: (grid: Grid, id: string, to: Place) => void;
};

type Gesture = { id: string; base: DashboardWidget[]; origin: Place; to: Place; isCancelled: boolean };

const isShown = (id: string) => !!findWidget(id);

/** All widgets, as they stand with the gesture's one where it is now */
const arrange = ({ id, base, to }: Gesture, grid: Grid) => makeRoom(base, { grid, id, to, isShown });

const dispatchMouse = (target: EventTarget, type: "mousedown" | "mousemove" | "mouseup", { x, y }: Point) =>
  target.dispatchEvent(new MouseEvent(type, { bubbles: true, cancelable: true, clientX: x, clientY: y }));

/** What the layer sets on a widget and clears when it goes */
const PLACED = ["position", "translate", "width", "height"] as const;

/**
 * Where react-grid-layout works: an empty box for every widget, lying under the widgets. The library moves the boxes and
 * each widget copies the position of its own. So the widgets never change their parent (they would start again, and
 * lose a touch that is under way), and nothing of the library is needed outside edit mode. Loaded only there.
 */
export const DragLayer = ({ rootRef, grid, widgets, onReady, onPreview, onPlace }: DragLayerProps) => {
  const layerRef = useRef<HTMLDivElement>(null);
  const [{ width, rem }, setMeasures] = useState({ width: 0, rem: 16 });
  const gestureRef = useRef<Gesture | null>(null);
  const latestRef = useRef({ widgets, onPreview, onPlace });
  useLayoutEffect(() => {
    latestRef.current = { widgets, onPreview, onPlace };
  });

  useLayoutEffect(() => {
    const layer = layerRef.current;
    if (!layer) return;
    const update = () =>
      setMeasures({ width: layer.clientWidth, rem: parseFloat(getComputedStyle(document.documentElement).fontSize) });
    update();
    const observer = new ResizeObserver(update);
    observer.observe(layer);
    return () => observer.disconnect();
  }, []);

  const layout = useMemo(
    () =>
      arrangeWidgets(widgets, grid).flatMap(({ id, place }): LayoutItem[] => {
        const sizes = findWidget(id)?.sizes[grid];
        if (!sizes) return [];
        const { columns, rows } = sizes;
        return [
          {
            i: id,
            ...place,
            minW: columns.min,
            maxW: getMaxColumns(place, { grid, corner: getStretchCorner(place, grid), sizes }),
            minH: rows.min,
            maxH: rows.max,
          },
        ];
      }),
    [widgets, grid],
  );

  // The library asks these two for every step; the answers come from our rules and from where the gesture started
  const constraints = useMemo<LayoutConstraint[]>(
    () => [
      {
        name: "flaner",
        constrainPosition: (_item, x, y) => {
          const gesture = gestureRef.current;
          if (!gesture) return { x, y };
          if (!gesture.isCancelled) {
            gesture.to = { ...gesture.to, ...limitMove(gesture.base, { grid, id: gesture.id, isShown }, { x, y }) };
          }
          return gesture.to;
        },
        constrainSize: (_item, w, h, handle) => {
          const gesture = gestureRef.current;
          const sizes = gesture && findWidget(gesture.id)?.sizes[grid];
          if (!sizes) return { w, h };
          if (!gesture.isCancelled) {
            gesture.to = limitStretch(gesture.origin, { grid, corner: handle === "sw" ? "left" : "right", sizes }, { w, h });
          }
          return gesture.to;
        },
      },
    ],
    [grid],
  );
  const compactor = useMemo<Compactor>(
    () => ({
      ...noCompactor,
      compact: (items) => {
        const gesture = gestureRef.current;
        if (!gesture) return items;
        const places = new Map(arrange(gesture, grid).map((widget) => [widget.id, widget[grid]]));
        return items.map((item) => ({ ...item, ...places.get(item.i) }));
      },
    }),
    [grid],
  );

  const shownRef = useRef<Place | null>(null);
  const publishPreview = (kind: GestureKind) => {
    const gesture = gestureRef.current;
    // Only when it reached other cells, not with every pixel
    if (!gesture) return;
    const { id, to } = gesture;
    const last = shownRef.current;
    if (last && last.x === to.x && last.y === to.y && last.w === to.w && last.h === to.h) return;
    shownRef.current = to;
    latestRef.current.onPreview({ id, kind, widgets: arrange(gesture, grid) });
  };
  const begin = (kind: GestureKind, id: string | undefined) => {
    const origin = widgets.find((widget) => widget.id === id)?.[grid];
    if (!id || !origin) return;
    gestureRef.current = { id, base: widgets, origin, to: origin, isCancelled: false };
    publishPreview(kind);
  };
  const finish = () => {
    const gesture = gestureRef.current;
    gestureRef.current = null;
    shownRef.current = null;
    latestRef.current.onPreview(null);
    if (gesture && !gesture.isCancelled) latestRef.current.onPlace(grid, gesture.id, gesture.to);
  };

  const isReady = width > 0;
  // The widgets follow their boxes: at once when the boxes appear, then with every change the library makes to them
  useLayoutEffect(() => {
    const root = rootRef.current;
    const layer = layerRef.current;
    if (!isReady || !root || !layer) return;
    const findWidgetOf = (box: HTMLElement) => root.querySelector<HTMLElement>(`[data-widget="${box.dataset.box}"]`);
    const follow = (box: HTMLElement) => {
      const widget = findWidgetOf(box);
      if (!widget) return;
      const { transform, width: boxWidth, height } = box.style;
      // `translate`, not `transform`: the lifted widget is scaled, and that would scale the distance of a `transform` too
      const translate = transform.replace(/^translate\((\S+?)(?:, (\S+))?\)$/, "$1 $2");
      const isFirst = !widget.style.position;
      Object.assign(widget.style, { position: "absolute", translate, width: boxWidth, height });
      if (!isFirst) return;
      // The step from the CSS grid to the same place must not glide
      widget.style.transition = "none";
      widget.getBoundingClientRect();
      widget.style.transition = "";
    };
    const boxes = () => layer.querySelectorAll<HTMLElement>("[data-box]");
    boxes().forEach(follow);
    const observer = new MutationObserver((changes) => {
      for (const { type, target } of changes) {
        // A widget that has just been added
        if (type === "childList") boxes().forEach(follow);
        else if (target instanceof HTMLElement && target.dataset.box) follow(target);
      }
    });
    observer.observe(layer, { subtree: true, childList: true, attributes: true, attributeFilter: ["style"] });
    root.dataset.gliding = "";

    return () => {
      observer.disconnect();
      delete root.dataset.gliding;
      root.querySelectorAll<HTMLElement>("[data-widget]").forEach((widget) => {
        for (const property of PLACED) widget.style[property] = "";
      });
    };
  }, [isReady, rootRef]);

  useEffect(() => {
    if (!isReady) return;
    onReady({
      start: (id, kind, at) => {
        const box = layerRef.current?.querySelector(`[data-box="${id}"]`);
        const place = latestRef.current.widgets.find((widget) => widget.id === id)?.[grid];
        const axis = place && getStretchCorner(place, grid) === "left" ? "sw" : "se";
        const target = kind === "stretch" ? box?.querySelector(`[data-axis=${axis}]`) : box;
        if (target) dispatchMouse(target, "mousedown", at);
      },
      moveTo: (at) => dispatchMouse(document, "mousemove", at),
      drop: (at) => dispatchMouse(document, "mouseup", at),
      cancel: () => {
        const gesture = gestureRef.current;
        if (gesture) Object.assign(gesture, { isCancelled: true, to: gesture.origin });
        dispatchMouse(document, "mouseup", { x: 0, y: 0 });
      },
    });
    return () => {
      onReady(null);
      latestRef.current.onPreview(null);
    };
  }, [isReady, onReady, grid]);

  const gap = GAP[grid] * rem;

  return (
    <div ref={layerRef} aria-hidden="true" className={styles.root}>
      {isReady && (
        <GridLayout
          width={width}
          layout={layout}
          compactor={compactor}
          constraints={constraints}
          gridConfig={{ cols: GRID_COLUMNS[grid], rowHeight: ROW_HEIGHT * rem, margin: [gap, gap], containerPadding: [0, 0] }}
          dragConfig={{ threshold: 0 }}
          resizeConfig={{
            // Always both, though a widget shows one: the library does not notice when they change
            handles: ["sw", "se"],
            handleComponent: (axis, ref) => (
              <i ref={ref} data-axis={axis} className={cn(styles.corner, styles.corners[axis === "sw" ? "left" : "right"])} />
            ),
          }}
          onDragStart={(_layout, item) => begin("move", item?.i)}
          onDrag={() => publishPreview("move")}
          onDragStop={finish}
          onResizeStart={(_layout, item) => begin("stretch", item?.i)}
          onResize={() => publishPreview("stretch")}
          onResizeStop={finish}
        >
          {layout.map(({ i }) => (
            <div key={i} data-box={i} className={styles.box} />
          ))}
        </GridLayout>
      )}
    </div>
  );
};
