import type { Meta, StoryObj } from "@storybook/react-vite";
import { Button } from "./button";
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle, SheetTrigger } from "./sheet";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "./tabs";

/** Browsing or managing a collection / secondary context (members, invitations, mobile filters). The corner close button is named from `ui:close` (switch the locale in the toolbar); `closeLabel` overrides it. */
const meta = {
  title: "Primitives/Sheet",
  component: Sheet,
} satisfies Meta<typeof Sheet>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = {
  render: () => (
    <Sheet>
      <SheetTrigger asChild>
        <Button variant="outline">Invitations</Button>
      </SheetTrigger>
      <SheetContent>
        <SheetHeader>
          <SheetTitle>Invitations</SheetTitle>
          <SheetDescription>People who want to join your groups.</SheetDescription>
        </SheetHeader>
      </SheetContent>
    </Sheet>
  ),
};

/** Phone: at least 60% of the screen, even with little content. */
export const BottomSheet: Story = {
  render: () => (
    <Sheet>
      <SheetTrigger asChild>
        <Button variant="outline">Open</Button>
      </SheetTrigger>
      <SheetContent side="bottom">
        <SheetHeader>
          <SheetTitle>People</SheetTitle>
          <SheetDescription>Only one person so far.</SheetDescription>
        </SheetHeader>
      </SheetContent>
    </Sheet>
  ),
};

/** Phone: a sheet with tabs keeps one height, whatever the tab holds. */
export const BottomSheetWithTabs: Story = {
  render: () => (
    <Sheet>
      <SheetTrigger asChild>
        <Button variant="outline">Open</Button>
      </SheetTrigger>
      <SheetContent side="bottom">
        <SheetHeader>
          <SheetTitle>Manage group</SheetTitle>
          <SheetDescription>Switch the tabs: the height stays.</SheetDescription>
        </SheetHeader>
        <Tabs defaultValue="short" className="min-h-0 flex-1 px-4">
          <TabsList>
            <TabsTrigger value="short">Short</TabsTrigger>
            <TabsTrigger value="long">Long</TabsTrigger>
          </TabsList>
          <TabsContent value="short">One line</TabsContent>
          <TabsContent value="long" className="overflow-y-auto">
            {Array.from({ length: 40 }, (_, index) => (
              <p key={index}>Person {index + 1}</p>
            ))}
          </TabsContent>
        </Tabs>
      </SheetContent>
    </Sheet>
  ),
};

export const CustomCloseLabel: Story = {
  render: () => (
    <Sheet>
      <SheetTrigger asChild>
        <Button variant="outline">Open</Button>
      </SheetTrigger>
      <SheetContent closeLabel="Dismiss">
        <SheetHeader>
          <SheetTitle>Custom close label</SheetTitle>
          <SheetDescription>The corner button is announced as &ldquo;Dismiss&rdquo;.</SheetDescription>
        </SheetHeader>
      </SheetContent>
    </Sheet>
  ),
};
