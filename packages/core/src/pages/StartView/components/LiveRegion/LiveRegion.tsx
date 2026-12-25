/** `id` differs for every announcement, so the same text can be read twice */
export type Announcement = { id: number; text: string };

/**
 * Tells a screen reader what has just happened. Rendered all the time, because a region that appears together with its
 * text is not read. `aria-live` and not just a role: an open menu hides the page around it, except for such elements.
 */
export const LiveRegion = ({ announcement }: { announcement?: Announcement }) => (
  <div aria-live="polite" className="sr-only">
    {announcement && <p key={announcement.id}>{announcement.text}</p>}
  </div>
);
