import type { WidgetHeaderAction } from "@flaner/shared/types";
import { Button, DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@flaner/ui-components";
import { EllipsisVertical } from "lucide-react";
import { useTranslation } from "react-i18next";
import { widgetMenuStyles as styles } from "./WidgetMenu.styles";

type WidgetMenuProps = {
  /** The widget's name */
  name: string;
  entries: WidgetHeaderAction[];
};

/** The ⋮ menu outside edit mode: the widget's own entries. */
export const WidgetMenu = ({ name, entries }: WidgetMenuProps) => {
  const { t } = useTranslation("common");
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button variant="ghost" size="icon" className={styles.trigger} aria-label={t("start.edit.menu", { name })}>
          <EllipsisVertical />
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className={styles.content}>
        {entries.map(({ label, icon, onSelect }) => (
          <DropdownMenuItem key={label} onSelect={onSelect}>
            {icon}
            {label}
          </DropdownMenuItem>
        ))}
      </DropdownMenuContent>
    </DropdownMenu>
  );
};
