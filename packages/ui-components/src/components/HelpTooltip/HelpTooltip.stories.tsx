import type { Meta, StoryObj } from "@storybook/react-vite";
import { HelpTooltip } from "./HelpTooltip";

const meta = {
  title: "Components/HelpTooltip",
  component: HelpTooltip,
  args: {
    label: "How matching by account number works",
    text: "Every transaction from this account matches.",
  },
} satisfies Meta<typeof HelpTooltip>;

export default meta;
type Story = StoryObj<typeof meta>;

export const BesideLabel: Story = {
  render: (args) => (
    <div className="flex items-center gap-0.5">
      <span className="text-sm font-medium">Match by account number</span>
      <HelpTooltip {...args} />
    </div>
  ),
};
