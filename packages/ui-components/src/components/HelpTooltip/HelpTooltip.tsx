import { CircleQuestionMark } from "lucide-react";
import { useState } from "react";
import { Button } from "../ui/button";
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from "../ui/tooltip";
import { helpTooltipStyles as styles } from "./HelpTooltip.styles";

export type HelpTooltipProps = {
  /** The button's accessible name, e.g. "How payee keywords match". */
  label: string;
  /** The explanation the tooltip shows. */
  text: string;
};

/** A quiet "?" beside a field's label that explains it in a tooltip (hover, focus or tap). */
export const HelpTooltip = ({ label, text }: HelpTooltipProps) => {
  const [open, setOpen] = useState(false);

  return (
    <TooltipProvider delayDuration={300}>
      <Tooltip open={open} onOpenChange={setOpen}>
        <TooltipTrigger
          asChild
          onClick={(event) => {
            // Radix closes a tooltip on click and never opens it by touch: a tap opens it here
            event.preventDefault();
            setOpen(true);
          }}
        >
          <Button type="button" variant="ghost" size="icon-xs" className={styles.trigger} aria-label={label}>
            <CircleQuestionMark aria-hidden="true" className={styles.icon} />
          </Button>
        </TooltipTrigger>
        <TooltipContent className={styles.content}>{text}</TooltipContent>
      </Tooltip>
    </TooltipProvider>
  );
};
