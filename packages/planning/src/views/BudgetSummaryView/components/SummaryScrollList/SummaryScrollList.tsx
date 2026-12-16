import { cn } from "@flaner/shared/utils";
import { useCallback, useState, type ComponentProps } from "react";
import { summaryScrollListStyles as styles } from "./SummaryScrollList.styles";

export type SummaryScrollListProps = Omit<ComponentProps<"ul">, "ref" | "tabIndex">;

/** A Summary card's list (limits, recurring): on desktop a long one scrolls inside the card, also with the keyboard. */
export const SummaryScrollList = ({ className, ...props }: SummaryScrollListProps) => {
  const [isScrollable, setIsScrollable] = useState(false);
  const listRef = useCallback((list: HTMLUListElement | null) => {
    if (!list) return;
    const observer = new ResizeObserver(() => setIsScrollable(list.scrollHeight > list.clientHeight));
    observer.observe(list);
    return () => observer.disconnect();
  }, []);

  return (
    <ul
      ref={listRef}
      className={cn(styles.root, className)}
      // Not every browser lets the keyboard into a scroll area by itself
      // eslint-disable-next-line jsx-a11y/no-noninteractive-tabindex
      tabIndex={isScrollable ? 0 : undefined}
      {...props}
    />
  );
};
