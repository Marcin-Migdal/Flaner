import { hashKey } from "@tanstack/react-query";
import { useCallback, useState } from "react";
import type { DashboardArrangement } from "../../../api/dashboards";

type Step = {
  arrangement: DashboardArrangement;
  /** The widget this step removed */
  removedId?: string;
};

/** By content; the order of the fields differs between a saved place and a changed one */
const isSame = (a: DashboardArrangement, b: DashboardArrangement) => hashKey([a]) === hashKey([b]);

/**
 * The edit mode of Start: a list of steps, the first being the arrangement it opened with. It holds its own copy, so
 * nothing that arrives from the server moves under the user's hand.
 */
export const useDashboardEditor = (shown: DashboardArrangement) => {
  const [steps, setSteps] = useState<Step[] | null>(null);
  const step = steps?.at(-1);
  const undo = useCallback(
    () =>
      setSteps((current) => {
        const previous = current?.at(-2);
        // Without its `removedId`: going back to a removal does not remove anything again
        return current && previous ? [...current.slice(0, -2), { arrangement: previous.arrangement }] : current;
      }),
    [],
  );

  return {
    isEditing: steps !== null,
    arrangement: step?.arrangement ?? shown,
    /** The widget the user has just removed */
    removedId: step?.removedId,
    hasChanges: !!steps && !!step && !isSame(steps[0].arrangement, step.arrangement),
    canUndo: !!steps && steps.length > 1,
    open: () => setSteps([{ arrangement: shown }]),
    /** Adds one step; an update that changes nothing is not a step */
    change: (update: (arrangement: DashboardArrangement) => DashboardArrangement) =>
      setSteps((current) => {
        const last = current?.at(-1);
        if (!current || !last) return current;
        const arrangement = update(last.arrangement);
        if (isSame(arrangement, last.arrangement)) return current;
        const removedId = last.arrangement.widgets.find(({ id }) => !arrangement.widgets.some((widget) => widget.id === id))?.id;
        return [...current, { arrangement, removedId }];
      }),
    /** Another arrangement in place of the whole one, as one step: nothing in it counts as removed by the user */
    replace: (arrangement: DashboardArrangement) =>
      setSteps((current) => {
        const last = current?.at(-1);
        return current && last && !isSame(arrangement, last.arrangement) ? [...current, { arrangement }] : current;
      }),
    undo,
    close: () => setSteps(null),
  };
};
