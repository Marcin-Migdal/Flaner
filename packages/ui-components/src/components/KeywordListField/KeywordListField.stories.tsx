import type { Meta, StoryObj } from "@storybook/react-vite";
import { useState } from "react";
import { KeywordListField } from "./KeywordListField";

const meta = {
  title: "Inputs/KeywordListField",
  component: KeywordListField,
  args: {
    label: "Payee keywords",
    help: { label: "How payee keywords match", text: "Each keyword must start a word in the payee name." },
    emptyText: "No payee keywords",
    value: ["uber", "eats"],
    onChange: () => {},
  },
  render: function Render(args) {
    const [value, setValue] = useState(args.value);
    return <KeywordListField {...args} value={value} onChange={setValue} />;
  },
} satisfies Meta<typeof KeywordListField>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = {};
export const Empty: Story = { args: { value: [] } };
export const Error: Story = { args: { value: [], error: "Add a payee keyword." } };
export const Disabled: Story = { args: { disabled: true } };
