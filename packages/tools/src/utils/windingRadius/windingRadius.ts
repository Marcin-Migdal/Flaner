export const HUB_RADIUS = 22;
const FULL_RADIUS = 66;

/** Outer radius of the winding: its visible area is proportional to the filament left (clamped to an empty…full spool). */
export const windingRadius = (currentWeight: number, initialWeight: number): number => {
  const left = initialWeight > 0 ? Math.min(1, Math.max(0, currentWeight / initialWeight)) : 0;
  return Math.sqrt(HUB_RADIUS ** 2 + left * (FULL_RADIUS ** 2 - HUB_RADIUS ** 2));
};
