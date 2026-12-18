import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { renderWithProviders } from "@flaner/test-utils";
import { JoinRequestsPanel, PHONE_VISIBLE_REQUESTS } from "./JoinRequestsPanel";
import * as hooks from "../../../hooks";
import type { GroupRequest } from "../../../api/groups";

let mockIsPhone = false;

vi.mock("@flaner/shared/hooks", () => ({
  useIsMobile: () => mockIsPhone,
}));

vi.mock("../../../hooks", () => ({
  useGetGroupRequestsQuery: vi.fn(),
  useGetUsersQuery: vi.fn(),
  useAcceptJoinRequestMutation: vi.fn(),
  useRejectJoinRequestMutation: vi.fn(),
}));

vi.mock("../../../hooks/useCommunityTranslations", () => ({
  useCommunityTranslations: () => ({
    t: (key: string, params?: Record<string, unknown>) => (params ? `${key}:${Object.values(params).join("|")}` : key),
    i18n: { language: "en" },
  }),
}));

const NOW = new Date("2026-12-18T12:00:00");
const DAY = 24 * 60 * 60 * 1000;

const setRequests = (requests: GroupRequest[]) => {
  vi.mocked(hooks.useGetGroupRequestsQuery).mockReturnValue({ data: requests } as unknown as ReturnType<
    typeof hooks.useGetGroupRequestsQuery
  >);
  vi.mocked(hooks.useGetUsersQuery).mockReturnValue({
    data: requests.map((r) => ({ uid: r.userId, username: `name-${r.userId}` })),
  } as unknown as ReturnType<typeof hooks.useGetUsersQuery>);
};

const requests = (count: number): GroupRequest[] =>
  Array.from({ length: count }, (_, i) => ({ userId: `u${i}`, requestedAt: NOW.getTime() - i * DAY }));

describe("JoinRequestsPanel", () => {
  const accept = { mutate: vi.fn(), mutateAsync: vi.fn(), isPending: false, variables: undefined };
  const reject = { mutate: vi.fn(), isPending: false, variables: undefined };

  beforeEach(() => {
    vi.clearAllMocks();
    vi.useFakeTimers({ now: NOW, toFake: ["Date"] });
    mockIsPhone = false;
    accept.mutateAsync.mockResolvedValue(undefined);
    vi.mocked(hooks.useAcceptJoinRequestMutation).mockReturnValue(accept as unknown as ReturnType<typeof hooks.useAcceptJoinRequestMutation>);
    vi.mocked(hooks.useRejectJoinRequestMutation).mockReturnValue(reject as unknown as ReturnType<typeof hooks.useRejectJoinRequestMutation>);
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it("lists the requests with a red counter and when each was sent", () => {
    setRequests(requests(3));
    renderWithProviders(<JoinRequestsPanel groupId="grp-1" />);

    expect(screen.getByRole("heading", { level: 2, name: "joinRequests.title" })).toBeInTheDocument();
    expect(screen.getByLabelText("joinRequests.countLabel:3")).toHaveTextContent("3");
    expect(screen.getByText("joinRequests.waiting:3")).toBeInTheDocument();
    expect(screen.getByText("today")).toBeInTheDocument();
    expect(screen.getByText("yesterday")).toBeInTheDocument();
    expect(screen.getByText(new Date(NOW.getTime() - 2 * DAY).toLocaleDateString("en"))).toBeInTheDocument();
  });

  it("puts the newest request first", () => {
    setRequests([...requests(3)].reverse());
    renderWithProviders(<JoinRequestsPanel groupId="grp-1" />);
    expect(screen.getAllByText(/^name-u/).map((el) => el.textContent)).toEqual(["name-u0", "name-u1", "name-u2"]);
  });

  it("accepts and declines one request", async () => {
    const user = userEvent.setup();
    setRequests(requests(1));
    renderWithProviders(<JoinRequestsPanel groupId="grp-1" />);

    await user.click(screen.getByRole("button", { name: /accept/i }));
    expect(accept.mutate).toHaveBeenCalledWith({ groupId: "grp-1", userId: "u0" });
    await user.click(screen.getByRole("button", { name: /decline/i }));
    expect(reject.mutate).toHaveBeenCalledWith({ groupId: "grp-1", userId: "u0" });
  });

  it("accepts all after a confirmation, one by one", async () => {
    const user = userEvent.setup();
    setRequests(requests(2));
    accept.mutateAsync.mockRejectedValueOnce(new Error("denied"));
    renderWithProviders(<JoinRequestsPanel groupId="grp-1" />);

    await user.click(screen.getByRole("button", { name: "invitations.acceptAll" }));
    await user.click(screen.getByRole("button", { name: "joinRequests.acceptAllConfirm" }));

    // A failure does not stop the others
    expect(accept.mutateAsync).toHaveBeenCalledWith({ groupId: "grp-1", userId: "u0" });
    expect(accept.mutateAsync).toHaveBeenCalledWith({ groupId: "grp-1", userId: "u1" });
  });

  it("shows an empty state and no counter without requests", () => {
    setRequests([]);
    renderWithProviders(<JoinRequestsPanel groupId="grp-1" />);

    expect(screen.getByText("joinRequests.emptyTitle")).toBeInTheDocument();
    expect(screen.queryByLabelText(/joinRequests\.countLabel/)).not.toBeInTheDocument();
  });

  it("shows a few on a phone, then all of them", async () => {
    const user = userEvent.setup();
    mockIsPhone = true;
    setRequests(requests(5));
    renderWithProviders(<JoinRequestsPanel groupId="grp-1" />);

    expect(screen.getAllByText(/^name-u/)).toHaveLength(PHONE_VISIBLE_REQUESTS);
    await user.click(screen.getByRole("button", { name: "joinRequests.showAll:5" }));
    expect(screen.getAllByText(/^name-u/)).toHaveLength(5);
  });

  it("shows every request on desktop (the panel scrolls)", () => {
    setRequests(requests(5));
    renderWithProviders(<JoinRequestsPanel groupId="grp-1" />);
    expect(screen.getAllByText(/^name-u/)).toHaveLength(5);
    expect(screen.queryByRole("button", { name: /joinRequests\.showAll/ })).not.toBeInTheDocument();
  });
});
