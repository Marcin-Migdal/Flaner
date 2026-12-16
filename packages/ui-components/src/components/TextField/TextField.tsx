import React, { useId, useRef, useCallback, useState } from "react";
import { ChevronDown, ChevronUp, Eye, EyeOff } from "lucide-react";
import { Input } from "../ui/input";
import { Field, FieldLabel, FieldDescription, FieldError } from "../ui/field";
import { cn } from "@flaner/shared/utils";
import { useUiTranslations } from "../../hooks/useUiTranslations";

export type TextFieldProps = Omit<React.ComponentPropsWithoutRef<"input">, "id"> & {
  id?: string;
  label?: string;
  description?: string;
  error?: string;
  incrementLabel?: string;
  decrementLabel?: string;
  onStep?: (direction: 1 | -1, nextValue: number) => void;
};

export const TextField = React.forwardRef<HTMLInputElement, TextFieldProps>(
  ({ label, description, error, id: customId, className, type, incrementLabel, decrementLabel, onStep, ...props }, ref) => {
    const { t } = useUiTranslations();
    const defaultId = useId();
    const inputId = customId || defaultId;
    const innerRef = useRef<HTMLInputElement | null>(null);

    const setRef = useCallback(
      (node: HTMLInputElement | null) => {
        innerRef.current = node;
        if (typeof ref === "function") {
          ref(node);
        } else if (ref) {
          ref.current = node;
        }
      },
      [ref],
    );

    const handleStep = (direction: 1 | -1) => {
      const input = innerRef.current;
      if (!input || props.disabled) return;

      const stepVal = props.step === "any" || !props.step ? 1 : Number(props.step);
      const minVal = props.min !== undefined ? Number(props.min) : -Infinity;
      const maxVal = props.max !== undefined ? Number(props.max) : Infinity;

      const currentVal = input.value === "" ? 0 : Number(input.value);
      if (isNaN(currentVal)) return;

      const stepStr = props.step?.toString() || "";
      const stepDecimals = stepStr.includes(".") ? (stepStr.split(".")[1]?.length || 0) : 0;
      let nextVal = currentVal + direction * stepVal;
      nextVal = Math.min(maxVal, Math.max(minVal, nextVal));
      nextVal = Number(nextVal.toFixed(Math.max(stepDecimals, 2)));

      if (onStep) {
        onStep(direction, nextVal);
        return;
      }

      // React tracks value setters internally on controlled inputs and ignores programmatic .value changes.
      // We call the native HTMLInputElement prototype setter to update the DOM node directly,
      // then dispatch synthetic 'input' and 'change' events so React forms (like react-hook-form) pick up the change.
      const nativeInputValueSetter = Object.getOwnPropertyDescriptor(
        window.HTMLInputElement.prototype,
        "value",
      )?.set;
      nativeInputValueSetter?.call(input, nextVal.toString());

      input.dispatchEvent(new Event("input", { bubbles: true }));
      input.dispatchEvent(new Event("change", { bubbles: true }));
    };

    const isNumber = type === "number";
    const isPassword = type === "password";
    const [isRevealed, setIsRevealed] = useState(false);
    const revealLabel = t(isRevealed ? "textField.hidePassword" : "textField.showPassword");
    const stepUpLabel = incrementLabel ?? t("textField.increment");
    const stepDownLabel = decrementLabel ?? t("textField.decrement");

    return (
      <Field data-invalid={!!error} className={className}>
        {label && <FieldLabel htmlFor={inputId}>{label}</FieldLabel>}
        <div className="relative w-full">
          <Input
            id={inputId}
            ref={setRef}
            type={isPassword && isRevealed ? "text" : type}
            className={cn(isNumber && "pr-8 font-mono", isPassword && "pr-10")}
            // Shown as text, a password must not be spell-checked (sent to a service) or capitalised by a phone
            {...(isPassword && { spellCheck: false, autoCapitalize: "none" })}
            {...props}
          />
          {isPassword && (
            <button
              type="button"
              disabled={props.disabled}
              onClick={() => setIsRevealed(!isRevealed)}
              className="absolute inset-y-0 right-0 flex w-10 cursor-pointer items-center justify-center rounded-r-lg text-muted-foreground transition-colors outline-none hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring disabled:cursor-not-allowed disabled:opacity-40"
              title={revealLabel}
              aria-label={revealLabel}
            >
              {isRevealed ? <EyeOff className="size-4" aria-hidden="true" /> : <Eye className="size-4" aria-hidden="true" />}
            </button>
          )}
          {isNumber && (
            <div className="absolute right-1 top-1 bottom-1 w-6 flex flex-col justify-center items-center border-l border-border/50 pl-0.5 select-none">
              <button
                type="button"
                tabIndex={-1}
                disabled={props.disabled}
                onClick={() => handleStep(1)}
                className="h-1/2 w-full flex items-center justify-center text-muted-foreground hover:text-foreground hover:bg-accent/60 rounded-xs transition-colors cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed"
                title={stepUpLabel}
                aria-label={stepUpLabel}
              >
                <ChevronUp className="size-3" />
              </button>
              <button
                type="button"
                tabIndex={-1}
                disabled={props.disabled}
                onClick={() => handleStep(-1)}
                className="h-1/2 w-full flex items-center justify-center text-muted-foreground hover:text-foreground hover:bg-accent/60 rounded-xs transition-colors cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed"
                title={stepDownLabel}
                aria-label={stepDownLabel}
              >
                <ChevronDown className="size-3" />
              </button>
            </div>
          )}
        </div>
        {description && <FieldDescription>{description}</FieldDescription>}
        {error && <FieldError>{error}</FieldError>}
      </Field>
    );
  },
);

TextField.displayName = "TextField";
export default TextField;

