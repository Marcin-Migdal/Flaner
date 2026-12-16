import { Avatar } from "@flaner/ui-components";
import { Lock, Users } from "lucide-react";
import { useNavigate } from "react-router";
import type { Group } from '../../../api/groups';
import { useCommunityTranslations } from "../../../hooks/useCommunityTranslations";
interface GroupCardProps {
  group: Group;
}

export function GroupCard({ group }: GroupCardProps) {
  const { t } = useCommunityTranslations();
  const navigate = useNavigate();

  return (
    <button
      type="button"
      onClick={() => navigate(group.id)}
      className="relative flex flex-col p-5 bg-card text-card-foreground border border-border hover:border-brand/40 shadow-sm hover:shadow-md transition-all duration-300 rounded-2xl cursor-pointer group-card-hover overflow-hidden text-left w-full"
    >
      <div className="absolute top-0 left-0 w-full h-1 bg-gradient-to-r from-brand/20 to-brand/5" />
      <div className="flex items-center gap-4 mb-3">
        <Avatar
          name={group.name}
          src={group.avatarUrl}
          className="size-12 rounded-xl bg-gradient-to-br from-brand/20 to-brand/5 text-brand-text font-bold text-lg shadow-inner"
          fallbackClassName="rounded-none bg-transparent"
        />
        <div className="flex-1 overflow-hidden">
          <h3 className="font-semibold text-lg text-foreground truncate" title={group.name}>{group.name}</h3>
          <div className="flex items-center text-xs text-muted-foreground mt-0.5 gap-1.5">
            {group.type === "private" ? <Lock className="size-3" /> : <Users className="size-3" />}
            <span>{group.type === "private" ? t("groupsView.card.private") : t("groupsView.card.public")}</span>
          </div>
        </div>
      </div>
      <p className="text-sm text-muted-foreground line-clamp-2 [overflow-wrap:anywhere] mt-1 flex-1">
        {group.description || t("groupsView.card.noDescription")}
      </p>
    </button>
  );
}
