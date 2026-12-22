import React from "react";
import { EllipsisVertical } from "lucide-react";
import { Button, DropdownMenu, DropdownMenuContent, DropdownMenuTrigger } from "@flaner/ui-components";
import { useToolsTranslations } from "../../hooks";
import { moreMenuStyles as styles } from "./MoreMenu.styles";

type MoreMenuProps = {
  /** What the menu is about, for its accessible name. */
  subject: string;
  /** `DropdownMenuItem`s. */
  children: React.ReactNode;
};

/** The ⋮ button of a card or a row with its menu. */
export const MoreMenu: React.FC<MoreMenuProps> = ({ subject, children }) => {
  const { t } = useToolsTranslations();

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button variant="ghost" size="icon-lg" aria-label={t("spooler.common.moreOptions", { name: subject })}>
          <EllipsisVertical />
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className={styles.content}>
        {children}
      </DropdownMenuContent>
    </DropdownMenu>
  );
};

export default MoreMenu;
