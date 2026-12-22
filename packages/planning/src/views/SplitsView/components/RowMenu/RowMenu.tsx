import {
  Button,
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuTrigger,
} from "@flaner/ui-components";
import { EllipsisVertical } from "lucide-react";
import type { ReactNode } from "react";
import { rowMenuStyles as styles } from "./RowMenu.styles";

export type RowMenuProps = {
  /** The button's accessible name. */
  label: string;
  /** What the row is about, in full, on top of the menu. */
  title: string;
  /** `DropdownMenuItem`s. */
  children: ReactNode;
};

/** A row's "⋮" menu. In a narrow panel (a phone) the row itself opens it; the row has to be `relative`. */
export const RowMenu = ({ label, title, children }: RowMenuProps) => (
  <DropdownMenu>
    <DropdownMenuTrigger asChild>
      <Button type="button" variant="ghost" size="icon" className={styles.trigger} aria-label={label}>
        <EllipsisVertical aria-hidden="true" className={styles.icon} />
      </Button>
    </DropdownMenuTrigger>
    <DropdownMenuContent align="end">
      <p className={styles.label}>{title}</p>
      {children}
    </DropdownMenuContent>
  </DropdownMenu>
);
