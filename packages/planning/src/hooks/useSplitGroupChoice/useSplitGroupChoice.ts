import { useState } from "react";
import type { SplitGroup } from "../../api/splits";
import { SPLITS_QUERY_OPTIONS } from "../../utils/splitsQueryOptions";
import { useGetUserSplitGroupsRealtimeQuery } from "../api/query";

/**
 * The split group picked in a form on Start. Every opening starts with `getInitial` of the user's split groups (the most
 * recently changed first); later changes of the list never switch the picked one. Throws when the list could not load.
 */
export const useSplitGroupChoice = (open: boolean, getInitial: (groups: SplitGroup[]) => SplitGroup | undefined) => {
  // Always asks: what is there may be only the split groups this device has saved, or a list from an earlier visit in
  // Splits. Nothing more is read while something else listens to the same list.
  const { data, error, isFetching } = useGetUserSplitGroupsRealtimeQuery({ ...SPLITS_QUERY_OPTIONS, refetchOnMount: "always" });
  const [hasStarted, setHasStarted] = useState(false);
  /** As it was when picked */
  const [group, setGroup] = useState<SplitGroup>();
  const groups = isFetching && !hasStarted ? undefined : data;

  if (open && !hasStarted && groups?.length) {
    setHasStarted(true);
    setGroup(getInitial(groups));
  }
  if (!open && hasStarted) setHasStarted(false);

  if (!data && error) throw error;

  return { groups, group, pick: (id: string) => setGroup(groups?.find((candidate) => candidate.id === id)) };
};
