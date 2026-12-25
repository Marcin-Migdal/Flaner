type MoveOptions = {
  id: string;
  /** The new position among the shown ones, from 0 */
  to: number;
  isShown: (id: string) => boolean;
};

/** Moves one of the shown ids. The hidden ones (unknown to this version) keep their places in the list. */
export const moveShown = (ids: string[], { id, to, isShown }: MoveOptions) => {
  const shown = ids.filter((other) => other !== id && isShown(other));
  shown.splice(to, 0, id);
  return ids.map((other) => (isShown(other) ? (shown.shift() ?? other) : other));
};
