import { Badge } from "@flaner/ui-components";
import { useTranslation } from "react-i18next";

type WaitingCountProps = { count: number; className?: string };

/** The badge beside a title: how many things wait for the user. */
export const WaitingCount = ({ count, className }: WaitingCountProps) => {
  const { t } = useTranslation("common");
  return (
    <Badge shape="count" variant="solid-danger" className={className} aria-label={t("start.waitingCount", { count })}>
      {count > 99 ? "99+" : count}
    </Badge>
  );
};
