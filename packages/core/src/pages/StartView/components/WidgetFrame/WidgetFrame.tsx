import type { WidgetHeader, WidgetProps } from "@flaner/shared/types";
import { cn } from "@flaner/shared/utils";
import { Badge, buttonVariants, Card, OverflowTooltip } from "@flaner/ui-components";
import { useId, useState, type CSSProperties, type ReactNode } from "react";
import { useTranslation } from "react-i18next";
import { Link } from "react-router";
import type { WidgetEntry } from "../../../../widgetRegistry";
import { WidgetBody } from "../WidgetBody";
import { widgetFrameStyles as styles } from "./WidgetFrame.styles";

type WidgetFrameProps = Required<Pick<WidgetProps, "size" | "rows" | "contentHeight">> & {
  widget: WidgetEntry;
  /** Its cell in the grid */
  style: CSSProperties;
  /** Edit mode: the header keeps only this menu, the content fades and nothing in it works */
  editMenu?: ReactNode;
};

/** What Start draws around every widget: the header and a box of a fixed size for the content. */
export const WidgetFrame = ({ widget, size, rows, contentHeight, style, editMenu }: WidgetFrameProps) => {
  const isEditing = !!editMenu;
  const { t } = useTranslation("common");
  const titleId = useId();
  const [header, setHeader] = useState<WidgetHeader>({});
  const { Icon } = widget;
  const name = t(widget.nameKey);
  const count = isEditing ? undefined : header.count;

  return (
    <Card
      role="region"
      aria-labelledby={titleId}
      data-widget={widget.id}
      // A widget just added takes the focus
      tabIndex={isEditing ? -1 : undefined}
      padding="none"
      className={styles.root}
      style={style}
    >
      <header className={styles.header}>
        <span aria-hidden="true" className={cn(styles.icon, count !== undefined && styles.iconWithCount)}>
          <Icon />
        </span>
        <h2 id={titleId} className={cn(styles.title, count === undefined && styles.titleAlone)}>
          <OverflowTooltip content={name}>
            {isEditing || !widget.path ? (
              <span className={styles.titlePlain}>{name}</span>
            ) : (
              <Link to={widget.path} className={styles.titleLink}>
                <span className={styles.titleText}>{name}</span>
              </Link>
            )}
          </OverflowTooltip>
        </h2>
        {count !== undefined && (
          <Badge shape="count" variant="solid-danger" className={styles.count} aria-label={t("start.waitingCount", { count })}>
            {count > 99 ? "99+" : count}
          </Badge>
        )}
        {!isEditing && widget.path && header.allCount !== undefined && (
          <Link to={widget.path} className={buttonVariants({ variant: "ghost", size: "sm", className: styles.all })}>
            {t("start.allCount", { count: header.allCount })}
          </Link>
        )}
        {editMenu}
      </header>
      <div inert={isEditing} className={cn(styles.content, isEditing && styles.contentEditing)}>
        <WidgetBody widget={widget} size={size} rows={rows} contentHeight={contentHeight} onHeaderChange={setHeader} />
      </div>
    </Card>
  );
};
