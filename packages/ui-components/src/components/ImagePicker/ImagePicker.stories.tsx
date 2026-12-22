import type { Meta, StoryObj } from "@storybook/react-vite";
import { ImagePicker } from "./ImagePicker";

const PHOTO =
  "data:image/svg+xml," +
  encodeURIComponent(
    '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64"><rect width="64" height="64" fill="skyblue"/><circle cx="45" cy="19" r="7" fill="gold"/><path d="M0 50 22 26l14 14 10-8 18 18v14H0z" fill="seagreen"/></svg>'
  );

const meta = {
  title: "Inputs/ImagePicker",
  component: ImagePicker,
  args: { label: "Group avatar", description: "JPG, PNG, GIF or WEBP" },
  render: (args) => (
    <div className="max-w-sm">
      <ImagePicker {...args} />
    </div>
  ),
} satisfies Meta<typeof ImagePicker>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Empty: Story = {};
export const WithCrop: Story = { args: { enableCrop: true, cropShape: "round" } };
/** One compact row for phones: the caller passes what the tile shows without a photo. */
export const Row: Story = {
  args: {
    variant: "row",
    label: "Group photo",
    description: "JPG, PNG or WEBP, up to 1 MB",
    fallback: "WY",
    cropShape: "round",
  },
};
export const RowWithPhoto: Story = { args: { ...Row.args, value: PHOTO } };
export const RowError: Story = { args: { ...Row.args, error: "File is too large (maximum 1.0 MB)." } };
/** A person's own photo: round avatar, the caller's text beside it, crop and delete next to the button. */
export const Profile: Story = {
  args: {
    variant: "profile",
    label: "Profile picture",
    description: undefined,
    fallback: "MA",
    cropShape: "round",
    children: (
      <>
        <p className="truncate font-semibold">marta</p>
        <p className="truncate text-sm text-muted-foreground">marta@example.com</p>
      </>
    ),
  },
  render: (args) => (
    <div className="max-w-lg">
      <ImagePicker {...args} />
    </div>
  ),
};
export const ProfileWithPhoto: Story = { ...Profile, args: { ...Profile.args, value: PHOTO } };
export const Error: Story = { args: { error: "File is too large (maximum 5.0 MB)." } };
