import { useQuery } from "@tanstack/react-query";
import { reactQueryMeta } from "@flaner/shared/constants";
import { useAuth } from "@flaner/shared/context";
import { getParticipantCandidates, type ParticipantCandidates } from "../../../../api/participants";
import { participantKeys } from "../../queryKeys";

/** The friends and groups an event's "Add people" step offers; fetched fresh each time the step opens (`enabled`). */
export const useGetParticipantCandidatesQuery = (enabled: boolean) => {
  const { user } = useAuth();
  const uid = user?.uid ?? "";

  return useQuery<ParticipantCandidates, Error>({
    meta: reactQueryMeta.fetch,
    queryKey: participantKeys.candidates(uid),
    queryFn: () => getParticipantCandidates(uid),
    enabled: enabled && uid !== "",
    staleTime: 0,
  });
};
