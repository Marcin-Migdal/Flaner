import React, { useRef, useState } from "react";
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from "@flaner/ui-components";
import { clampedTextStyles as styles } from "./ClampedText.styles";
import { cn } from "@flaner/shared/utils";

type ClampedTextProps = {
  children: string;
  className?: string;
};

/**
 * Text cut off after two lines, with the full text in a tooltip (hover or tap) only while it is cut off.
 * `OverflowTooltip` covers one-line text only: it looks for a horizontal overflow.
 */
export const ClampedText: React.FC<ClampedTextProps> = ({ children, className }) => {
  const [open, setOpen] = useState(false);
  const textRef = useRef<HTMLSpanElement>(null);
  const isCutOff = () => Boolean(textRef.current && textRef.current.scrollHeight > textRef.current.clientHeight);

  return (
    <TooltipProvider delayDuration={300}>
      <Tooltip open={open} onOpenChange={(next) => setOpen(next && isCutOff())}>
        <TooltipTrigger
          asChild
          onClick={(event) => {
            // Radix never opens a tooltip by touch: a tap opens it here
            event.preventDefault();
            setOpen(isCutOff());
          }}
        >
          <span ref={textRef} className={cn(styles.text, className)}>
            {children}
          </span>
        </TooltipTrigger>
        <TooltipContent className={styles.tooltip}>{children}</TooltipContent>
      </Tooltip>
    </TooltipProvider>
  );
};

export default ClampedText;
