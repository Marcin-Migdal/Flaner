import { useId, type ComponentType } from "react";
import { segmentedToggleStyles as styles } from "./SegmentedToggle.styles";

export type SegmentedToggleOption<TValue extends string> = {
  value: TValue;
  label: string;
  icon?: ComponentType<{ className?: string }>;
};

export type SegmentedToggleProps<TValue extends string> = {
  label: string;
  value: TValue;
  options: SegmentedToggleOption<TValue>[];
  onChange: (value: TValue) => void;
};

/** A labelled row with one choice out of a few, all visible; native radios, so arrow keys work. */
export function SegmentedToggle<TValue extends string>({ label, value, options, onChange }: SegmentedToggleProps<TValue>) {
  const id = useId();

  return (
    <div role="group" aria-labelledby={id} className={styles.root}>
      <span id={id} className={styles.label}>
        {label}
      </span>
      <div className={styles.track}>
        {options.map(({ value: option, label: optionLabel, icon: Icon }) => (
          <label key={option} className={styles.option}>
            <input
              type="radio"
              className="sr-only"
              name={id}
              value={option}
              checked={option === value}
              onChange={() => onChange(option)}
            />
            {Icon && <Icon className="size-4" />}
            {optionLabel}
          </label>
        ))}
      </div>
    </div>
  );
}

export default SegmentedToggle;
