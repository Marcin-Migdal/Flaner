import type { WidgetHeader, WidgetProps } from "@flaner/shared/types";
import { buttonVariants, Card, OverflowTooltip } from "@flaner/ui-components";
import { useId, useState, type CSSProperties } from "react";
import { useTranslation } from "react-i18next";
import { Link } from "react-router";
import type { WidgetEntry } from "../../../../widgetRegistry";
import { WidgetBody } from "../WidgetBody";
import { widgetFrameStyles as styles } from "./WidgetFrame.styles";

type WidgetFrameProps = Required<Pick<WidgetProps, "size" | "rows" | "contentHeight">> & {
  widget: WidgetEntry;
  /** Its cell in the grid */
  style: CSSProperties;
};

/** What Start draws around every widget: the header and a box of a fixed size for the content. */
export const WidgetFrame = ({ widget, size, rows, contentHeight, style }: WidgetFrameProps) => {
  const { t } = useTranslation("common");
  const titleId = useId();
  const [header, setHeader] = useState<WidgetHeader>({});
  const { Icon } = widget;
  const name = t(widget.nameKey);

  return (
    <Card role="region" aria-labelledby={titleId} padding="none" className={styles.root} style={style}>
      <header className={styles.header}>
        <span aria-hidden="true" className={styles.icon}>
          <Icon />
        </span>
        <h2 id={titleId} className={styles.title}>
          <OverflowTooltip content={name}>
            <Link to={widget.path} className={styles.titleLink}>
              <span className={styles.titleText}>{name}</span>
            </Link>
          </OverflowTooltip>
        </h2>
        {header.allCount !== undefined && (
          <Link to={widget.path} className={buttonVariants({ variant: "ghost", size: "sm", className: styles.all })}>
            {t("start.allCount", { count: header.allCount })}
          </Link>
        )}
      </header>
      <div className={styles.content}>
        <WidgetBody widget={widget} size={size} rows={rows} contentHeight={contentHeight} onHeaderChange={setHeader} />
      </div>
    </Card>
  );
};
