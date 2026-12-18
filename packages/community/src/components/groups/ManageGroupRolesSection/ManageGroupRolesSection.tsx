import { Checkbox } from "@flaner/ui-components";
import { useState } from "react";
import {
  type ConfigurableGroupRole,
  type Group,
  type GroupPermission,
  type RolePermissionsMap,
  getAllGroupRolePermissions,
} from "../../../api/groups";
import { useUpdateGroupRolePermissionsMutation } from "../../../hooks/api/mutation";
import { useCommunityTranslations } from "../../../hooks/useCommunityTranslations";
import { ManageGroupSheetFooter } from "../ManageGroupSheet/ManageGroupSheetFooter";
import { manageGroupRolesSectionStyles as styles } from "./ManageGroupRolesSection.styles";

const ROLES: ConfigurableGroupRole[] = ["admin", "moderator", "member"];
const PERMISSIONS: GroupPermission[] = ["editGroup", "manageMembers", "manageRequests", "inviteMembers"];

type ManageGroupRolesSectionProps = {
  groupId: string;
  group: Group | null | undefined;
  onCancel: () => void;
};

/** "Permissions" tab: what admins, moderators and members may do; saved together from the footer. */
export function ManageGroupRolesSection({ groupId, group, onCancel }: ManageGroupRolesSectionProps) {
  const { t } = useCommunityTranslations();
  const [initialPermissions] = useState<RolePermissionsMap>(() => getAllGroupRolePermissions(group));
  const [permissions, setPermissions] = useState<RolePermissionsMap>(initialPermissions);
  const updatePermissionsMutation = useUpdateGroupRolePermissionsMutation();

  const isDirty = ROLES.some((role) => PERMISSIONS.some((perm) => permissions[role][perm] !== initialPermissions[role][perm]));

  const toggle = (role: ConfigurableGroupRole, permission: GroupPermission, value: boolean) =>
    setPermissions((prev) => ({ ...prev, [role]: { ...prev[role], [permission]: value } }));

  const onSave = async () => {
    try {
      await updatePermissionsMutation.mutateAsync({ groupId, rolePermissions: permissions });
    } catch {
      // Handled globally
    }
  };

  return (
    <>
      <div className={styles.body}>
        <p className={styles.note}>{t("manageGroupSheet.ownerCanAll")}</p>
        <div className={styles.card}>
          <table className={styles.table}>
            <thead className={styles.head}>
              <tr>
                <th scope="col" className="sr-only">
                  {t("manageGroupSheet.permissionColumn")}
                </th>
                {ROLES.map((role) => (
                  <th key={role} scope="col" className={styles.headCell}>
                    {t(`manageGroupSheet.roleShort_${role}`)}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {PERMISSIONS.map((permission) => {
                const title = t(`manageGroupSheet.permissions.${permission}.title`);
                return (
                  <tr key={permission} className={styles.row}>
                    <th scope="row" className={styles.permissionCell}>
                      <span className={styles.permissionTitle}>{title}</span>
                      <span className={styles.permissionDesc}>{t(`manageGroupSheet.permissions.${permission}.desc`)}</span>
                    </th>
                    {ROLES.map((role) => (
                      <td key={role} className={styles.checkCell}>
                        <Checkbox
                          className={styles.check}
                          aria-label={t("manageGroupSheet.permissionFor", {
                            permission: title,
                            role: t(`manageGroupSheet.role_${role}`),
                          })}
                          checked={permissions[role][permission]}
                          onCheckedChange={(checked) => toggle(role, permission, checked === true)}
                          disabled={updatePermissionsMutation.isPending}
                        />
                      </td>
                    ))}
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>
      <ManageGroupSheetFooter
        onCancel={onCancel}
        onSave={() => void onSave()}
        isBusy={updatePermissionsMutation.isPending}
        disabled={!isDirty}
      />
    </>
  );
}

export default ManageGroupRolesSection;
