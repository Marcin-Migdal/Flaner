import type { WidgetHeader, WidgetProps } from "@flaner/shared/types";
import { cn } from "@flaner/shared/utils";
import { Button, buttonVariants, Card, OverflowTooltip } from "@flaner/ui-components";
import { useId, useRef, useState, type ComponentProps, type CSSProperties, type ReactNode } from "react";
import { useTranslation } from "react-i18next";
import { Link } from "react-router";
import type { StretchCorner } from "../../../../utils/arrangement";
import type { WidgetEntry } from "../../../../widgetRegistry";
import { WaitingCount } from "../WaitingCount";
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
  /** The bottom corner that stretches the widget; missing while it cannot be dragged */
  stretchCorner?: StretchCorner;
  /** The user is moving or stretching it */
  isLifted?: boolean;
  /** Edit mode: what the keys do with the widget while it has the focus */
  keyboard?: Pick<ComponentProps<"div">, "onKeyDown" | "onBlur" | "aria-describedby">;
  /** The arrows over a widget that is moved without dragging */
  movePad?: ReactNode;
};

/** What Start draws around every widget: the header and a box of a fixed size for the content. */
export const WidgetFrame = ({
  widget,
  size,
  rows,
  contentHeight,
  isOneColumnPhone,
  style,
  editMenu,
  stretchCorner,
  isLifted,
  keyboard,
  movePad,
}: WidgetFrameProps) => {
  const isEditing = !!editMenu;
  const { t } = useTranslation("common");
  const titleId = useId();
  const [header, setHeader] = useState<WidgetHeader>({});
  const { Icon } = widget;
  const name = t(widget.nameKey);
  const count = isEditing ? undefined : header.count;
  const { button, menu = [], onOpenAll } = header;
  const titleRef = useRef<HTMLHeadingElement>(null);
  const openAll = () => {
    // The window gives the focus back to what had it when it opened, and "All (N)" may be gone by then
    titleRef.current?.querySelector("button")?.focus();
    onOpenAll?.();
  };
  const entries = isOneColumnPhone && button ? [{ ...button, icon: button.menuIcon ?? button.icon }, ...menu] : menu;

  const renderTitle = () => {
    if (!isEditing && onOpenAll) {
      return (
        <button type="button" className={styles.titleLink} onClick={openAll}>
          <span className={styles.titleText}>{name}</span>
        </button>
      );
    }
    if (isEditing || !widget.path) return <span className={styles.titlePlain}>{name}</span>;
    return (
      <Link to={widget.path} className={styles.titleLink}>
        <span className={styles.titleText}>{name}</span>
      </Link>
    );
  };

  const renderAll = () => {
    if (isEditing || header.allCount === undefined) return null;
    const label = t("start.allCount", { count: header.allCount });
    if (onOpenAll) {
      return (
        <Button variant="ghost" size="sm" className={styles.all} onClick={openAll}>
          {label}
        </Button>
      );
    }
    if (!widget.path) return null;
    return (
      <Link to={widget.path} className={buttonVariants({ variant: "ghost", size: "sm", className: styles.all })}>
        {label}
      </Link>
    );
  };

  return (
    <Card
      role="region"
      aria-labelledby={titleId}
      data-widget={widget.id}
      tabIndex={isEditing ? 0 : undefined}
      {...keyboard}
      padding="none"
      className={cn(styles.root, stretchCorner && styles.draggable, isLifted && styles.lifted, movePad && styles.carried)}
      style={style}
    >
      <header className={styles.header}>
        <span aria-hidden="true" className={cn(styles.icon, count !== undefined && styles.iconWithCount)}>
          <Icon />
        </span>
        <h2 ref={titleRef} id={titleId} className={cn(styles.title, count === undefined && styles.titleAlone)}>
          <OverflowTooltip content={name}>
            {renderTitle()}
          </OverflowTooltip>
        </h2>
        {count !== undefined && (
          <WaitingCount count={count} className={styles.count} />
        )}
        {renderAll()}
        {!isEditing && button && !isOneColumnPhone && (
          <Button variant="ghost" size="icon" className={styles.button} aria-label={button.label} onClick={button.onSelect}>
            {button.icon}
          </Button>
        )}
        {!isEditing && entries.length > 0 && <WidgetMenu name={name} entries={entries} />}
        {editMenu && <span className={movePad ? styles.editMenuCovered : styles.editMenu}>{editMenu}</span>}
      </header>
      <div inert={isEditing} className={cn(styles.content, isEditing && styles.contentEditing)}>
        <WidgetBody widget={widget} size={size} rows={rows} contentHeight={contentHeight} onHeaderChange={setHeader} />
      </div>
      {movePad}
      {/* For the mouse and a finger only: the menu changes the size without dragging */}
      {stretchCorner && <span aria-hidden="true" data-stretch className={cn(styles.corner, styles.corners[stretchCorner])} />}
    </Card>
  );
};
