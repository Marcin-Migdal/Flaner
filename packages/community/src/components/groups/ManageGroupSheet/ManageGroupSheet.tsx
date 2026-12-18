import { useAuth } from "@flaner/shared/context";
import { useIsMobile, useSheet } from "@flaner/shared/hooks";
import { compressImage, ONE_MB, uploadToCloudinary } from "@flaner/shared/utils";
import {
  Button,
  ConfirmationPopup,
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
  SheetTrigger,
  Tabs,
  TabsContent,
  TabsList,
  TabsTrigger,
} from "@flaner/ui-components";
import { zodResolver } from "@hookform/resolvers/zod";
import { Settings, Trash2 } from "lucide-react";
import { useEffect, useState } from "react";
import { FormProvider, useForm } from "react-hook-form";
import { useNavigate } from "react-router";
import { getGroupAuthorization, type Group } from "../../../api/groups";
import { useDeleteGroupMutation, useGetGroupMembersQuery, useGetGroupQuery, useUpdateGroupMutation } from "../../../hooks";
import { useCommunityTranslations } from "../../../hooks/useCommunityTranslations";
import { getGroupSchema, type GroupSchema } from "../../../utils/schemas/groups";
import { GroupFormFields } from "../GroupFormFields";
import { ManageGroupMembersList } from "../ManageGroupMembersList";
import { ManageGroupRolesSection } from "../ManageGroupRolesSection";
import { manageGroupSheetStyles as styles } from "./ManageGroupSheet.styles";
import { ManageGroupSheetFooter } from "./ManageGroupSheetFooter";

type ManageTab = "group" | "people" | "permissions";

const toFormValues = (group: Group | null | undefined): GroupSchema => ({
  name: group?.name || "",
  description: group?.description || "",
  type: group?.type || "private",
  requiresApproval: group?.requiresApproval || false,
  avatarUrl: group?.avatarUrl || "",
});

type ManageGroupSheetProps = {
  groupId: string;
  triggerClassName?: string;
};

export function ManageGroupSheet({ groupId, triggerClassName }: ManageGroupSheetProps) {
  const { t } = useCommunityTranslations();
  const { user } = useAuth();
  const isPhone = useIsMobile();
  const [isOpen, { setOpen }] = useSheet();

  const { data: group } = useGetGroupQuery(groupId);
  const { data: members = [] } = useGetGroupMembersQuery(groupId);
  const auth = getGroupAuthorization({ group, members, userId: user?.uid });

  const tabs: ManageTab[] = [
    ...(auth.canEditGroup ? (["group"] as const) : []),
    ...(auth.canManageMembers ? (["people"] as const) : []),
    ...(auth.canManageRolePermissions ? (["permissions"] as const) : []),
  ];
  const [tab, setTab] = useState<ManageTab>(tabs[0] ?? "people");

  const close = () => setOpen(false);

  return (
    <Sheet
      open={isOpen}
      onOpenChange={(open) => {
        // Every opening starts on the first tab
        if (open) setTab(tabs[0] ?? "people");
        setOpen(open);
      }}
    >
      <SheetTrigger asChild>
        <Button variant="outline" className={triggerClassName}>
          <Settings aria-hidden="true" />
          {t("groupDetails.manageBtn")}
        </Button>
      </SheetTrigger>
      <SheetContent side={isPhone ? "bottom" : "right"} className={styles.content}>
        <SheetHeader className={styles.header}>
          <SheetTitle className={styles.title}>{t("manageGroupSheet.title")}</SheetTitle>
          <SheetDescription className="sr-only">{t("manageGroupSheet.desc")}</SheetDescription>
        </SheetHeader>

        <Tabs
          value={tab}
          onValueChange={(value) => setTab(tabs.find((candidate) => candidate === value) ?? tab)}
          className={styles.tabs}
        >
          {/* Someone who may only manage people sees the list without tabs */}
          {tabs.length > 1 && (
            <TabsList className={styles.tabsList}>
              {tabs.map((value) => (
                <TabsTrigger key={value} value={value}>
                  {t(`manageGroupSheet.tab_${value}`)}
                </TabsTrigger>
              ))}
            </TabsList>
          )}

          {auth.canEditGroup && (
            <TabsContent value="group" forceMount className={styles.tabContent}>
              <GroupInfoForm groupId={groupId} group={group} canDelete={auth.canDeleteGroup} onCancel={close} isOpen={isOpen} />
            </TabsContent>
          )}

          {auth.canManageMembers && (
            <TabsContent value="people" forceMount className={styles.tabContent}>
              <div className={styles.body}>
                <ManageGroupMembersList groupId={groupId} members={members} auth={auth} />
              </div>
            </TabsContent>
          )}

          {auth.canManageRolePermissions && (
            <TabsContent value="permissions" forceMount className={styles.tabContent}>
              {/* Remounts after a save, so the saved permissions become the new starting point */}
              <ManageGroupRolesSection key={`${groupId}-${group?.updatedAt ?? 0}`} groupId={groupId} group={group} onCancel={close} />
            </TabsContent>
          )}
        </Tabs>
      </SheetContent>
    </Sheet>
  );
}

type GroupInfoFormProps = {
  groupId: string;
  group: Group | null | undefined;
  canDelete: boolean;
  isOpen: boolean;
  onCancel: () => void;
};

/** "Group" tab: the group's photo, name, description, visibility and approval, then "Delete group" for the owner. */
function GroupInfoForm({ groupId, group, canDelete, isOpen, onCancel }: GroupInfoFormProps) {
  const { t } = useCommunityTranslations();
  const navigate = useNavigate();
  const updateGroupMutation = useUpdateGroupMutation();
  const deleteGroupMutation = useDeleteGroupMutation();
  const [isUploading, setIsUploading] = useState(false);
  const [isDeleteConfirmOpen, setIsDeleteConfirmOpen] = useState(false);
  const isUpdatingGroup = updateGroupMutation.isPending || isUploading;

  const methods = useForm<GroupSchema>({
    resolver: zodResolver(getGroupSchema(t)),
    defaultValues: toFormValues(group),
  });
  const {
    handleSubmit,
    reset,
    formState: { isDirty, isSubmitting },
  } = methods;

  useEffect(() => {
    if (group && isOpen) reset(toFormValues(group));
  }, [group, isOpen, reset]);

  const onSaveGroup = async (data: GroupSchema) => {
    try {
      setIsUploading(true);
      let finalAvatarUrl: string | null = group?.avatarUrl || null;

      if (data.avatarUrl instanceof File) {
        const compressed = await compressImage(data.avatarUrl, ONE_MB);
        finalAvatarUrl = await uploadToCloudinary(compressed);
      } else if (typeof data.avatarUrl === "string") {
        finalAvatarUrl = data.avatarUrl || null;
      }

      const payload = {
        name: data.name,
        description: data.description || "",
        type: data.type,
        requiresApproval: data.requiresApproval,
        avatarUrl: finalAvatarUrl,
      };

      await updateGroupMutation.mutateAsync({ groupId, data: payload });
      reset({ ...payload, requiresApproval: payload.requiresApproval || false, avatarUrl: payload.avatarUrl || "" });
    } catch (error) {
      // Reports a failed upload; a failed mutation is already logged and toasted globally (logError skips the repeat)
      reportError(error);
    } finally {
      setIsUploading(false);
    }
  };

  const handleDeleteGroup = async () => {
    try {
      await deleteGroupMutation.mutateAsync(groupId);
      setIsDeleteConfirmOpen(false);
      navigate("/community/groups");
    } catch {
      // Handled globally
    }
  };

  return (
    <FormProvider {...methods}>
      <form onSubmit={handleSubmit(onSaveGroup)} className={styles.form}>
        <div className={styles.body}>
          <GroupFormFields disabled={isUpdatingGroup} />

          {canDelete && (
            <div className={styles.danger}>
              <Button
                type="button"
                variant="outline"
                isBusy={deleteGroupMutation.isPending}
                className={styles.deleteButton}
                onClick={() => setIsDeleteConfirmOpen(true)}
              >
                <Trash2 aria-hidden="true" />
                {t("manageGroupSheet.deleteGroupBtn")}
              </Button>
            </div>
          )}
        </div>

        <ManageGroupSheetFooter onCancel={onCancel} isBusy={isUpdatingGroup || isSubmitting} disabled={!isDirty} />
      </form>

      <ConfirmationPopup
        open={isDeleteConfirmOpen}
        onOpenChange={setIsDeleteConfirmOpen}
        title={t("manageGroupSheet.deleteConfirmTitle")}
        description={t("manageGroupSheet.deleteConfirmDesc")}
        confirmLabel={t("manageGroupSheet.deleteConfirmBtn")}
        cancelLabel={t("groupDetails.cancelBtn")}
        variant="destructive"
        isConfirming={deleteGroupMutation.isPending}
        onConfirm={handleDeleteGroup}
      />
    </FormProvider>
  );
}

export default ManageGroupSheet;
