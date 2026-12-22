import { useMoneyFormatter } from "@flaner/shared/hooks";
import { Button, DropdownMenuItem, OverflowTooltip } from "@flaner/ui-components";
import { format, parseISO } from "date-fns";
import { enUS, pl } from "date-fns/locale";
import { Check, Trash2, X } from "lucide-react";
import type { Settlement } from "../../../../../../api/splits";
import { usePlanningTranslations } from "../../../../../../hooks/usePlanningTranslations";
import type { SplitGroupMember } from "../../../../../../hooks/useSplitGroupMembers";
import { MemberPairAvatars } from "../../../MemberPairAvatars";
import { MemberPairNames } from "../../../MemberPairNames";
import { RowMenu } from "../../../RowMenu";
import { settlementBodyVariants, settlementMenuSlotVariants, settlementRowStyles as styles } from "./SettlementRow.styles";

export type SettlementRowProps = {
  settlement: Settlement;
  currentUserId: string;
  getMember: (userId: string) => SplitGroupMember;
  getMemberName: (userId: string) => string;
  /** Another payment is being confirmed. */
  isBusy?: boolean;
  onConfirm: () => void;
  onReject: () => void;
  onDelete: () => void;
};

/**
 * A payment. The receiver of a waiting one answers it with ✕ ✓; the two people of a payment can delete it from its menu.
 * On a phone the row itself opens the menu, unless it has ✕ ✓.
 */
export const SettlementRow = ({
  settlement,
  currentUserId,
  getMember,
  getMemberName,
  isBusy = false,
  onConfirm,
  onReject,
  onDelete,
}: SettlementRowProps) => {
  const { t, i18n } = usePlanningTranslations();
  const { format: formatMoney } = useMoneyFormatter();
  const dateLocale = i18n.language?.startsWith("pl") ? pl : enUS;

  const isPending = settlement.status === "pending";
  const canAnswer = isPending && settlement.receiverId === currentUserId;
  const canDelete = settlement.payerId === currentUserId || settlement.receiverId === currentUserId;

  const fromName = getMemberName(settlement.payerId);
  const toName = getMemberName(settlement.receiverId);
  const amount = formatMoney(settlement.amount, settlement.currency);

  const waiting = isPending ? t("splits.settlements.waiting") : "";
  const date = format(parseISO(settlement.date), "P", { locale: dateLocale });
  const details = [
    settlement.note,
    settlement.conversion &&
      t("splits.conversion.original", {
        amount: formatMoney(settlement.conversion.originalAmount, settlement.conversion.originalCurrency),
        rate: settlement.conversion.rate.toLocaleString(i18n.language, { maximumFractionDigits: 4 }),
        date: format(parseISO(settlement.conversion.rateDate), "P", { locale: dateLocale }),
      }),
  ]
    .filter(Boolean)
    .join(" · ");

  return (
    <li className={styles.root}>
      <span className={styles.avatars}>
        <MemberPairAvatars
          from={getMember(settlement.payerId)}
          to={getMember(settlement.receiverId)}
          fromName={fromName}
          toName={toName}
          payerOnlyWhenNarrow
        />
      </span>

      <div className={settlementBodyVariants({ wide: !canAnswer })}>
        <MemberPairNames from={fromName} to={toName} />
        <OverflowTooltip content={[date, waiting, details].filter(Boolean).join(" · ")}>
          <span className={styles.meta}>
            {date}
            {waiting && (
              <>
                {" · "}
                <span className={styles.waiting}>{waiting}</span>
              </>
            )}
            {details && ` · ${details}`}
          </span>
        </OverflowTooltip>
      </div>

      {canAnswer && (
        <div className={styles.answers}>
          <Button
            type="button"
            variant="ghost"
            size="icon-lg"
            disabled={isBusy}
            onClick={onReject}
            aria-label={t("splits.settlements.reject", { name: fromName, amount })}
          >
            <X aria-hidden="true" />
          </Button>
          <Button
            type="button"
            variant="ghost"
            size="icon-lg"
            className={styles.confirm}
            disabled={isBusy}
            onClick={onConfirm}
            aria-label={t("splits.settlements.confirm", { name: fromName, amount })}
          >
            <Check aria-hidden="true" />
          </Button>
        </div>
      )}

      <span className={styles.amount}>{amount}</span>

      <div className={settlementMenuSlotVariants({ hasAnswers: canAnswer })}>
        {canDelete && (
          <RowMenu
            label={t("splits.settlements.rowActions", { pair: `${fromName} → ${toName}`, amount })}
            title={`${fromName} → ${toName}`}
          >
            <DropdownMenuItem className={styles.destructiveItem} onSelect={onDelete}>
              <Trash2 aria-hidden="true" />
              {t("splits.actions.delete")}
            </DropdownMenuItem>
          </RowMenu>
        )}
      </div>
    </li>
  );
};
