import { Plus, X } from "lucide-react";
import React, { useEffect, useId, useRef, useState } from "react";
import { useUiTranslations } from "../../hooks/useUiTranslations";
import { HelpTooltip, type HelpTooltipProps } from "../HelpTooltip";
import { Button } from "../ui/button";
import { Field, FieldError, FieldTitle } from "../ui/field";
import { Input } from "../ui/input";
import { keywordListBoxVariants, keywordListFieldStyles as styles } from "./KeywordListField.styles";

export type KeywordListFieldProps = {
  label: string;
  /** A "?" beside the label explaining how the keywords are used. */
  help?: HelpTooltipProps;
  value: string[];
  onChange: (keywords: string[]) => void;
  onBlur?: () => void;
  /** The typed text as the list keeps it (default: trimmed); an empty result is rejected. */
  normalize?: (text: string) => string;
  /** Shown while there are no keywords. */
  emptyText?: string;
  error?: string;
  disabled?: boolean;
};

/** The keyword being typed: at `index` of the list, or a new one when that is its length. */
type Draft = { index: number; text: string; isInvalid: boolean };

/**
 * A list of keywords as chips: click one to edit it in place, × removes it, "+" opens a field for a new one. Enter,
 * Add, leaving the field or submitting the form keeps the typed keyword; Escape drops it. A rejected one blocks the
 * submit.
 */
export const KeywordListField = React.forwardRef<HTMLDivElement, KeywordListFieldProps>(
  ({ label, help, value, onChange, onBlur, normalize = (text) => text.trim(), emptyText, error, disabled }, ref) => {
    const { t } = useUiTranslations();
    const labelId = useId();
    const errorId = useId();
    const [draft, setDraft] = useState<Draft | null>(null);
    const addRef = useRef<HTMLButtonElement>(null);
    const inputRef = useRef<HTMLInputElement>(null);
    const returnFocus = useRef(false);
    const draftIndex = draft?.index;

    useEffect(() => {
      if (draftIndex !== undefined) inputRef.current?.focus();
      // Closing the field by keyboard would lose the focus with it
      else if (returnFocus.current) addRef.current?.focus();
      returnFocus.current = false;
    }, [draftIndex]);

    const close = () => {
      returnFocus.current = true;
      setDraft(null);
    };

    const closeOnEscape = (event: React.KeyboardEvent) => {
      if (event.key === "Escape") close();
    };

    /** Keeps the typed keyword; `false` when it is rejected. */
    const commit = ({ index, text }: Draft) => {
      const keyword = normalize(text);
      if (!keyword) {
        setDraft({ index, text, isInvalid: true });
        return false;
      }
      onChange([...new Set([...value.slice(0, index), keyword, ...value.slice(index + 1)])]);
      return true;
    };

    /** Closes the field, keeping what was typed (a new keyword left blank is dropped); `false` when it is rejected. */
    const leave = (current: Draft) => {
      const isBlankNew = current.index >= value.length && !current.text.trim();
      if (!isBlankNew && !commit(current)) return false;
      setDraft(null);
      return true;
    };

    // Before the form's own submit handler, which would save the list without the typed keyword
    useEffect(() => {
      const form = inputRef.current?.form;
      if (!draft || !form) return undefined;
      const onSubmit = (event: SubmitEvent) => {
        if (leave(draft)) return;
        event.preventDefault();
        event.stopPropagation();
        inputRef.current?.focus();
      };
      form.addEventListener("submit", onSubmit, { capture: true });
      return () => form.removeEventListener("submit", onSubmit, { capture: true });
    });

    const renderDraft = (current: Draft) => (
      <div
        key="draft"
        data-slot="keyword-draft"
        className={styles.draft}
        onBlur={(event) => {
          const next = event.relatedTarget;
          if (event.currentTarget.contains(next)) return;
          // The submit keeps it: changing the list here could move the button from under the pointer
          if (next instanceof HTMLButtonElement && next.type === "submit") return;
          leave(current);
        }}
      >
        <Input
          ref={inputRef}
          className={styles.input}
          aria-label={t("keywordList.field")}
          aria-invalid={current.isInvalid}
          aria-describedby={current.isInvalid ? errorId : undefined}
          value={current.text}
          onChange={(event) => setDraft({ ...current, text: event.target.value, isInvalid: false })}
          onKeyDown={(event) => {
            closeOnEscape(event);
            if (event.key !== "Enter") return;
            event.preventDefault();
            if (commit(current)) close();
          }}
        />
        <Button type="button" variant="outline" size="sm" onKeyDown={closeOnEscape} onClick={() => commit(current) && close()}>
          {t("keywordList.confirm")}
        </Button>
      </div>
    );

    const message = draft?.isInvalid ? t("keywordList.invalid") : error;

    return (
      <Field data-invalid={!!message}>
        <div className={styles.labelRow}>
          <FieldTitle id={labelId}>{label}</FieldTitle>
          {help && <HelpTooltip {...help} />}
        </div>
        <div
          ref={ref}
          // A form focuses the list when it is invalid
          tabIndex={-1}
          role="group"
          aria-labelledby={labelId}
          aria-describedby={message ? errorId : undefined}
          className={keywordListBoxVariants({ empty: value.length === 0 && !draft, invalid: !!message })}
          onBlur={(event) => {
            if (!event.currentTarget.contains(event.relatedTarget)) onBlur?.();
          }}
        >
          {value.map((keyword, index) =>
            draft?.index === index ? (
              renderDraft(draft)
            ) : (
              <span key={keyword} className={styles.chip}>
                <button
                  type="button"
                  className={styles.chipText}
                  title={t("keywordList.edit", { keyword })}
                  disabled={disabled}
                  onClick={() => setDraft({ index, text: keyword, isInvalid: false })}
                >
                  {keyword}
                </button>
                <Button
                  type="button"
                  variant="ghost"
                  size="icon-xs"
                  className={styles.chipRemove}
                  aria-label={t("keywordList.remove", { keyword })}
                  disabled={disabled}
                  onClick={() => {
                    onChange(value.filter((existing) => existing !== keyword));
                    addRef.current?.focus();
                  }}
                >
                  <X aria-hidden="true" />
                </Button>
              </span>
            ),
          )}
          {value.length === 0 && !draft && emptyText && <span className={styles.empty}>{emptyText}</span>}
          {draft && draft.index >= value.length && renderDraft(draft)}
          {!draft && (
            <Button
              ref={addRef}
              type="button"
              variant="outline"
              size="icon-sm"
              aria-label={t("keywordList.add")}
              disabled={disabled}
              onClick={() => setDraft({ index: value.length, text: "", isInvalid: false })}
            >
              <Plus aria-hidden="true" />
            </Button>
          )}
        </div>
        {message && <FieldError id={errorId}>{message}</FieldError>}
      </Field>
    );
  },
);

KeywordListField.displayName = "KeywordListField";
