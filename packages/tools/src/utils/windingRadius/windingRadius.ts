export const HUB_RADIUS = 22;
const FULL_RADIUS = 66;

/** The part of the filament left, clamped to an empty…full spool: 0–1. */
export const shareLeft = (currentWeight: number, initialWeight: number): number =>
  initialWeight > 0 ? Math.min(1, Math.max(0, currentWeight / initialWeight)) : 0;

/** Outer radius of the winding: its visible area is proportional to the filament left (clamped to an empty…full spool). */
export const windingRadius = (currentWeight: number, initialWeight: number): number => {
  return Math.sqrt(HUB_RADIUS ** 2 + shareLeft(currentWeight, initialWeight) * (FULL_RADIUS ** 2 - HUB_RADIUS ** 2));
};
