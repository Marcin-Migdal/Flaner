import { useMoneyFormatter } from "@flaner/shared/hooks";
import { cn } from "@flaner/shared/utils";
import {
  Accordion,
  AccordionContent,
  AccordionItem,
  AccordionTrigger,
  Button,
  PlanProgressBar,
} from "@flaner/ui-components";
import { PanelRightOpen, Repeat } from "lucide-react";
import { OverflowTooltip } from "../../../../components/OverflowTooltip";
import { usePlanningTranslations } from "../../../../hooks/usePlanningTranslations";
import { BUDGET_CATEGORY_COLOR_CLASSES, BUDGET_CATEGORY_ICON_COMPONENTS } from "../../../../utils/budgetCategoryIcons";
import type { PlanCard } from "../../../../utils/plannerMonth";
import { PlanAmountField } from "../PlanAmountField";
import { planCategoryCardStyles as styles } from "./PlanCategoryCard.styles";

export type PlanCategoryCardProps = {
  card: PlanCard;
  mainCurrency: string;
  /** Sets (`amount`) or removes (`null`) the limit of a category or subcategory. */
  onAmountChange: (categoryId: string, amount: number | null) => Promise<void>;
  /** Opens the details sheet of a category or subcategory. */
  onOpen: (categoryId: string) => void;
  disabled?: boolean;
};

/**
 * One category of the plan, collapsed at first to its header: Recurring (paid / expected, when any is due), Spent,
 * Limit and Left with a bar in the category colour (danger when over). Expanded, its subcategory lines with a thin bar
 * and an inline field; a card without lines has nothing to expand.
 */
export const PlanCategoryCard = ({ card, mainCurrency, onAmountChange, onOpen, disabled }: PlanCategoryCardProps) => {
  const { t } = usePlanningTranslations();
  const { format } = useMoneyFormatter();
  const { category } = card;
  const Icon = BUDGET_CATEGORY_ICON_COMPONENTS[category.icon];
  const left = card.limit - card.spent;
  const valueText = (value: number, max: number) =>
    t("budget.planner.valueText", { value: format(value, mainCurrency), max: format(max, mainCurrency) });
  // Recurring (paid / expected): shown only where a recurring transaction is due this month
  const recurringLabel = (paid: number, expected: number) =>
    t("budget.planner.recurringPaidOf", {
      paid: format(paid, mainCurrency),
      expected: format(expected, mainCurrency),
    });
  const recurringValue = (paid: number, expected: number) =>
    t("budget.planner.recurringValue", { paid: format(paid, mainCurrency), expected: format(expected, mainCurrency) });
  const heading = (
    <span className={styles.heading}>
      <span className={cn(styles.tile, BUDGET_CATEGORY_COLOR_CLASSES[category.color])}>
        <Icon aria-hidden="true" />
      </span>
      <OverflowTooltip content={category.name}>
        <span className={styles.name}>{category.name}</span>
      </OverflowTooltip>
    </span>
  );

  return (
    <section className={styles.root} aria-label={category.name}>
      <Accordion type="single" collapsible>
        <AccordionItem value={category.id} className={styles.item}>
          <div className={styles.header}>
            <div className={styles.title}>
              {card.lines.length > 0 ? (
                <AccordionTrigger className={styles.toggle}>{heading}</AccordionTrigger>
              ) : (
                heading
              )}
              <Button
                variant="ghost"
                size="icon-sm"
                className={styles.details}
                aria-label={t("budget.planner.openDetails", { name: category.name })}
                onClick={() => onOpen(category.id)}
              >
                <PanelRightOpen aria-hidden="true" />
              </Button>
            </div>
            <div className={styles.stats}>
              {card.recurring.length > 0 && (
                <div
                  className={cn(styles.stat, styles.recurringStat)}
                  aria-label={recurringLabel(card.recurringPaid, card.recurringExpected)}
                  role="group"
                >
                  <span className={styles.statLabel} aria-hidden="true">
                    {t("budget.planner.stats.recurring")}
                  </span>
                  <span className={styles.recurringValue} aria-hidden="true">
                    {recurringValue(card.recurringPaid, card.recurringExpected)}
                  </span>
                </div>
              )}
              <div className={styles.stat}>
                <span className={styles.statLabel}>{t("budget.planner.stats.spent")}</span>
                <span className={cn(styles.statValue, left < 0 && styles.over)}>{format(card.spent, mainCurrency)}</span>
              </div>
              <div className={styles.stat}>
                <span className={styles.statLabel} aria-hidden="true">
                  {t("budget.planner.stats.limit")}
                </span>
                <PlanAmountField
                  className={styles.limitField}
                  value={card.target}
                  // A card without its own limit shows what its lines add up to
                  placeholder={card.target === null ? format(card.limit, mainCurrency) : undefined}
                  label={t("budget.planner.limitFor", { name: category.name })}
                  disabled={disabled}
                  onCommit={(amount) => onAmountChange(category.id, amount)}
                />
              </div>
              <div className={cn(styles.stat, styles.leftStat)}>
                <span className={styles.statLabel}>{t("budget.planner.stats.left")}</span>
                <span className={cn(styles.statValue, left < 0 && styles.over)}>{format(left, mainCurrency)}</span>
              </div>
            </div>
            <PlanProgressBar
              value={card.spent}
              max={card.limit}
              color={category.color}
              label={category.name}
              valueText={valueText(card.spent, card.limit)}
            />
          </div>

          {card.lines.length > 0 && (
            <AccordionContent role="group" className={styles.content}>
              <ul className={styles.lines}>
                {card.lines.map((line) => {
                  const lineLeft = line.target - line.spent;
                  return (
                    <li key={line.subcategory.id} className={styles.line}>
                      <div className={styles.lineHeader}>
                        <button
                          type="button"
                          className={styles.lineButton}
                          aria-label={t("budget.planner.openDetails", { name: line.subcategory.name })}
                          onClick={() => onOpen(line.subcategory.id)}
                        >
                          <OverflowTooltip content={line.subcategory.name}>
                            <span className={styles.subName}>{line.subcategory.name}</span>
                          </OverflowTooltip>
                        </button>
                        {line.recurring.length > 0 && (
                          <span
                            className={styles.lineRecurring}
                            role="note"
                            aria-label={recurringLabel(line.recurringPaid, line.recurringExpected)}
                          >
                            <Repeat aria-hidden="true" />
                            <span aria-hidden="true">{recurringValue(line.recurringPaid, line.recurringExpected)}</span>
                          </span>
                        )}
                        <span className={cn(styles.lineSpent, lineLeft < 0 && styles.over)}>
                          {format(line.spent, mainCurrency)}
                        </span>
                        <PlanAmountField
                          className={styles.lineLimit}
                          value={line.target}
                          label={t("budget.planner.limitFor", { name: line.subcategory.name })}
                          disabled={disabled}
                          onCommit={(amount) => onAmountChange(line.subcategory.id, amount)}
                        />
                      </div>
                      <div className={styles.lineProgress}>
                        <PlanProgressBar
                          size="sm"
                          value={line.spent}
                          max={line.target}
                          color={category.color}
                          label={line.subcategory.name}
                          valueText={valueText(line.spent, line.target)}
                        />
                        <span className={styles.lineLeft}>
                          {t("budget.planner.stats.left")}
                          <span className={cn(styles.lineLeftValue, lineLeft < 0 && styles.over)}>
                            {format(lineLeft, mainCurrency)}
                          </span>
                        </span>
                      </div>
                    </li>
                  );
                })}
              </ul>
            </AccordionContent>
          )}
        </AccordionItem>
      </Accordion>
    </section>
  );
};
