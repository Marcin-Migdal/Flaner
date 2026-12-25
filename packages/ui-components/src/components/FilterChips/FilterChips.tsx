import * as React from "react";
import { cn } from "@flaner/shared/utils";
import { OverflowTooltip } from "../OverflowTooltip";
import { filterChipsStyles as styles, filterChipVariants } from "./FilterChips.styles";

export type FilterChipsProps<Value extends string> = Omit<React.ComponentProps<"div">, "children"> & {
  /** What the chips filter, for a screen reader. */
  label: string;
  /** `count`: how many items the filter leaves, shown as "Label (N)". */
  options: { value: Value; label: string; count?: number }[];
  value: Value;
  onValueChange: (value: Value) => void;
};

/** One-of-many filter above a list; "all" is an option like the others. The chips wrap, none is hidden. */
export function FilterChips<Value extends string>({ label, options, value, onValueChange, className, ...props }: FilterChipsProps<Value>) {
  return (
    <div data-slot="filter-chips" role="group" aria-label={label} className={cn(styles.root, className)} {...props}>
      {options.map((option) => (
        <button
          key={option.value}
          type="button"
          aria-label={option.count === undefined ? undefined : `${option.label} (${option.count})`}
          aria-pressed={option.value === value}
          className={filterChipVariants({ selected: option.value === value })}
          onClick={() => onValueChange(option.value)}
        >
          <OverflowTooltip content={option.label}>
            <span className={styles.label}>{option.label}</span>
          </OverflowTooltip>
          {option.count !== undefined && <span className={styles.count}> ({option.count})</span>}
        </button>
      ))}
    </div>
  );
}
