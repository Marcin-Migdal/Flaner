import { toast } from "@flaner/shared/utils";
import { useCallback, useEffect, useRef } from "react";
import { useTranslation } from "react-i18next";
import { findWidget } from "../../widgetRegistry";

/**
 * "Removed: …" with "Undo", until the next step: "Undo" takes back exactly that removal. Returns the function that takes
 * the message away sooner.
 */
export const useRemovedToast = (removedId: string | undefined, undo: () => void) => {
  const { t } = useTranslation("common");
  const toastId = useRef<string | number>(undefined);
  const nameKey = removedId && findWidget(removedId)?.nameKey;

  useEffect(() => {
    if (!nameKey) return;
    const id = toast.message(t("start.edit.removed", { name: t(nameKey) }), {
      action: { label: t("start.edit.undo"), onClick: undo },
    });
    toastId.current = id;
    return () => {
      toast.dismiss(id);
      toastId.current = undefined;
    };
  }, [nameKey, t, undo]);

  // Without an id it would dismiss every toast
  return useCallback(() => {
    if (toastId.current !== undefined) toast.dismiss(toastId.current);
  }, []);
};
