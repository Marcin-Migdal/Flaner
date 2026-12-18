import type { UserProfile } from "@flaner/shared/types";
import { GROUP_ROLE_PRIORITY, type GroupMember } from "../../api/groups";

type PersonProfile = Pick<UserProfile, "uid" | "username"> & Partial<Pick<UserProfile, "avatarUrl">>;

export type GroupPerson = {
  member: GroupMember;
  /** The username, or the uid while the profile is missing */
  name: string;
  avatarUrl?: string;
};

/** Members with their profiles, highest role first, then by name. */
export const toGroupPeople = (members: GroupMember[], profiles: PersonProfile[] = []): GroupPerson[] =>
  members
    .map((member) => {
      const profile = profiles.find((p) => p.uid === member.userId);
      return { member, name: profile?.username || member.userId, avatarUrl: profile?.avatarUrl };
    })
    .sort(
      (a, b) =>
        GROUP_ROLE_PRIORITY[b.member.role] - GROUP_ROLE_PRIORITY[a.member.role] || a.name.localeCompare(b.name),
    );

/** People whose name contains the query, ignoring case and surrounding spaces. */
export const filterGroupPeople = (people: GroupPerson[], query: string): GroupPerson[] => {
  const needle = query.trim().toLowerCase();
  return needle ? people.filter((person) => person.name.toLowerCase().includes(needle)) : people;
};
