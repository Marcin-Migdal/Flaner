import { useQueryClient } from "@tanstack/react-query";
import { useMemo, useState } from "react";
import { useFormContext, useWatch } from "react-hook-form";
import { Search, User, Users, X } from "lucide-react";
import { Avatar, SearchBar } from "@flaner/ui-components";
import { reactQueryMeta } from "@flaner/shared/constants";
import { useAuth } from "@flaner/shared/context";
import { useDebounce } from "@flaner/shared/hooks";
import type { UserType } from "@flaner/shared/types";
import { getGroupMembersAsParticipants, type ParticipantResult } from "../../api/participants";
import { useGetEventParticipantsProfilesQuery, useSearchParticipantsQuery } from "../../hooks/api/query";
import { participantKeys } from "../../hooks/api/queryKeys";
import { usePlanningTranslations } from "../../hooks/usePlanningTranslations";
import { participantSelectStyles as styles } from "./ParticipantSelect.styles";

type ParticipantsFormValues = {
  participants: string[];
};

const getDefaultParticipant = (user: UserType | null): ParticipantResult[] => {
  if (!user) return [];
  return [
    {
      type: "user",
      id: user.uid,
      name: user.username,
      username: user.username,
      usernameLower: user.usernameLower,
      avatarUrl: user.avatarUrl,
    },
  ];
};

export type ParticipantSelectProps = {
  creatorId?: string;
  initialParticipantIds?: string[];
  label?: string;
  searchPlaceholder?: string;
};

/**
 * Participant picker bound to the `participants: string[]` field of the surrounding form.
 * Selecting a community group adds all of its members.
 */
export const ParticipantSelect = ({
  creatorId,
  initialParticipantIds = [],
  label,
  searchPlaceholder,
}: ParticipantSelectProps) => {
  const { t } = usePlanningTranslations();
  const { user } = useAuth();
  const { control, getValues, setValue } = useFormContext<ParticipantsFormValues>();

  const [searchQuery, setSearchQuery] = useState("");
  const [addedProfilesMap, setAddedProfilesMap] = useState<Map<string, ParticipantResult>>(new Map());

  const debouncedSearchQuery = useDebounce(searchQuery, 300);
  const { data: searchResults = [], isLoading: isSearchLoading } = useSearchParticipantsQuery(
    debouncedSearchQuery,
    user?.uid,
  );

  const { data: fetchedProfilesMap = new Map<string, ParticipantResult>() } = useGetEventParticipantsProfilesQuery(
    initialParticipantIds,
    {
      select: (profiles) => {
        const map = new Map<string, ParticipantResult>();
        profiles.forEach(({ id, name, avatarUrl }) => {
          map.set(id, { type: "user", id, name, username: name, usernameLower: name.toLowerCase(), avatarUrl });
        });
        return map;
      },
    },
  );

  const rawParticipantIds = useWatch({ control, name: "participants" });

  const selectedProfilesMap = useMemo(() => {
    const defaultPart = getDefaultParticipant(user);
    const defaultMap = new Map(defaultPart.map((p) => [p.id, p]));
    const merged = new Map<string, ParticipantResult>();

    defaultMap.forEach((val, key) => merged.set(key, val));
    fetchedProfilesMap.forEach((val, key) => {
      if (!merged.has(key)) merged.set(key, val);
    });
    addedProfilesMap.forEach((val, key) => {
      merged.set(key, val);
    });

    return merged;
  }, [user, fetchedProfilesMap, addedProfilesMap]);

  const selectedParticipants: ParticipantResult[] = useMemo(() => {
    const participantIds = rawParticipantIds || [];
    return participantIds.map((id) => selectedProfilesMap.get(id)).filter((p): p is ParticipantResult => !!p);
  }, [rawParticipantIds, selectedProfilesMap]);

  const effectiveCreatorId = creatorId || user?.uid;
  const queryClient = useQueryClient();

  const handleSelect = async (item: ParticipantResult) => {
    const current = getValues("participants") || [];

    if (item.type === "group") {
      // A failure is logged and toasted by the global QueryCache handler
      const members = await queryClient
        .fetchQuery({
          queryKey: participantKeys.groupMembers(item.id),
          queryFn: () => getGroupMembersAsParticipants(item.id, item.name),
          meta: reactQueryMeta.fetch,
        })
        .catch((): ParticipantResult[] => []);
      setAddedProfilesMap((prev) => {
        const next = new Map(prev);
        members.forEach((m) => {
          if (!current.includes(m.id) && m.id !== user?.uid) {
            next.set(m.id, m);
          }
        });
        return next;
      });

      const newIds = members.map((m) => m.id).filter((id) => !current.includes(id));
      setValue("participants", [...current, ...newIds], { shouldValidate: true });
    } else {
      setAddedProfilesMap((prev) => {
        if (current.includes(item.id)) return prev;
        const next = new Map(prev);
        next.set(item.id, item);
        return next;
      });

      if (!current.includes(item.id)) {
        setValue("participants", [...current, item.id], { shouldValidate: true });
      }
    }
    setSearchQuery("");
  };

  const handleRemoveParticipant = (id: string) => {
    setAddedProfilesMap((prev) => {
      if (!prev.has(id)) return prev;
      const next = new Map(prev);
      next.delete(id);
      return next;
    });
    const current = getValues("participants") || [];
    setValue(
      "participants",
      current.filter((pId) => pId !== id),
      { shouldValidate: true },
    );
  };

  return (
    <div className={styles.root}>
      <h3 className={styles.title}>{label ?? t("create.participants")}</h3>
      <div className={styles.body}>
        <SearchBar<ParticipantResult>
          alwaysOpen
          icon={<Search className="h-4 w-4" />}
          placeholder={searchPlaceholder ?? t("create.searchFriends")}
          value={searchQuery}
          onChange={setSearchQuery}
          results={searchResults}
          isLoading={isSearchLoading}
          onSelect={handleSelect}
          renderResult={(item) => (
            <div className={styles.resultRow}>
              <Avatar
                className={styles.resultAvatar}
                name={item.name ?? ""}
                src={item.avatarUrl}
                fallbackClassName={styles.resultAvatarFallback}
                singleLetterInitial
              >
                {item.type === "group" ? (
                  <Users className={styles.resultIcon} />
                ) : item.name ? undefined : (
                  <User className={styles.resultIcon} />
                )}
              </Avatar>
              <div className={styles.resultText}>
                <span className={styles.resultName}>{item.name}</span>
                <span className={styles.resultType}>
                  {item.type === "group" ? t("create.resultGroup") : t("create.resultUser")}
                </span>
              </div>
            </div>
          )}
        />

        {selectedParticipants.length > 0 && (
          <div className={styles.chips}>
            {selectedParticipants.map((p) => {
              const isCreator = p.id === effectiveCreatorId;

              return (
                <div key={p.id} className={styles.chip}>
                  <Avatar
                    className={styles.chipAvatar}
                    name={p.name ?? ""}
                    src={p.avatarUrl}
                    fallbackClassName={styles.chipAvatarFallback}
                    singleLetterInitial
                  >
                    {p.type === "group" ? <Users className={styles.chipIcon} /> : undefined}
                  </Avatar>
                  <div className={styles.chipLabel} title={p.name}>
                    <span className={styles.chipName}>{p.name}</span>
                    {isCreator && <span className={styles.chipMeta}>({t("roles.creator")})</span>}
                    {p.type === "user" && p.groupName && !isCreator && (
                      <span className={styles.chipMeta}>({p.groupName})</span>
                    )}
                  </div>
                  {!isCreator && (
                    <button type="button" onClick={() => handleRemoveParticipant(p.id)} className={styles.chipRemove}>
                      <X className={styles.chipRemoveIcon} />
                    </button>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
};
