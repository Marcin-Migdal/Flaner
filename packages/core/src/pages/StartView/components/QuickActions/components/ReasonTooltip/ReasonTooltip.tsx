import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from "@flaner/ui-components";
import { useState, type ReactElement } from "react";

type ReasonTooltipProps = {
  /** Without it the child works as if it stood alone */
  reason?: string;
  side?: "top" | "bottom";
  /** A button or a menu item; it stays mounted when the reason comes or goes */
  children: ReactElement;
};

/** Says on hover, focus or a tap why the action cannot be used, and keeps its click from doing anything. */
export const ReasonTooltip = ({ reason, side, children }: ReasonTooltipProps) => {
  const [open, setOpen] = useState(false);
  return (
    <TooltipProvider delayDuration={300}>
      <Tooltip open={open && !!reason} onOpenChange={setOpen}>
        <TooltipTrigger
          asChild
          onClick={(event) => {
            if (!reason) return;
            // Radix closes a tooltip on click and never opens it by touch: a tap opens it here. It also keeps More open.
            event.preventDefault();
            setOpen(true);
          }}
        >
          {children}
        </TooltipTrigger>
        {/* Gone with the reason: a closing animation would show an empty box */}
        {reason && <TooltipContent side={side} align="start">{reason}</TooltipContent>}
      </Tooltip>
    </TooltipProvider>
  );
};
