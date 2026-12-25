import {
  Button,
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
  OverflowTooltip,
} from "@flaner/ui-components";
import { ArrowLeft, ArrowRight, GripVertical, Plus, X } from "lucide-react";
import { useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { QUICK_ACTIONS, type QuickAction } from "../../../../quickActionRegistry";
import { LiveRegion, type Announcement } from "../LiveRegion";
import { AddQuickActionDialog } from "./components/AddQuickActionDialog";
import { moveShown } from "./moveShown";
import { quickActionItemVariants, quickActionsEditStyles as styles } from "./QuickActionsEdit.styles";
import { useReorderDrag } from "./useReorderDrag";

const isShown = (id: string) => QUICK_ACTIONS.some((action) => action.id === id);

type QuickActionsEditProps = {
  /** In order; one missing from the catalogue is not drawn, but keeps its place */
  ids: string[];
  /** One step of edit mode */
  onChange: (update: (ids: string[]) => string[]) => void;
};

/** The strip in edit mode: wraps, and its actions can be removed, reordered and added. Stays when it is empty. */
export const QuickActionsEdit = ({ ids, onChange }: QuickActionsEditProps) => {
  const { t } = useTranslation("common");
  const actions = ids.flatMap((id) => QUICK_ACTIONS.find((action) => action.id === id) ?? []);
  const shownIds = actions.map(({ id }) => id);
  const [announcement, setAnnouncement] = useState<Announcement>();
  const [menuId, setMenuId] = useState<string | null>(null);
  const [isAdding, setIsAdding] = useState(false);
  const addedId = useRef<string>(undefined);
  const addButtonRef = useRef<HTMLButtonElement>(null);

  const move = (id: string, to: number) => {
    const action = actions.find((other) => other.id === id);
    if (!action) return;
    onChange((current) => moveShown(current, { id, to, isShown }));
    const text = t("start.edit.actions.moved", { name: t(action.labelKey), position: to + 1, total: actions.length });
    setAnnouncement((last) => ({ id: (last?.id ?? 0) + 1, text }));
  };
  const { listRef, drag, isDragClick, getHandleProps } = useReorderDrag(shownIds, move);
  const orderDuringDrag = drag && moveShown(shownIds, { ...drag, isShown });

  const getItem = (id: string | undefined) =>
    id ? listRef.current?.querySelector<HTMLElement>(`[data-quick-action="${CSS.escape(id)}"]`) : undefined;

  const remove = (id: string) => {
    // Before the button that has the focus is gone
    const index = shownIds.indexOf(id);
    const neighbour = getItem(shownIds[index + 1] ?? shownIds[index - 1]);
    (neighbour?.querySelector<HTMLElement>("[data-remove]") ?? addButtonRef.current)?.focus();
    onChange((current) => current.filter((other) => other !== id));
  };

  const renderItem = ({ id, labelKey }: QuickAction, index: number) => {
    const name = t(labelKey);
    const steps = [
      { label: t("start.edit.actions.earlier"), Icon: ArrowLeft, to: index - 1 },
      { label: t("start.edit.actions.later"), Icon: ArrowRight, to: index + 1 },
    ];
    const { onPointerDown, ...handleProps } = getHandleProps(id);
    return (
      <li
        key={id}
        data-quick-action={id}
        className={quickActionItemVariants({ isLifted: drag?.id === id })}
        style={{ order: orderDuringDrag?.indexOf(id) }}
      >
        <DropdownMenu open={menuId === id} onOpenChange={(isOpen) => setMenuId(isOpen ? id : null)}>
          <DropdownMenuTrigger asChild>
            <Button
              variant="ghost"
              size="icon"
              className={styles.handle}
              aria-label={t("start.edit.actions.move", { name })}
              {...handleProps}
              onPointerDown={(event) => {
                onPointerDown(event);
                // The menu would open at once, but this may be a drag
                event.preventDefault();
              }}
              onClick={(event) => !isDragClick(event) && setMenuId(id)}
            >
              <GripVertical aria-hidden="true" />
            </Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="start">
            {steps.map(({ label, Icon, to }) => (
              <DropdownMenuItem
                key={label}
                disabled={to < 0 || to >= actions.length}
                className={styles.menuItem}
                onSelect={(event) => {
                  // Stays open: an action is often moved by several places
                  event.preventDefault();
                  move(id, to);
                }}
              >
                <Icon aria-hidden="true" />
                {label}
              </DropdownMenuItem>
            ))}
          </DropdownMenuContent>
        </DropdownMenu>
        <OverflowTooltip content={name}>
          <span className={styles.name}>{name}</span>
        </OverflowTooltip>
        <Button
          variant="ghost"
          size="icon"
          data-remove
          className={styles.remove}
          aria-label={t("start.edit.actions.remove", { name })}
          onClick={() => remove(id)}
        >
          <X aria-hidden="true" />
        </Button>
      </li>
    );
  };

  return (
    <div role="group" aria-label={t("start.quickActions.label")} className={styles.root}>
      {actions.length > 0 ? (
        <ul ref={listRef} className={styles.list}>
          {actions.map(renderItem)}
        </ul>
      ) : (
        <p className={styles.empty}>{t("start.edit.actions.empty")}</p>
      )}
      <Button
        ref={addButtonRef}
        variant="ghost"
        size="lg"
        className={styles.add}
        style={{ order: actions.length }}
        aria-label={t("start.edit.actions.add")}
        onClick={() => setIsAdding(true)}
      >
        <Plus aria-hidden="true" />
        {t("start.edit.actions.action")}
      </Button>
      <LiveRegion announcement={announcement} />
      <AddQuickActionDialog
        open={isAdding}
        ids={ids}
        onAdd={(id) => {
          onChange((current) => [...current, id]);
          addedId.current = id;
          setIsAdding(false);
        }}
        onClose={() => setIsAdding(false)}
        onClosed={() => {
          const added = getItem(addedId.current)?.querySelector("button");
          addedId.current = undefined;
          (added ?? addButtonRef.current)?.focus();
        }}
      />
    </div>
  );
};
