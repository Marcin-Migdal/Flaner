import { Button } from "@flaner/ui-components";
import { RotateCcw } from "lucide-react";
import { useId } from "react";
import { useTranslation } from "react-i18next";
import { restoreDefaultStyles as styles } from "./RestoreDefault.styles";

/** Below the widgets in edit mode: the default dashboard back, as one step. */
export const RestoreDefault = ({ onRestore }: { onRestore: () => void }) => {
  const { t } = useTranslation("common");
  const hintId = useId();

  return (
    <div className={styles.root}>
      <Button variant="outline" size="lg" aria-describedby={hintId} onClick={onRestore}>
        <RotateCcw aria-hidden="true" />
        {t("start.edit.restore")}
      </Button>
      <p id={hintId} className={styles.hint}>
        {t("start.edit.restoreHint")}
      </p>
    </div>
  );
};
