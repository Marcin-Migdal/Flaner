import React from "react";
import { EllipsisVertical, Plus } from "lucide-react";
import {
  Button,
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuTrigger,
  ListItem,
  OverflowTooltip,
} from "@flaner/ui-components";
import { filamentRowStyles as styles } from "./FilamentRow.styles";
import { useToolsTranslations } from "../../hooks";

type FilamentRowProps = {
  colorHex: string;
  name: string;
  meta: string;
  /** End of the meta line that a phone has no room for. */
  metaExtra?: string;
  /** What the add button and the menu are about, for their accessible names. */
  subject: string;
  addLabel: string;
  addShortLabel: string;
  onAdd: () => void;
  /** `DropdownMenuItem`s. */
  menu: React.ReactNode;
};

/** One row of a spool or template list: the colour, the name, a button that adds a spool and a menu. */
export const FilamentRow: React.FC<FilamentRowProps> = ({
  colorHex,
  name,
  meta,
  metaExtra,
  subject,
  addLabel,
  addShortLabel,
  onAdd,
  menu,
}) => {
  const { t } = useToolsTranslations();

  return (
    <li>
      <ListItem
        variant="plain"
        className={styles.root}
        leading={<div className={styles.swatch} style={{ backgroundColor: colorHex }} />}
        title={
          <OverflowTooltip content={name}>
            <span className={styles.text}>{name}</span>
          </OverflowTooltip>
        }
        description={
          <OverflowTooltip content={metaExtra ? `${meta} · ${metaExtra}` : meta}>
            <span className={styles.text}>
              {meta}
              {metaExtra && <span className={styles.metaExtra}> · {metaExtra}</span>}
            </span>
          </OverflowTooltip>
        }
        trailing={
          <div className={styles.actions}>
            <Button variant="outline" size="lg" onClick={onAdd} aria-label={`${addLabel}: ${subject}`}>
              <Plus />
              <span className={styles.wideLabel}>{addLabel}</span>
              <span className={styles.shortLabel}>{addShortLabel}</span>
            </Button>
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <Button variant="ghost" size="icon-lg" aria-label={t("spooler.common.moreOptions", { name: subject })}>
                  <EllipsisVertical />
                </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end" className={styles.menu}>
                {menu}
              </DropdownMenuContent>
            </DropdownMenu>
          </div>
        }
      />
    </li>
  );
};

export default FilamentRow;
