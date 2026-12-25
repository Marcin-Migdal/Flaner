import type { Meta, StoryObj } from "@storybook/react-vite";
import { useState, type ComponentProps } from "react";
import { FilterChips } from "./FilterChips";

const Controlled = ({ value: initial, ...args }: ComponentProps<typeof FilterChips>) => {
  const [value, setValue] = useState(initial);
  return <FilterChips {...args} value={value} onValueChange={setValue} />;
};

const meta = {
  title: "Components/FilterChips",
  component: FilterChips,
  render: (args) => <Controlled {...args} />,
  args: {
    label: "Show",
    options: [
      { value: "all", label: "All", count: 14 },
      { value: "invitation", label: "Invitations and requests", count: 8 },
      { value: "event", label: "Events", count: 4 },
      { value: "settlement", label: "Settlements", count: 2 },
    ],
    value: "all",
    onValueChange: () => {},
  },
} satisfies Meta<typeof FilterChips>;

export default meta;
type Story = StoryObj<typeof meta>;

export const WithCounts: Story = {};
/** The chips wrap; one longer than the whole row is clipped, its count is not */
export const Narrow: Story = {
  decorators: [
    (Story) => (
      <div className="w-44">
        <Story />
      </div>
    ),
  ],
};
export const WithoutCounts: Story = {
  args: {
    options: [
      { value: "all", label: "All" },
      { value: "pla", label: "PLA" },
      { value: "petg", label: "PETG" },
    ],
  },
};
