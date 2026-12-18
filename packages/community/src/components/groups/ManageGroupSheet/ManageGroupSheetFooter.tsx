import { Button } from "@flaner/ui-components";
import { useCommunityTranslations } from "../../../hooks/useCommunityTranslations";
import { manageGroupSheetStyles as styles } from "./ManageGroupSheet.styles";

type ManageGroupSheetFooterProps = {
  onCancel: () => void;
  /** Leave out for a submit button of the surrounding form */
  onSave?: () => void;
  isBusy?: boolean;
  disabled?: boolean;
};

/** The save bar at the bottom of a manage sheet tab: framed Cancel, brand "Save changes". */
export function ManageGroupSheetFooter({ onCancel, onSave, isBusy, disabled }: ManageGroupSheetFooterProps) {
  const { t } = useCommunityTranslations();
  return (
    <div className={styles.footer}>
      <Button type="button" variant="outline" onClick={onCancel}>
        {t("groupDetails.cancelBtn")}
      </Button>
      <Button type={onSave ? "button" : "submit"} onClick={onSave} isBusy={isBusy} disabled={disabled}>
        {t("manageGroupSheet.saveChanges")}
      </Button>
    </div>
  );
}
