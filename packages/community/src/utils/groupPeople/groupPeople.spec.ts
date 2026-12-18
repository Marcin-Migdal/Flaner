import { describe, expect, it } from "vitest";
import type { GroupMember } from "../../api/groups";
import { filterGroupPeople, toGroupPeople } from "./groupPeople";

const members: GroupMember[] = [
  { userId: "u-member-b", role: "member", joinedAt: 1 },
  { userId: "u-owner", role: "owner", joinedAt: 2 },
  { userId: "u-member-a", role: "member", joinedAt: 3 },
  { userId: "u-mod", role: "moderator", joinedAt: 4 },
  { userId: "u-unknown", role: "admin", joinedAt: 5 },
];

const profiles = [
  { uid: "u-member-b", username: "bob", avatarUrl: "https://img/bob.png" },
  { uid: "u-owner", username: "zoe" },
  { uid: "u-member-a", username: "Ann" },
  { uid: "u-mod", username: "mike" },
];

describe("toGroupPeople", () => {
  it("orders by role, highest first, then by name", () => {
    const people = toGroupPeople(members, profiles);
    expect(people.map((p) => p.name)).toEqual(["zoe", "u-unknown", "mike", "Ann", "bob"]);
  });

  it("falls back to the uid while the profile is missing and keeps the avatar", () => {
    const people = toGroupPeople(members, profiles);
    expect(people.find((p) => p.member.userId === "u-unknown")?.name).toBe("u-unknown");
    expect(people.find((p) => p.name === "bob")?.avatarUrl).toBe("https://img/bob.png");
  });

  it("works without profiles", () => {
    expect(toGroupPeople(members).map((p) => p.name)[0]).toBe("u-owner");
  });
});

describe("filterGroupPeople", () => {
  const people = toGroupPeople(members, profiles);

  it("matches part of the name, ignoring case and spaces", () => {
    expect(filterGroupPeople(people, "  AN ").map((p) => p.name)).toEqual(["Ann"]);
  });

  it("returns everyone for an empty query", () => {
    expect(filterGroupPeople(people, " ")).toHaveLength(5);
  });
});
