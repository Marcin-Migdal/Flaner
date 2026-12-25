import { toast } from "@flaner/shared/utils";
import { useTranslation } from "react-i18next";

/** With the message the rejected edit is gone, and it may come long after "Done" */
const DURATION_MS = 10_000;

/** The last message; it outlives Start, because a save may be rejected after the user has left */
let shownId: string | number | undefined;

/** The message about a rejected save, with "Try again". A newer save makes it pointless: `dismiss` it then. */
export const useSaveFailedToast = () => {
  const { t } = useTranslation("common");
  const dismiss = () => {
    if (shownId !== undefined) toast.dismiss(shownId);
    shownId = undefined;
  };

  return {
    show: (retry: () => void) => {
      dismiss();
      shownId = toast.failure(t("start.saveFailed"), { duration: DURATION_MS, action: { label: t("start.retry"), onClick: retry } });
    },
    dismiss,
  };
};
