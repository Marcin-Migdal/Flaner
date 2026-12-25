import { useMoneyFormatter } from "@flaner/shared/hooks";
import { fromMinorUnits, type VariantProps } from "@flaner/shared/utils";
import { OverflowTooltip } from "@flaner/ui-components";
import { createContext, useContext, useLayoutEffect, useRef, useState, type ReactNode } from "react";
import { useHiddenAmounts } from "../../hooks/useHiddenAmounts";
import { usePlanningTranslations } from "../../hooks/usePlanningTranslations";
import { budgetAmountVariants } from "./BudgetAmounts.styles";

/** How a group writes its amounts, from the best. `tight` also takes a smaller font; `short` is "2.9M". */
const LEVELS = ["full", "rounded", "tight", "short"] as const;
type Level = (typeof LEVELS)[number];

const LevelContext = createContext<Level>("full");

const isCut = (element: Element) => element.scrollWidth > element.clientWidth;

const FittingGroup = ({ className, children }: { className?: string; children: ReactNode }) => {
  const ref = useRef<HTMLDivElement>(null);
  // An object, so that starting over from the first step measures again as well
  const [fit, setFit] = useState({ step: 0 });

  // Before it is painted: one step down while something is cut. A label only drops the decimals
  useLayoutEffect(() => {
    if (fit.step === LEVELS.length - 1) return;
    const parts = ref.current?.querySelectorAll(fit.step === 0 ? "[data-fit]" : "[data-fit=amount]") ?? [];
    if ([...parts].some(isCut)) setFit({ step: fit.step + 1 });
  }, [fit]);

  // Another width starts over from the full amounts
  useLayoutEffect(() => {
    const element = ref.current;
    if (!element) return;
    let width = element.clientWidth;
    const observer = new ResizeObserver(() => {
      if (element.clientWidth === width) return;
      width = element.clientWidth;
      setFit({ step: 0 });
    });
    observer.observe(element);
    return () => observer.disconnect();
  }, []);

  const level = LEVELS[fit.step] ?? "full";
  return (
    // `data-level`: what stands beside the amounts can give way too (`in-data-[level=short]:`)
    <div ref={ref} data-level={level} className={className}>
      <LevelContext value={level}>{children}</LevelContext>
    </div>
  );
};

export type BudgetAmountGroupProps = {
  /** Every amount in the group: a change measures it anew */
  amounts: number[];
  className?: string;
  children: ReactNode;
};

/**
 * Amounts that are written alike: when one of them does not fit, all of them drop the decimals (spec #399), and in the
 * extreme get smaller and shorter, because an amount is never cut. Mark a label that shares its row with an amount
 * with `data-fit="label"`: the decimals go before it is cut.
 */
export const BudgetAmountGroup = ({ amounts, ...props }: BudgetAmountGroupProps) => {
  const { i18n } = usePlanningTranslations();
  const isHidden = useHiddenAmounts();
  return <FittingGroup key={[i18n.language, isHidden, ...amounts].join()} {...props} />;
};

const SHORTENED: Record<Level, Intl.NumberFormatOptions> = {
  full: {},
  rounded: { maximumFractionDigits: 0 },
  tight: { maximumFractionDigits: 0 },
  short: { notation: "compact" },
};

export type BudgetAmountProps = Omit<VariantProps<typeof budgetAmountVariants>, "level"> & {
  /** In minor units */
  value: number;
  currency: string;
};

/**
 * One amount of a Budget widget, inside a `BudgetAmountGroup`: "•••" while the amounts are hidden, otherwise as long as
 * the group allows, with the full amount in a tooltip when it is shortened.
 */
export const BudgetAmount = ({ value, currency, size, tone }: BudgetAmountProps) => {
  const { t, i18n } = usePlanningTranslations();
  const { format } = useMoneyFormatter();
  const level = useContext(LevelContext);
  const isHidden = useHiddenAmounts();

  if (isHidden) {
    return (
      <span role="img" aria-label={t("budgetWidget.amountHidden")} className={budgetAmountVariants({ size, tone })}>
        •••
      </span>
    );
  }

  const full = format(value, currency);
  const isShortened = level !== "full";
  const text = isShortened
    ? // `|| 0`: no "-0" for a few cents
      new Intl.NumberFormat(i18n.language, { style: "currency", currency, ...SHORTENED[level] }).format(Math.round(fromMinorUnits(value)) || 0)
    : full;
  return (
    <OverflowTooltip content={full} isShortened={isShortened}>
      <span data-fit="amount" className={budgetAmountVariants({ size, tone, level })}>
        {text}
      </span>
    </OverflowTooltip>
  );
};
