import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from "@flaner/ui-components";
import { type ReactElement, type ReactNode, useRef, useState } from "react";

export type OverflowTooltipProps = {
  /** The full text, shown while the child's text is cut off. */
  content: ReactNode;
  /** One element that truncates its text (or holds an input that does). */
  children: ReactElement;
};

/** A tooltip with the full text, opened only while the child (or the input inside it) is too narrow to show it. */
export const OverflowTooltip = ({ content, children }: OverflowTooltipProps) => {
  const [open, setOpen] = useState(false);
  const triggerRef = useRef<HTMLElement>(null);

  const isCutOff = () => {
    const trigger = triggerRef.current;
    const field = trigger?.querySelector("input") ?? trigger;
    // Not while editing: the field shows its own text
    return !!field && field !== document.activeElement && field.scrollWidth > field.clientWidth;
  };

  return (
    <TooltipProvider delayDuration={300}>
      <Tooltip open={open} onOpenChange={(next) => setOpen(next && isCutOff())}>
        <TooltipTrigger
          asChild
          // The trigger is the child (any element), not the button the type assumes
          ref={(node: HTMLElement | null) => {
            triggerRef.current = node;
          }}
        >
          {children}
        </TooltipTrigger>
        <TooltipContent>{content}</TooltipContent>
      </Tooltip>
    </TooltipProvider>
  );
};
