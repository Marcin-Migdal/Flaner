import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  EmptyState,
  ListItem,
  OverflowTooltip,
} from "@flaner/ui-components";
import { CircleCheck, Plus } from "lucide-react";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { QUICK_ACTIONS } from "../../../../../../quickActionRegistry";
import { addQuickActionDialogStyles as styles } from "./AddQuickActionDialog.styles";

type AddQuickActionDialogProps = {
  open: boolean;
  /** What is in the strip already */
  ids: string[];
  onAdd: (id: string) => void;
  onClose: () => void;
  /** Once the window is gone: the moment to move the focus */
  onClosed: () => void;
};

/** The quick actions that are not in the strip. Picking one closes the window. */
export const AddQuickActionDialog = ({ open, ids, onAdd, onClose, onClosed }: AddQuickActionDialogProps) => {
  const { t } = useTranslation("common");
  // The list stays as it was while the window closes: another row would slide under the pointer
  const [listed, setListed] = useState(ids);
  if (open && listed !== ids) setListed(ids);
  const available = QUICK_ACTIONS.filter(({ id }) => !listed.includes(id));

  return (
    <Dialog open={open} onOpenChange={onClose}>
      <DialogContent
        aria-describedby={undefined}
        className={styles.content}
        onCloseAutoFocus={(event) => {
          event.preventDefault();
          onClosed();
        }}
      >
        <DialogHeader>
          <DialogTitle>{t("start.edit.actions.add")}</DialogTitle>
        </DialogHeader>
        {available.length > 0 ? (
          <ul className={styles.list}>
            {available.map(({ id, labelKey, Icon }) => {
              const name = t(labelKey);
              return (
                <li key={id}>
                  <ListItem
                    asChild
                    variant="plain"
                    interactive
                    className={styles.row}
                    leading={
                      <span aria-hidden="true" className={styles.icon}>
                        <Icon />
                      </span>
                    }
                    title={
                      <OverflowTooltip content={name}>
                        <span className={styles.name}>{name}</span>
                      </OverflowTooltip>
                    }
                    trailing={<Plus aria-hidden="true" className={styles.plus} />}
                  >
                    <button type="button" onClick={() => open && onAdd(id)} />
                  </ListItem>
                </li>
              );
            })}
          </ul>
        ) : (
          <EmptyState size="compact" className={styles.empty} icon={<CircleCheck />} title={t("start.edit.actions.allAdded")} />
        )}
      </DialogContent>
    </Dialog>
  );
};
