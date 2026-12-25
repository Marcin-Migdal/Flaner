import type { WaitingItem, WaitingItemKind } from "@flaner/shared/types";
import type { FilterChipsProps } from "@flaner/ui-components";
import { useState } from "react";
import { useTranslation } from "react-i18next";

const KINDS: WaitingItemKind[] = ["invitation", "event", "settlement"];

type Choice = WaitingItemKind | "all";

/**
 * The filter of "Waiting for you" by kind, never saved. `chips` are there from two kinds up; the choice goes back to
 * all once nothing of the chosen kind waits, or only that kind does.
 */
export const useWaitingFilter = (items: WaitingItem[], isEnabled = true) => {
  const { t } = useTranslation("common");
  const [choice, setChoice] = useState<Choice>("all");

  const kinds = KINDS.filter((kind) => items.some((item) => item.kind === kind));
  const hasChips = isEnabled && kinds.length > 1;
  const isStale = choice !== "all" && !(hasChips && kinds.includes(choice));
  if (isStale) setChoice("all");
  const value = isStale ? "all" : choice;

  const optionOf = (option: Choice) => ({
    value: option,
    label: t(`start.widgets.waiting.filter.${option}`),
    count: option === "all" ? items.length : items.filter(({ kind }) => kind === option).length,
  });
  const chips: FilterChipsProps<Choice> | undefined = hasChips
    ? {
        label: t("start.widgets.waiting.filter.label"),
        options: [optionOf("all"), ...kinds.map(optionOf)],
        value,
        onValueChange: setChoice,
      }
    : undefined;

  return { chips, shown: value === "all" ? items : items.filter(({ kind }) => kind === value) };
};
