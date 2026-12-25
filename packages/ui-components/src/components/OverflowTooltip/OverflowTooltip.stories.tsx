import type { Meta, StoryObj } from "@storybook/react-vite";
import { OverflowTooltip } from "./OverflowTooltip";

const LONG = "A very long account name that does not fit in its column and gets cut off";

/** Shows the full text only while it is cut off (hover, keyboard focus or a tap). Wrap any truncating element. */
const meta = {
  title: "Components/OverflowTooltip",
  component: OverflowTooltip,
  args: { content: LONG, children: <span /> },
} satisfies Meta<typeof OverflowTooltip>;

export default meta;
type Story = StoryObj<typeof meta>;

export const CutOff: Story = {
  render: () => (
    <div className="w-48">
      <OverflowTooltip content={LONG}>
        <span className="block truncate">
          {LONG}
        </span>
      </OverflowTooltip>
    </div>
  ),
};

export const FitsNoTooltip: Story = {
  render: () => (
    <div className="w-48">
      <OverflowTooltip content="Short name">
        <span className="block truncate">
          Short name
        </span>
      </OverflowTooltip>
    </div>
  ),
};

/** The text itself is shorter than the full one, so it is never cut off. */
export const Shortened: Story = {
  render: () => (
    <OverflowTooltip content="-5312,48 zł" isShortened>
      <span className="font-semibold tabular-nums">-5312 zł</span>
    </OverflowTooltip>
  ),
};
