import {
  Avatar,
  Button,
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
  OverflowTooltip,
  Skeleton,
} from "@flaner/ui-components";
import { ArrowLeft, EllipsisVertical, Pencil, Trash2 } from "lucide-react";
import { useState } from "react";
import type { SplitGroup } from "../../../../api/splits";
import type { SplitGroupMember } from "../../../../hooks/useSplitGroupMembers";
import { usePlanningTranslations } from "../../../../hooks/usePlanningTranslations";
import { splitGroupDescriptionVariants, splitGroupHeaderStyles as styles } from "./SplitGroupHeader.styles";
import { QuickAddParticipantPopover } from "./components/QuickAddParticipantPopover";
import { SplitGroupMembersPopover } from "./components/SplitGroupMembersPopover";

const MAX_VISIBLE_AVATARS = 5;

export type SplitGroupHeaderProps = {
  group: SplitGroup;
  members: SplitGroupMember[];
  isMembersLoading: boolean;
  /** Only the group's creator edits and deletes it. */
  isOwner: boolean;
  onBack: () => void;
  onEdit: () => void;
  onDelete: () => void;
};

/** The split group's name, description and people, with "⋮" (edit, delete) for its creator. */
export const SplitGroupHeader = ({
  group,
  members,
  isMembersLoading,
  isOwner,
  onBack,
  onEdit,
  onDelete,
}: SplitGroupHeaderProps) => {
  const { t } = usePlanningTranslations();
  const [isMembersPopoverOpen, setIsMembersPopoverOpen] = useState(false);
  const [isDescriptionOpen, setIsDescriptionOpen] = useState(false);

  const visibleMembers = members.slice(0, MAX_VISIBLE_AVATARS);
  const hiddenCount = members.length - visibleMembers.length;

  return (
    <div className={styles.root}>
      <div className={styles.titleCell}>
        <Button
          type="button"
          variant="ghost"
          size="icon-lg"
          className={styles.backButton}
          onClick={onBack}
          title={t("splits.dashboard.back")}
          aria-label={t("splits.dashboard.back")}
        >
          <ArrowLeft aria-hidden="true" />
        </Button>
        <OverflowTooltip content={group.name}>
          <h1 className={styles.title}>{group.name}</h1>
        </OverflowTooltip>
      </div>

      {isOwner && (
        <div className={styles.menuCell}>
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button
                type="button"
                variant="ghost"
                size="icon-lg"
                title={t("splits.dashboard.moreActions")}
                aria-label={t("splits.dashboard.moreActions")}
              >
                <EllipsisVertical aria-hidden="true" />
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end">
              <DropdownMenuItem onSelect={onEdit}>
                <Pencil aria-hidden="true" />
                {t("splits.actions.edit")}
              </DropdownMenuItem>
              <DropdownMenuSeparator />
              <DropdownMenuItem className={styles.destructiveItem} onSelect={onDelete}>
                <Trash2 aria-hidden="true" />
                {t("splits.actions.delete")}
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        </div>
      )}

      <div className={styles.details}>
        {group.description && (
          // `OverflowTooltip` cannot tell that a two-line text is cut off, so a click unfolds it
          <button
            type="button"
            aria-expanded={isDescriptionOpen}
            className={splitGroupDescriptionVariants({ open: isDescriptionOpen })}
            onClick={() => setIsDescriptionOpen((isOpen) => !isOpen)}
          >
            {group.description}
          </button>
        )}

        <SplitGroupMembersPopover
          group={group}
          members={members}
          open={isMembersPopoverOpen}
          onOpenChange={setIsMembersPopoverOpen}
        >
          <div className={styles.membersRow}>
            <button
              type="button"
              onClick={() => setIsMembersPopoverOpen(true)}
              className={styles.membersButton}
              title={t("splits.members.title", { count: members.length })}
              aria-label={t("splits.members.title", { count: members.length })}
            >
              {isMembersLoading
                ? group.participants
                    .slice(0, MAX_VISIBLE_AVATARS)
                    .map((id) => <Skeleton key={id} className={styles.avatarSkeleton} />)
                : visibleMembers.map((member) => (
                    <Avatar key={member.id} className={styles.avatar} name={member.name} src={member.avatarUrl} />
                  ))}
              {!isMembersLoading && hiddenCount > 0 && <span className={styles.overflowBadge}>+{hiddenCount}</span>}
            </button>
            <QuickAddParticipantPopover group={group} />
          </div>
        </SplitGroupMembersPopover>
      </div>
    </div>
  );
};
