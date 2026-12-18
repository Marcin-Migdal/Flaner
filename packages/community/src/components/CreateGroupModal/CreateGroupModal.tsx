import { compressImage, ONE_MB, uploadToCloudinary } from "@flaner/shared/utils";
import {
  Button,
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@flaner/ui-components";
import { zodResolver } from "@hookform/resolvers/zod";
import { useEffect, useState } from "react";
import { FormProvider, useForm } from "react-hook-form";
import { useCreateGroupMutation } from "../../hooks";
import { useCommunityTranslations } from "../../hooks/useCommunityTranslations";
import { GroupFormFields } from "../groups/GroupFormFields";
import { getGroupSchema, type GroupSchema } from "../../utils/schemas/groups";

export interface CreateGroupModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

export function CreateGroupModal({ open, onOpenChange }: CreateGroupModalProps) {
  const { t } = useCommunityTranslations();
  const { mutateAsync: createGroup, isPending: isCreating } = useCreateGroupMutation();
  const [isUploading, setIsUploading] = useState(false);
  const isPending = isCreating || isUploading;

  const methods = useForm<GroupSchema>({
    resolver: zodResolver(getGroupSchema(t)),
    defaultValues: {
      name: "",
      description: "",
      type: "private",
      requiresApproval: false,
      avatarUrl: "",
    },
  });

  const {
    handleSubmit,
    reset,
    formState: { isSubmitting },
  } = methods;

  useEffect(() => {
    if (open) {
      reset({
        name: "",
        description: "",
        type: "private",
        requiresApproval: false,
        avatarUrl: "",
      });
    }
  }, [open, reset]);

  const onSubmit = async (data: GroupSchema) => {
    try {
      setIsUploading(true);
      let finalAvatarUrl: string | null = null;

      if (data.avatarUrl instanceof File) {
        const compressed = await compressImage(data.avatarUrl, ONE_MB);
        finalAvatarUrl = await uploadToCloudinary(compressed);
      } else if (typeof data.avatarUrl === "string" && data.avatarUrl) {
        finalAvatarUrl = data.avatarUrl;
      }

      const payload = {
        ...data,
        description: data.description || "",
        avatarUrl: finalAvatarUrl,
      };

      await createGroup(payload);
      onOpenChange(false);
    } catch (error) {
      // Reports a failed upload; a failed mutation is already logged and toasted globally (logError skips the repeat)
      reportError(error);
    } finally {
      setIsUploading(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>{t("groupsView.createModal.title")}</DialogTitle>
        </DialogHeader>

        <FormProvider {...methods}>
          <form onSubmit={handleSubmit(onSubmit)} className="space-y-4">
            <GroupFormFields disabled={isPending} />

            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => onOpenChange(false)} disabled={isPending}>
                {t("groupsView.createModal.cancel")}
              </Button>
              <Button type="submit" variant="brand" isBusy={isPending || isSubmitting}>
                {t("groupsView.createModal.submit")}
              </Button>
            </DialogFooter>
          </form>
        </FormProvider>
      </DialogContent>
    </Dialog>
  );
}

export default CreateGroupModal;
