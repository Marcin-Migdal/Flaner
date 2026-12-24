import type { QuickActionFormProps } from "@flaner/shared/types";
import { EventModal } from "../EventModal";

/** The quick action "Add an event" on Start (loaded by core through the `./AddEventForm` expose). */
export const AddEventForm = ({ open = false, onOpenChange }: QuickActionFormProps) => (
  <EventModal isOpen={open} onOpenChange={onOpenChange} />
);

export default AddEventForm;
