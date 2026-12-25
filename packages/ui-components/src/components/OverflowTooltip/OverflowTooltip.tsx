import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from "../ui/tooltip";
import {
  cloneElement,
  useEffect,
  useRef,
  useState,
  type CSSProperties,
  type HTMLAttributes,
  type ReactElement,
  type ReactNode,
  type RefAttributes,
} from "react";
import { createPortal } from "react-dom";

export type OverflowTooltipProps = {
  /** The full text, shown while the child's text is cut off. */
  content: ReactNode;
  /** One element that truncates its text (or holds an input that does). */
  children: ReactElement<HTMLAttributes<HTMLElement> & RefAttributes<HTMLElement>>;
  /** The child already shows a shorter text (an amount without decimals): the tooltip opens although nothing is cut off. */
  isShortened?: boolean;
};

/** Radix's own hover delay before a tooltip opens. */
const OPEN_DELAY = 300;
/** Time to move the pointer from the text onto the tooltip. */
const CLOSE_DELAY = 100;

const isCutOff = (trigger: HTMLElement | null) => {
  const input = trigger?.querySelector("input");
  // Not while editing: the field shows its own text
  if (input && input === document.activeElement) return false;
  const field = input ?? trigger;
  if (!field) return false;
  // Or a part of the child is (a category path shortens its category); not a part hidden in some other way (sr-only)
  const elements = [field, ...Array.from(field.querySelectorAll("*"))];
  return elements.some((element) => {
    const { textOverflow, webkitLineClamp } = getComputedStyle(element);
    // Cut after a number of lines (line-clamp): the rest is below, not beside
    if (Number(webkitLineClamp) > 0) return element.scrollHeight > element.clientHeight;
    return (element === field || textOverflow === "ellipsis") && element.scrollWidth > element.clientWidth;
  });
};

/** What a tap on the text already does something in: there a tooltip would open on top of that action. */
const TAP_TARGET = "a, button, label, input, [role=button], [role=combobox], [data-row-toggle]";

const anchorBox = (trigger: HTMLElement): CSSProperties => {
  const { left, top, width, height } = trigger.getBoundingClientRect();
  return { position: "fixed", left, top, width, height, pointerEvents: "none" };
};

/**
 * A tooltip with the full text, opened only while the child (or the input inside it) is too narrow to show it,
 * or shows a shortened one (`isShortened`).
 * Radix mounts on the first opening only, at an invisible copy of the child's box, so a long list pays for plain
 * event handlers. On a touch screen a tap opens and closes it, unless the tap has another job there (a link, a
 * button, a row that opens). The child never moves in the tree: an inline field keeps its text and focus.
 */
export const OverflowTooltip = ({ content, children, isShortened = false }: OverflowTooltipProps) => {
  const triggerRef = useRef<HTMLElement>(null);
  const timer = useRef<number>(undefined);
  const pointerDown = useRef(false);
  // A tap: whether it started on an open tooltip (then it only closes it); `null` for a mouse or pen
  const tapStartedOpen = useRef<boolean | null>(null);
  const [open, setOpen] = useState(false);
  // Set on the first opening and kept, so a closing tooltip still plays its exit animation
  const [anchor, setAnchor] = useState<CSSProperties | null>(null);

  const schedule = (action: () => void, delay: number) => {
    window.clearTimeout(timer.current);
    timer.current = window.setTimeout(action, delay);
  };
  const show = () => {
    const trigger = triggerRef.current;
    if (!trigger || !(isShortened || isCutOff(trigger))) return;
    setAnchor(anchorBox(trigger));
    setOpen(true);
  };
  const close = () => {
    window.clearTimeout(timer.current);
    setOpen(false);
  };

  useEffect(() => () => window.clearTimeout(timer.current), []);
  // The anchor does not follow the text: close on any scroll, as Radix does
  useEffect(() => {
    if (!open) return;
    const onScroll = () => setOpen(false);
    window.addEventListener("scroll", onScroll, { capture: true, passive: true });
    return () => window.removeEventListener("scroll", onScroll, { capture: true });
  }, [open]);

  const { props } = children;
  const trigger = cloneElement(children, {
    // The child is a plain element with no ref of its own
    ref: triggerRef,
    onPointerEnter: (event) => {
      props.onPointerEnter?.(event);
      // Like Radix: no tooltip for a finger
      if (event.pointerType !== "touch") schedule(show, open ? 0 : OPEN_DELAY);
    },
    onPointerLeave: (event) => {
      props.onPointerLeave?.(event);
      // A lifted finger "leaves" the text: the tooltip it opened stays
      if (event.pointerType !== "touch") schedule(close, CLOSE_DELAY);
    },
    onPointerDown: (event) => {
      props.onPointerDown?.(event);
      pointerDown.current = true;
      tapStartedOpen.current = event.pointerType === "touch" ? open : null;
      const release = () => (pointerDown.current = false);
      document.addEventListener("pointerup", release, { once: true });
      document.addEventListener("pointercancel", release, { once: true });
      close();
    },
    onClick: (event) => {
      props.onClick?.(event);
      if (tapStartedOpen.current === false && !event.currentTarget.closest(TAP_TARGET)) show();
    },
    onFocus: (event) => {
      props.onFocus?.(event);
      // Keyboard focus only: a press closed it
      if (!pointerDown.current) show();
    },
    onBlur: (event) => {
      props.onBlur?.(event);
      // A press released outside the window sends no pointerup: the next focus may be the keyboard's
      pointerDown.current = false;
      close();
    },
  });

  return (
    <>
      {trigger}
      {anchor &&
        createPortal(
          <TooltipProvider delayDuration={0}>
            {/* Escape and an outside press close it through Radix; hovering it keeps it open */}
            <Tooltip open={open} onOpenChange={(next) => !next && close()}>
              <TooltipTrigger asChild>
                <span aria-hidden="true" style={anchor} />
              </TooltipTrigger>
              <TooltipContent
                onPointerEnter={() => window.clearTimeout(timer.current)}
                onPointerLeave={() => schedule(close, CLOSE_DELAY)}
              >
                {content}
              </TooltipContent>
            </Tooltip>
          </TooltipProvider>,
          document.body,
        )}
    </>
  );
};
