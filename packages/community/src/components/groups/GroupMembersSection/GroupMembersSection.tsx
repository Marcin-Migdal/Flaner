import {
  Avatar,
  Button,
  EmptyState,
  IconTextField,
  InvitationActions,
  OverflowTooltip,
  TooltipProvider,
} from "@flaner/ui-components";
import { Search, UserCheck, UserPlus } from "lucide-react";
import { useState } from "react";
import type { GroupMember } from "../../../api/groups";
import {
  useAcceptFriendRequestMutation,
  useCancelFriendRequestMutation,
  useFriendStatus,
  useGetUsersQuery,
  useRejectFriendRequestMutation,
  useSendFriendRequestMutation,
  type FriendStatus,
} from "../../../hooks";
import { useCommunityTranslations } from "../../../hooks/useCommunityTranslations";
import { filterGroupPeople, toGroupPeople, type GroupPerson } from "../../../utils/groupPeople";
import { groupMembersSectionStyles as styles } from "./GroupMembersSection.styles";

/** Rows of a role group shown before "Show N more" */
export const VISIBLE_PEOPLE = 8;

type GroupMembersSectionProps = {
  members: GroupMember[];
};

/** "People" of the group details: a member search, then "Running the group" (owner, admins, moderators) and "Members". */
export function GroupMembersSection({ members }: GroupMembersSectionProps) {
  const { t } = useCommunityTranslations();
  const [query, setQuery] = useState("");
  const { data: profiles, isLoading } = useGetUsersQuery(members.map((m) => m.userId));
  const getFriendStatus = useFriendStatus();

  const people = filterGroupPeople(toGroupPeople(members, profiles), query);
  const leaders = people.filter((p) => p.member.role !== "member");
  const plainMembers = people.filter((p) => p.member.role === "member");

  return (
    <section className={styles.root} aria-labelledby="group-people-title">
      <div className={styles.header}>
        <h2 id="group-people-title" className={styles.title}>
          {t("groupDetails.peopleTitle")}
        </h2>
        <IconTextField
          type="search"
          size="xl"
          alwaysOpen
          isClearable
          className={styles.search}
          icon={<Search aria-hidden="true" />}
          aria-label={t("groupDetails.searchMember")}
          placeholder={t("groupDetails.searchMember")}
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          onClear={() => setQuery("")}
        />
      </div>

      {isLoading ? (
        <p className="p-8 text-center text-muted-foreground">{t("groupDetails.loadingMembers")}</p>
      ) : people.length === 0 ? (
        <EmptyState
          variant="card"
          icon={<Search />}
          title={t("groupDetails.noMatchTitle")}
          description={t("groupDetails.noMatchDesc")}
        />
      ) : (
        <TooltipProvider>
          <div className={styles.groups}>
            {/* Keyed by the query: a new search starts folded again */}
            <PeopleGroup key={`leaders-${query}`} label={t("groupDetails.leadersGroup", { count: leaders.length })} people={leaders} getFriendStatus={getFriendStatus} />
            <PeopleGroup key={`members-${query}`} label={t("groupDetails.membersGroup", { count: plainMembers.length })} people={plainMembers} getFriendStatus={getFriendStatus} />
          </div>
        </TooltipProvider>
      )}
    </section>
  );
}

type PeopleGroupProps = {
  label: string;
  people: GroupPerson[];
  getFriendStatus: (uid: string) => FriendStatus;
};

function PeopleGroup({ label, people, getFriendStatus }: PeopleGroupProps) {
  const { t } = useCommunityTranslations();
  const [expanded, setExpanded] = useState(false);
  if (people.length === 0) return null;

  const shown = expanded ? people : people.slice(0, VISIBLE_PEOPLE);
  const hidden = people.length - shown.length;

  return (
    <section className={styles.card} aria-label={label}>
      <div className={styles.strip}>{label}</div>
      <ul className={styles.list}>
        {shown.map((person) => (
          <PersonRow key={person.member.userId} person={person} status={getFriendStatus(person.member.userId)} />
        ))}
      </ul>
      {hidden > 0 && (
        <Button variant="ghost" className={styles.showMore} onClick={() => setExpanded(true)}>
          {t("groupDetails.showMore", { count: hidden })}
        </Button>
      )}
    </section>
  );
}

function PersonRow({ person, status }: { person: GroupPerson; status: FriendStatus }) {
  const { t } = useCommunityTranslations();
  const { member, name, avatarUrl } = person;
  const isSelf = status === "self";
  const role = t(`manageGroupSheet.role_${member.role}`);

  return (
    <li className={styles.row}>
      <Avatar name={name} src={avatarUrl} className="size-10 shrink-0 text-sm" />
      <span className={styles.body}>
        <span className={styles.nameLine}>
          <OverflowTooltip content={name}>
            <span className={styles.name}>{name}</span>
          </OverflowTooltip>
          {isSelf && <span className={styles.you}>{t("groupDetails.you")}</span>}
        </span>
        <span className={styles.caption}>
          {status === "incoming" ? t("groupDetails.roleInvitesYou", { role }) : role}
        </span>
      </span>
      {!isSelf && <FriendAction person={person} status={status} />}
    </li>
  );
}

function FriendAction({ person, status }: { person: GroupPerson; status: FriendStatus }) {
  const { t } = useCommunityTranslations();
  const sendRequest = useSendFriendRequestMutation();
  const cancelRequest = useCancelFriendRequestMutation();
  const acceptRequest = useAcceptFriendRequestMutation();
  const rejectRequest = useRejectFriendRequestMutation();

  const uid = person.member.userId;
  const sender = { uid, username: person.name, avatarUrl: person.avatarUrl };

  if (status === "friend") {
    return (
      <span className={styles.trailing}>
        <span className={styles.friend}>
          <UserCheck aria-hidden="true" />
          {t("groupDetails.isFriend")}
        </span>
      </span>
    );
  }

  if (status === "incoming") {
    return (
      <InvitationActions
        kind="respond"
        name={person.name}
        busy={acceptRequest.isPending ? "accept" : rejectRequest.isPending ? "decline" : undefined}
        onAccept={() => acceptRequest.mutate(sender)}
        onDecline={() => rejectRequest.mutate(sender)}
      />
    );
  }

  if (status === "outgoing") {
    return (
      <span className={styles.trailing}>
        <span className={styles.invited}>{t("groupDetails.invited")}</span>
        <InvitationActions
          kind="sent"
          name={person.name}
          busy={cancelRequest.isPending ? "decline" : undefined}
          onDecline={() => cancelRequest.mutate(uid)}
        />
      </span>
    );
  }

  return (
    <span className={styles.trailing}>
      <Button variant="outline" size="sm" isBusy={sendRequest.isPending} onClick={() => sendRequest.mutate(sender)}>
        <UserPlus aria-hidden="true" />
        {t("groupDetails.addFriend")}
      </Button>
    </span>
  );
}
