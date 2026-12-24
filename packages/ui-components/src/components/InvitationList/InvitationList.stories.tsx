import type { Meta, StoryObj } from "@storybook/react-vite";
import { CalendarCheck, Inbox, PiggyBank, Users } from "lucide-react";
import { Avatar } from "../Avatar";
import { EmptyState } from "../EmptyState";
import { TooltipProvider } from "../ui/tooltip";
import { InvitationList, InvitationRow } from "./InvitationList";

/**
 * Every invitation and request in Flaner uses this list: a strip with what is waiting and "Accept all" (from two
 * rows, after a confirmation), then rows with ✕ and ✓. Sent rows only cancel; review rows open the details first.
 */
const meta = {
  title: "Components/InvitationList",
  component: InvitationList,
  args: { label: "Received · 3", count: 3, children: null },
  decorators: [(Story) => <div className="max-w-md">{Story()}</div>],
} satisfies Meta<typeof InvitationList>;

export default meta;
type Story = StoryObj<typeof meta>;

const noop = () => undefined;
const person = (name: string) => <Avatar name={name} className="size-10" />;
const tile = (icon: React.ReactNode) => (
  <span className="flex size-10 items-center justify-center rounded-xl bg-brand-subtle text-brand-text [&_svg]:size-5">{icon}</span>
);
const acceptAll = (count: number) => ({
  onConfirm: noop,
  title: `Accept ${count} people?`,
  description: "Everyone on the list becomes your friend and gets a notification.",
  confirmLabel: "Yes, accept",
});

export const FriendsReceivedAndSent: Story = {
  render: () => (
    <div className="flex flex-col gap-4">
      <InvitationList label="Received · 3" count={3} acceptAll={acceptAll(3)}>
        <InvitationRow kind="respond" name="kasia_m" meta="today" leading={person("kasia_m")} onAccept={noop} onDecline={noop} />
        <InvitationRow
          kind="respond"
          name="konstanty.brzeczyszczykiewicz.z.chrzaszczyrzewoszyc"
          meta="yesterday"
          leading={person("konstanty")}
          onAccept={noop}
          onDecline={noop}
        />
        <InvitationRow kind="respond" name="magda" meta="14.12.2026" leading={person("magda")} onAccept={noop} onDecline={noop} />
      </InvitationList>
      <InvitationList label="Sent · 2" count={2}>
        <InvitationRow kind="sent" name="piotr.wisniewski" meta="sent yesterday" leading={person("piotr")} onDecline={noop} />
        <InvitationRow kind="sent" name="zuza" meta="sent 10.12.2026" leading={person("zuza")} onDecline={noop} />
      </InvitationList>
    </div>
  ),
};

export const Groups: Story = {
  render: () => (
    <InvitationList label="Received · 2" count={2} acceptAll={acceptAll(2)}>
      <InvitationRow kind="respond" name="Trip to Bieszczady" meta="from anna.nowak · today" leading={tile(<Users />)} onAccept={noop} onDecline={noop} />
      <InvitationRow kind="respond" name="Board games" meta="from tomek · 12.12.2026" leading={tile(<Users />)} onAccept={noop} onDecline={noop} />
    </InvitationList>
  ),
};

export const BudgetReviewFirst: Story = {
  render: () => (
    <InvitationList label="Received · 1" count={1}>
      <InvitationRow kind="review" name="Shared flat" meta="from ola · yesterday" leading={tile(<PiggyBank />)} onReview={noop} />
    </InvitationList>
  ),
};

export const BusyAndLongNames: Story = {
  render: () => (
    <InvitationList label="4 people waiting" count={4} acceptAll={acceptAll(4)}>
      <InvitationRow kind="respond" name="tomek.zielinski" meta="accepting…" leading={person("tomek")} busy="accept" onAccept={noop} onDecline={noop} />
      <InvitationRow kind="respond" name="magda" meta="declining…" leading={person("magda")} busy="decline" onAccept={noop} onDecline={noop} />
      <InvitationRow
        kind="respond"
        name="maksymilian.wojciechowski.z.bardzo.dlugim.nickiem"
        meta="a moment ago, with a meta line that is far too long to fit"
        leading={person("maksymilian")}
        onAccept={noop}
        onDecline={noop}
      />
      <InvitationRow kind="respond" name="ada" meta="11.12.2026" leading={person("ada")} onAccept={noop} onDecline={noop} />
    </InvitationList>
  ),
};

export const OneAndEmpty: Story = {
  render: () => (
    <div className="flex flex-col gap-4">
      <InvitationList label="1 person waiting" count={1} acceptAll={acceptAll(1)}>
        <InvitationRow kind="respond" name="tomek.zielinski" meta="yesterday" leading={person("tomek")} onAccept={noop} onDecline={noop} />
      </InvitationList>
      <InvitationList
        label="0 people waiting"
        count={0}
        empty={<EmptyState icon={<Inbox />} title="No requests" description="When someone asks to join, you will see it here." />}
      >
        {null}
      </InvitationList>
    </div>
  ),
};

const widgetRows = (layout: "compact" | "stacked") => (
  <TooltipProvider>
    <ul className="divide-y">
      <InvitationRow
        layout={layout}
        kind="review"
        reviewLabel="Vote"
        name="A bicycle trip around the whole of Lake Solina"
        meta="20 hours left"
        leading={<span className="flex size-8 items-center justify-center rounded-lg bg-brand-subtle text-brand-text [&_svg]:size-4"><CalendarCheck /></span>}
        link={<a href="#details">Details</a>}
        onReview={noop}
      />
      <InvitationRow
        layout={layout}
        kind="respond"
        name="kasia_m"
        meta="Wants to be your friend"
        leading={<Avatar name="kasia_m" className="size-8" />}
        link={<a href="#details">Details</a>}
        onAccept={noop}
        onDecline={noop}
      />
      <InvitationRow
        layout={layout}
        kind="respond"
        name="maksymilian.wojciechowski-nowak pays back"
        amount="12,480.50 zł"
        meta="Shared flat in the Old Town"
        leading={<Avatar name="maksymilian" className="size-8" />}
        link={<a href="#details">Details</a>}
        onAccept={noop}
        onDecline={noop}
      />
    </ul>
  </TooltipProvider>
);

/** Rows of a dashboard widget: no strip, a link to the details, a sum that is never clipped; under 300 px the actions go below */
export const InAWidget: Story = {
  render: () => (
    <div className="flex flex-wrap gap-4">
      <div className="w-80 rounded-2xl border bg-card px-4 py-2">{widgetRows("compact")}</div>
      <div className="w-44 rounded-2xl border bg-card px-4 py-2">{widgetRows("stacked")}</div>
    </div>
  ),
};

const MANY = Array.from({ length: 14 }, (_, index) => `person.${index + 1}`);

export const LongListScrolls: Story = {
  render: () => (
    <InvitationList label={`${MANY.length} people waiting`} count={MANY.length} acceptAll={acceptAll(MANY.length)} className="max-h-96">
      {MANY.map((name) => (
        <InvitationRow key={name} kind="respond" name={name} meta="today" leading={person(name)} onAccept={noop} onDecline={noop} />
      ))}
    </InvitationList>
  ),
};
