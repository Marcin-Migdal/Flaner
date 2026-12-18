import { FormImagePicker, FormSwitch, FormTextArea, FormTextField } from "@flaner/ui-components";
import { useIsMobile } from "@flaner/shared/hooks";
import { cn, ONE_MB } from "@flaner/shared/utils";
import { Check, Globe, Lock } from "lucide-react";
import { Controller, useFormContext, useWatch } from "react-hook-form";
import type { GroupType } from "../../../api/groups";
import { useCommunityTranslations } from "../../../hooks/useCommunityTranslations";
import type { GroupSchema } from "../../../utils/schemas/groups";
import { groupFormFieldsStyles as styles } from "./GroupFormFields.styles";

const VISIBILITY: { value: GroupType; icon: typeof Lock }[] = [
  { value: "private", icon: Lock },
  { value: "public", icon: Globe },
];

type GroupFormFieldsProps = {
  disabled?: boolean;
};

/** Photo, name, description, "Who sees the group" tiles and the approval switch: the fields of "Create group" and "Manage group". */
export function GroupFormFields({ disabled }: GroupFormFieldsProps) {
  const { t } = useCommunityTranslations();
  const { control } = useFormContext<GroupSchema>();
  const isPhone = useIsMobile();
  const [groupType, groupName] = useWatch({ control, name: ["type", "name"] });
  const pickerLayout = isPhone
    ? ({
        variant: "row",
        label: t("groupForm.photoLabel"),
        description: t("groupForm.photoDesc"),
        fallback: groupName.trim().slice(0, 2).toUpperCase() || "?",
      } as const)
    : { label: t("groupForm.avatarLabel"), containerClassName: styles.picker };

  return (
    <div className={styles.root}>
      <FormImagePicker
        control={control}
        name="avatarUrl"
        disabled={disabled}
        maxSize={ONE_MB}
        cropShape="round"
        {...pickerLayout}
      />

      <FormTextField
        control={control}
        name="name"
        label={t("groupForm.nameLabel")}
        placeholder={t("groupForm.namePlaceholder")}
        disabled={disabled}
      />

      <FormTextArea
        control={control}
        name="description"
        label={t("groupForm.descLabel")}
        placeholder={t("groupForm.descPlaceholder")}
        disabled={disabled}
        rows={3}
      />

      <Controller
        control={control}
        name="type"
        render={({ field }) => (
          <fieldset className={styles.visibility} disabled={disabled}>
            <legend className={styles.visibilityLegend}>{t("groupForm.visibilityLabel")}</legend>
            {VISIBILITY.map(({ value, icon: Icon }) => {
              const checked = field.value === value;
              return (
                <label key={value} className={styles.tile}>
                  <input
                    type="radio"
                    className="sr-only"
                    name={field.name}
                    value={value}
                    checked={checked}
                    onChange={() => field.onChange(value)}
                    onBlur={field.onBlur}
                  />
                  <Icon aria-hidden="true" className={cn(styles.tileIcon, checked && styles.tileIconChecked)} />
                  <span className={styles.tileBody}>
                    <span className={styles.tileTitle}>{t(`groupForm.${value}`)}</span>
                    <span className={styles.tileDesc}>{t(`groupForm.${value}Desc`)}</span>
                  </span>
                  {checked && <Check aria-hidden="true" className={styles.tileCheck} />}
                </label>
              );
            })}
          </fieldset>
        )}
      />

      {groupType === "public" && (
        <FormSwitch
          control={control}
          name="requiresApproval"
          label={t("groupForm.approvalLabel")}
          description={t("groupForm.approvalDesc")}
          disabled={disabled}
        />
      )}
    </div>
  );
}
