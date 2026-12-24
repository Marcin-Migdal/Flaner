import type { Point } from "./useGestures";

// In px. The top one reaches below what sticks there: the shell's header on a phone and the edit bar
const TOP_ZONE = 150;
const BOTTOM_ZONE = 80;
/** How far the pointer has to go towards the edge from where it started before the page moves */
const SLACK = 12;
const MAX_SPEED = 840;

/**
 * Scrolls the page while the pointer stays near the top or bottom edge, the closer the faster. A widget picked up inside
 * a zone does not scroll at once: the zone starts below the pointer and grows as it moves away. Returns the stop.
 */
export const startEdgeScroll = (getPoint: () => Point, onScroll: () => void) => {
  let topZone = 0;
  let bottomZone = 0;
  let previous = performance.now();
  const grow = (zone: number, max: number, distance: number) => Math.min(max, Math.max(zone, distance - SLACK));

  const step = (now: number) => {
    frame = requestAnimationFrame(step);
    const seconds = Math.min(now - previous, 50) / 1000;
    previous = now;
    const above = getPoint().y;
    const below = window.innerHeight - above;
    topZone = grow(topZone, TOP_ZONE, above);
    bottomZone = grow(bottomZone, BOTTOM_ZONE, below);
    const [depth, direction] = above < topZone ? [topZone - above, -1] : [bottomZone - below, 1];
    if (depth <= 0) return;

    const before = window.scrollY;
    window.scrollBy(0, direction * seconds * Math.min(MAX_SPEED, 120 + 10 * depth));
    if (window.scrollY !== before) onScroll();
  };
  let frame = requestAnimationFrame(step);
  return () => cancelAnimationFrame(frame);
};
