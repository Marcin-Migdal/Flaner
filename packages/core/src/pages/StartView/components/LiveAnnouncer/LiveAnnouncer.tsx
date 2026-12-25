import type { Announcement } from "./useAnnouncement";

/**
 * Reads the announcement out to a screen reader; nothing shows on the page. The text goes to two places by turns,
 * because one that has not changed would not be read again. Must be on the page before the first announcement.
 */
export const LiveAnnouncer = ({ announcement: { text, turn } }: { announcement: Announcement }) => (
  <div className="sr-only">
    {[0, 1].map((place) => (
      <p key={place} aria-live="assertive" aria-atomic="true">
        {turn % 2 === place ? text : ""}
      </p>
    ))}
  </div>
);
