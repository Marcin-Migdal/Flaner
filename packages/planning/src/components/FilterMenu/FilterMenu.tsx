import { cn } from "@flaner/shared/utils";
import { Button, DropdownMenu, DropdownMenuContent, DropdownMenuTrigger } from "@flaner/ui-components";
import { ChevronDown } from "lucide-react";
import type { ReactNode } from "react";
import { filterMenuStyles as styles } from "./FilterMenu.styles";

export type FilterMenuProps = {
  icon: ReactNode;
  label: string;
  count: number;
  /** Inside a dialog (the phone's Filters): as wide as a field, and modal, so its list scrolls over the locked page. */
  inDialog?: boolean;
  children: ReactNode;
};

/** A filter button showing its icon and current value ("All accounts", "Type: Relevant"); `count` = active choices. */
export const FilterMenu = ({ icon, label, count, inDialog = false, children }: FilterMenuProps) => (
  // Not modal: a modal menu restyles the whole page (body pointer-events), slow behind a long list (a dialog has done it already)
  <DropdownMenu modal={inDialog}>
    <DropdownMenuTrigger asChild>
      <Button type="button" variant="outline" size="lg" className={cn(count > 0 && styles.activeTrigger, inDialog && styles.field)}>
        {icon}
        {label}
        {count > 0 && <span className={styles.count}>{count}</span>}
        <ChevronDown aria-hidden="true" className={cn(inDialog && styles.fieldChevron)} />
      </Button>
    </DropdownMenuTrigger>
    <DropdownMenuContent align="start" className={cn(styles.menu, inDialog && styles.fieldMenu)}>
      {children}
    </DropdownMenuContent>
  </DropdownMenu>
);

/** Keeps a multi-select menu open while items are toggled. */
export const keepOpen = (event: Event) => event.preventDefault();

export const toggleId = (ids: string[], id: string) => (ids.includes(id) ? ids.filter((value) => value !== id) : [...ids, id]);

/** One pick shows its name; none shows "All …"; several show the plain label (the button shows their count). */
export const pickedLabel = (ids: string[], nameOf: (id: string) => string | undefined, all: string, several: string) =>
  ids.length === 0 ? all : ids.length === 1 ? (nameOf(ids[0]) ?? several) : several;
