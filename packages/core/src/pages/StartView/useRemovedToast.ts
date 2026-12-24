import { toast } from "@flaner/shared/utils";
import { useEffect } from "react";
import { useTranslation } from "react-i18next";
import { findWidget } from "../../widgetRegistry";

/** "Removed: …" with "Undo", for as long as removing that widget is the last step: "Undo" takes back exactly it. */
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
