import React from "react";
import { cn } from "@flaner/shared/utils";
import { spoolDrawingStyles as styles } from "./SpoolDrawing.styles";
import { formatGrams } from "../../../utils/weight";
import { HUB_RADIUS, windingRadius } from "../../../utils/windingRadius";
import { useToolsTranslations } from "../../../hooks";

const TURN_GAP = 5;

type SpoolDrawingProps = {
  /** The filament's colour; without one the spool is drawn empty. */
  colorHex?: string;
  currentWeight: number;
  initialWeight: number;
  className?: string;
};

/** A spool seen from the side: the thickness of the winding shows how much filament is left. */
export const SpoolDrawing: React.FC<SpoolDrawingProps> = ({ colorHex, currentWeight, initialWeight, className }) => {
  const { t, i18n } = useToolsTranslations();
  const radius = windingRadius(currentWeight, initialWeight);
  const turns: number[] = [];
  for (let turn = HUB_RADIUS + TURN_GAP; turn < radius - 1; turn += TURN_GAP) turns.push(turn);

  return (
    <svg
      viewBox="0 0 160 160"
      role="img"
      aria-label={t("spooler.spools.remainingOf", {
        weight: formatGrams(currentWeight, i18n.language),
        total: formatGrams(initialWeight, i18n.language),
      })}
      className={cn(styles.root, className)}
    >
      <circle cx="80" cy="80" r="77" className={styles.flange} />
      <circle cx="80" cy="80" r="66" strokeDasharray="3 5" className={styles.fullMark} />
      {colorHex && radius > HUB_RADIUS && (
        <>
          <circle cx="80" cy="80" r={radius} fill={colorHex} className={styles.outline} />
          {turns.map((turn) => (
            <circle key={turn} cx="80" cy="80" r={turn} className={styles.turn} />
          ))}
        </>
      )}
      {/* The hub's own surface is see-through in the dark theme: the card under it hides the winding */}
      <circle cx="80" cy="80" r={HUB_RADIUS} className={styles.hubBase} />
      <circle cx="80" cy="80" r={HUB_RADIUS} className={styles.hub} />
      <circle cx="80" cy="80" r="11" className={styles.hole} />
    </svg>
  );
};

export default SpoolDrawing;
