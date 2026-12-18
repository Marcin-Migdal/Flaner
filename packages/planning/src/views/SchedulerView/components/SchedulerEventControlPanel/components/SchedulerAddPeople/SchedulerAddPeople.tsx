import { Avatar, Button, IconTextField, ListItem, OverflowTooltip, Skeleton } from "@flaner/ui-components";
import { Check, Plus, Search, X } from "lucide-react";
import { useState, type ReactNode } from "react";
import type { CandidateGroup, UserParticipant } from "../../../../../../api/participants";
import { useGetParticipantCandidatesQuery } from "../../../../../../hooks/api/query";
import { usePlanningTranslations } from "../../../../../../hooks/usePlanningTranslations";
import { schedulerAddPeopleStyles as styles } from "./SchedulerAddPeople.styles";

export type SchedulerAddPeopleProps = {
  /** The event's participants as stored */
  participants: string[];
  currentUserId?: string;
  /** Saves the event's new participants list */
  onChangeParticipants: (participants: string[]) => Promise<void>;
  onDone: () => void;
};

const friendKey = (id: string) => `user:${id}`;
const groupKey = (id: string) => `group:${id}`;

/**
 * "Add people": the organiser's friends and groups, listed at once and filtered by the search. Each "Add" saves right
 * away and can be undone; a group adds those of its members who are not in the event yet.
 */
export const SchedulerAddPeople = ({ participants, currentUserId, onChangeParticipants, onDone }: SchedulerAddPeopleProps) => {
  const { t } = usePlanningTranslations();
  const candidates = useGetParticipantCandidatesQuery();
  const [search, setSearch] = useState("");
  // What each "Add" of this visit added (the ids an undo takes out again)
  const [added, setAdded] = useState<Map<string, string[]>>(new Map());
  const [pendingKey, setPendingKey] = useState<string | null>(null);
  // The list just saved, until the event listener delivers it (a quick second click must not start from the old one)
  const [saved, setSaved] = useState<{ base: string[]; next: string[] } | null>(null);
  const current = saved && saved.base === participants ? saved.next : participants;
  const inEvent = new Set(current);

  const save = async (key: string, next: string[], addedIds: string[] | null) => {
    setPendingKey(key);
    try {
      await onChangeParticipants(next);
      setSaved({ base: participants, next });
      setAdded((prev) => {
        const map = new Map(prev);
        if (addedIds) map.set(key, addedIds);
        else map.delete(key);
        return map;
      });
    } catch {
      // The failure is toasted by the mutation; the row keeps its state
    } finally {
      setPendingKey(null);
    }
  };

  const add = (key: string, ids: string[]) => {
    const fresh = ids.filter((id) => !inEvent.has(id));
    void save(key, [...current, ...fresh], fresh);
  };

  const undo = (key: string) => {
    const ids = new Set(added.get(key));
    void save(key, current.filter((id) => !ids.has(id)), null);
  };

  const query = search.trim().toLowerCase();
  const matches = ({ name }: { name: string }) => name.toLowerCase().includes(query);
  // Friends who can still be added first, those already in the event last (each part by name)
  const friends = (candidates.data?.friends ?? [])
    .filter(matches)
    .sort((a, b) => Number(inEvent.has(a.id) && !added.has(friendKey(a.id))) - Number(inEvent.has(b.id) && !added.has(friendKey(b.id))));
  const groups = (candidates.data?.groups ?? []).filter(matches);

  const addedState = (key: string, name: string) => (
    <span className={styles.added}>
      <span className={styles.addedLabel}>
        <Check aria-hidden="true" />
        {t("scheduler.add.added")}
      </span>
      <Button
        type="button"
        variant="ghost"
        size="icon-lg"
        aria-label={t("scheduler.add.undo", { name })}
        isBusy={pendingKey === key}
        disabled={pendingKey !== null}
        onClick={() => undo(key)}
      >
        <X />
      </Button>
    </span>
  );

  const addButton = (key: string, name: string, ids: string[], label: string) => (
    <Button
      type="button"
      variant="outline"
      size="xl"
      aria-label={t("scheduler.add.addName", { name })}
      isBusy={pendingKey === key}
      disabled={pendingKey !== null}
      onClick={() => add(key, ids)}
    >
      <Plus aria-hidden="true" />
      {label}
    </Button>
  );

  const row = (key: string, avatar: ReactNode, name: string, meta: ReactNode, action: ReactNode) => (
    <ListItem
      key={key}
      asChild
      variant="plain"
      className={styles.row}
      leading={avatar}
      title={
        <OverflowTooltip content={name}>
          <span className={styles.name}>{name}</span>
        </OverflowTooltip>
      }
      description={meta || undefined}
      trailing={action || undefined}
    >
      <li />
    </ListItem>
  );

  const friendRow = (friend: UserParticipant) => {
    const key = friendKey(friend.id);
    const isAdded = added.has(key);
    const avatar = <Avatar className={styles.avatar} name={friend.name} src={friend.avatarUrl} />;
    if (isAdded) return row(key, avatar, friend.name, null, addedState(key, friend.name));
    if (inEvent.has(friend.id)) return row(key, avatar, friend.name, t("scheduler.add.inEvent"), null);
    return row(key, avatar, friend.name, null, addButton(key, friend.name, [friend.id], t("scheduler.add.add")));
  };

  const groupRow = (group: CandidateGroup) => {
    const key = groupKey(group.id);
    const missing = group.memberIds.filter((id) => !inEvent.has(id) && id !== currentUserId);
    const already = group.memberIds.length - missing.length;
    const meta = [
      t("scheduler.add.groupMembers", { count: group.memberIds.length }),
      already > 0 && t("scheduler.add.groupInEvent", { count: already }),
    ]
      .filter(Boolean)
      .join(", ");
    const avatar = (
      <Avatar
        className={styles.groupAvatar}
        fallbackClassName={styles.groupFallback}
        name={group.name}
        src={group.avatarUrl}
      />
    );
    const action = added.has(key)
      ? addedState(key, group.name)
      : missing.length > 0 && addButton(key, group.name, missing, t("scheduler.add.addCount", { count: missing.length }));
    return row(key, avatar, group.name, meta, action);
  };

  const body = () => {
    if (candidates.isPending) {
      return (
        <div className={styles.loading}>
          <Skeleton className={styles.skeletonRow} />
          <Skeleton className={styles.skeletonRow} />
          <Skeleton className={styles.skeletonRow} />
        </div>
      );
    }
    if (candidates.isError) return <p className={styles.message}>{t("errors.fetchError", { ns: "common" })}</p>;
    if (!candidates.data.friends.length && !candidates.data.groups.length) {
      return <p className={styles.message}>{t("scheduler.add.empty")}</p>;
    }
    if (!friends.length && !groups.length) return <p className={styles.message}>{t("scheduler.add.noResults")}</p>;
    return (
      <>
        {friends.length > 0 && (
          <section className={styles.section} aria-label={t("scheduler.add.friends", { count: friends.length })}>
            <h3 className={styles.sectionTitle}>{t("scheduler.add.friends", { count: friends.length })}</h3>
            <ul className={styles.list}>{friends.map(friendRow)}</ul>
          </section>
        )}
        {groups.length > 0 && (
          <section className={styles.section} aria-label={t("scheduler.add.groups", { count: groups.length })}>
            <h3 className={styles.sectionTitle}>{t("scheduler.add.groups", { count: groups.length })}</h3>
            <ul className={styles.list}>{groups.map(groupRow)}</ul>
          </section>
        )}
        <p className={styles.note}>{t("scheduler.add.note")}</p>
      </>
    );
  };

  return (
    <div className={styles.root}>
      <IconTextField
        alwaysOpen
        type="search"
        icon={<Search />}
        placeholder={t("scheduler.add.search")}
        value={search}
        onChange={(e) => setSearch(e.target.value)}
        isClearable
        onClear={() => setSearch("")}
      />
      {body()}
      <div className={styles.footer}>
        <Button type="button" size="xl" className={styles.done} onClick={onDone}>
          {t("scheduler.add.done")}
        </Button>
      </div>
    </div>
  );
};
