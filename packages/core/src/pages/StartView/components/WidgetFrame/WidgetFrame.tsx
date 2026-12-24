import type { WidgetHeader, WidgetProps } from "@flaner/shared/types";
import { cn } from "@flaner/shared/utils";
import { buttonVariants, Card, OverflowTooltip } from "@flaner/ui-components";
import { useId, useState, type CSSProperties, type ReactNode } from "react";
import { useTranslation } from "react-i18next";
import { Link } from "react-router";
import type { StretchCorner } from "../../../../utils/arrangement";
import type { WidgetEntry } from "../../../../widgetRegistry";
import { WidgetBody } from "../WidgetBody";
import { widgetFrameStyles as styles } from "./WidgetFrame.styles";

type WidgetFrameProps = Required<Pick<WidgetProps, "size" | "rows" | "contentHeight">> & {
  widget: WidgetEntry;
  /** Its cell in the grid */
  style: CSSProperties;
  /** Edit mode: the header keeps only this menu, the content fades and nothing in it works */
  editMenu?: ReactNode;
  /** The bottom corner that stretches the widget; missing while it cannot be dragged */
  stretchCorner?: StretchCorner;
  /** The user is moving or stretching it */
  isLifted?: boolean;
};

/** What Start draws around every widget: the header and a box of a fixed size for the content. */
export const WidgetFrame = ({ widget, size, rows, contentHeight, style, editMenu, stretchCorner, isLifted }: WidgetFrameProps) => {
  const isEditing = !!editMenu;
  const { t } = useTranslation("common");
  const titleId = useId();
  const [header, setHeader] = useState<WidgetHeader>({});
  const { Icon } = widget;
  const name = t(widget.nameKey);

  return (
    <Card
      role="region"
      aria-labelledby={titleId}
      data-widget-id={widget.id}
      padding="none"
      className={cn(styles.root, stretchCorner && styles.draggable, isLifted && styles.lifted)}
      style={style}
    >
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
        {editMenu}
      </header>
      <div inert={isEditing} className={cn(styles.content, isEditing && styles.contentEditing)}>
        <WidgetBody widget={widget} size={size} rows={rows} contentHeight={contentHeight} onHeaderChange={setHeader} />
      </div>
      {/* For the mouse and a finger only: the menu changes the size without dragging */}
      {stretchCorner && <span aria-hidden="true" data-stretch className={cn(styles.corner, styles.corners[stretchCorner])} />}
    </Card>
  );
};
