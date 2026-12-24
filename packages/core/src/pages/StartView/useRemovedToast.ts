import { toast } from "@flaner/shared/utils";
import { useEffect } from "react";
import { useTranslation } from "react-i18next";
import { findWidget } from "../../widgetRegistry";

/** "Removed: …" with "Undo", until the next step: "Undo" takes back exactly that removal. */
export const useRemovedToast = (removedId: string | undefined, undo: () => void) => {
  const { t } = useTranslation("common");
  const nameKey = removedId && findWidget(removedId)?.nameKey;

  useEffect(() => {
    if (!nameKey) return;
    const id = toast.message(t("start.edit.removed", { name: t(nameKey) }), {
      action: { label: t("start.edit.undo"), onClick: undo },
    });
    return () => toast.dismiss(id);
  }, [nameKey, t, undo]);
};
