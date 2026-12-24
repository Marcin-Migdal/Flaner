import type { WidgetHeader, WidgetProps } from "@flaner/shared/types";
import { cn } from "@flaner/shared/utils";
import { Button, buttonVariants, Card, OverflowTooltip } from "@flaner/ui-components";
import { useId, useState, type CSSProperties, type ReactNode } from "react";
import { useTranslation } from "react-i18next";
import { Link } from "react-router";
import type { WidgetEntry } from "../../../../widgetRegistry";
import { WidgetBody } from "../WidgetBody";
import { WidgetMenu } from "../WidgetMenu";
import { widgetFrameStyles as styles } from "./WidgetFrame.styles";

type WidgetFrameProps = Required<Pick<WidgetProps, "size" | "rows" | "contentHeight">> & {
  widget: WidgetEntry;
  /** One column of the phone grid: too narrow for the widget's own button, which goes into the menu */
  isOneColumnPhone: boolean;
  /** Its cell in the grid */
  style: CSSProperties;
  /** Edit mode: the header keeps only this menu, the content fades and nothing in it works */
  editMenu?: ReactNode;
};

/** What Start draws around every widget: the header and a box of a fixed size for the content. */
export const WidgetFrame = ({ widget, size, rows, contentHeight, isOneColumnPhone, style, editMenu }: WidgetFrameProps) => {
  const isEditing = !!editMenu;
  const { t } = useTranslation("common");
  const titleId = useId();
  const [header, setHeader] = useState<WidgetHeader>({});
  const { Icon } = widget;
  const name = t(widget.nameKey);
  const { button, menu = [] } = header;
  const entries = isOneColumnPhone && button ? [{ ...button, icon: button.menuIcon ?? button.icon }, ...menu] : menu;

  return (
    <Card role="region" aria-labelledby={titleId} padding="none" className={styles.root} style={style}>
      <header className={styles.header}>
        <span aria-hidden="true" className={styles.icon}>
          <Icon />
        </span>
        <h2 id={titleId} className={styles.title}>
          <OverflowTooltip content={name}>
            {isEditing ? (
              <span className={styles.titleEditing}>{name}</span>
            ) : (
              <Link to={widget.path} className={styles.titleLink}>
                <span className={styles.titleText}>{name}</span>
              </Link>
            )}
          </OverflowTooltip>
        </h2>
        {!isEditing && header.allCount !== undefined && (
          <Link to={widget.path} className={buttonVariants({ variant: "ghost", size: "sm", className: styles.all })}>
            {t("start.allCount", { count: header.allCount })}
          </Link>
        )}
        {!isEditing && button && !isOneColumnPhone && (
          <Button variant="ghost" size="icon" className={styles.button} aria-label={button.label} onClick={button.onSelect}>
            {button.icon}
          </Button>
        )}
        {!isEditing && entries.length > 0 && <WidgetMenu name={name} entries={entries} />}
        {editMenu}
      </header>
      <div inert={isEditing} className={cn(styles.content, isEditing && styles.contentEditing)}>
        <WidgetBody widget={widget} size={size} rows={rows} contentHeight={contentHeight} onHeaderChange={setHeader} />
      </div>
    </Card>
  );
};
