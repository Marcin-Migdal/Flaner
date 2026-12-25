import { useCallback, useState } from "react";

/** `turn` grows with every announcement, also when its text is the same as before */
export type Announcement = { text: string; turn: number };

/** What `LiveAnnouncer` reads out, and the function that changes it. */
export const useAnnouncement = () => {
  const [announcement, setAnnouncement] = useState<Announcement>({ text: "", turn: 0 });
  const announce = useCallback((text: string) => setAnnouncement(({ turn }) => ({ text, turn: turn + 1 })), []);
  return [announcement, announce] as const;
};
