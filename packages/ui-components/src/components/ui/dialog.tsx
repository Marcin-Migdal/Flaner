import * as React from "react"
import { Dialog as DialogPrimitive } from "radix-ui"

import { cn } from "@flaner/shared/utils";
import { Button } from "./button"
import { XIcon } from "lucide-react"
import { useUiTranslations } from "../../hooks/useUiTranslations"

/** Lets `DialogHeader` take over the corner close button, so it stays visible while the body scrolls. */
const DialogCloseContext = React.createContext<{ closeLabel?: string; setInHeader: (inHeader: boolean) => void } | null>(null)

/** The phone sheet keeps the height it opened with (a search must not shrink it while typing), but never grows past the screen. */
const keepOpeningHeightOnPhone = (node: HTMLDivElement | null) => {
  if (node && typeof window !== "undefined" && window.matchMedia("(max-width: 639px)").matches) {
    node.style.minHeight = `min(${node.offsetHeight}px, calc(100dvh - 40px))`
  }
}

function DialogCloseButton({ closeLabel, className }: { closeLabel?: string; className?: string }) {
  const { t } = useUiTranslations()
  return (
    <DialogPrimitive.Close data-slot="dialog-close" asChild>
      <Button variant="ghost" className={cn("absolute top-2 right-2", className)} size="icon-sm">
        <XIcon />
        <span className="sr-only">{closeLabel ?? t("close")}</span>
      </Button>
    </DialogPrimitive.Close>
  )
}

function Dialog({
  ...props
}: React.ComponentProps<typeof DialogPrimitive.Root>) {
  return <DialogPrimitive.Root data-slot="dialog" {...props} />
}

function DialogTrigger({
  ...props
}: React.ComponentProps<typeof DialogPrimitive.Trigger>) {
  return <DialogPrimitive.Trigger data-slot="dialog-trigger" {...props} />
}

function DialogPortal({
  ...props
}: React.ComponentProps<typeof DialogPrimitive.Portal>) {
  return <DialogPrimitive.Portal data-slot="dialog-portal" {...props} />
}

function DialogClose({
  ...props
}: React.ComponentProps<typeof DialogPrimitive.Close>) {
  return <DialogPrimitive.Close data-slot="dialog-close" {...props} />
}

function DialogOverlay({
  className,
  ...props
}: React.ComponentProps<typeof DialogPrimitive.Overlay>) {
  return (
    <DialogPrimitive.Overlay
      data-slot="dialog-overlay"
      className={cn(
        "fixed inset-0 isolate z-50 bg-scrim/10 duration-100 supports-backdrop-filter:backdrop-blur-xs data-open:animate-in data-open:fade-in-0 data-closed:animate-out data-closed:fade-out-0",
        className
      )}
      {...props}
    />
  )
}

function DialogContent({
  className,
  children,
  showCloseButton = true,
  closeLabel,
  onOpenAutoFocus,
  onPointerDownOutside,
  onInteractOutside,
  ...props
}: React.ComponentProps<typeof DialogPrimitive.Content> & {
  showCloseButton?: boolean
  /** Accessible name of the corner close button; defaults to `ui:close` (translated). */
  closeLabel?: string
}) {
  const [closeInHeader, setInHeader] = React.useState(false)
  const close = React.useMemo(() => ({ closeLabel, setInHeader }), [closeLabel])
  return (
    <DialogPortal>
      <DialogOverlay />
      <DialogPrimitive.Content
        data-slot="dialog-content"
        ref={keepOpeningHeightOnPhone}
        onOpenAutoFocus={(e) => {
          if (typeof window !== "undefined" && window.matchMedia("(max-width: 768px)").matches) {
            e.preventDefault();
          }
          onOpenAutoFocus?.(e);
        }}
        onPointerDownOutside={(e) => {
          const target = e.target;
          if (target instanceof Element && target.closest('[class*="react-select"], [class*="-menu"], [data-radix-popper-content-wrapper]')) {
            e.preventDefault();
          }
          onPointerDownOutside?.(e);
        }}
        onInteractOutside={(e) => {
          const target = e.target;
          if (target instanceof Element && target.closest('[class*="react-select"], [class*="-menu"], [data-radix-popper-content-wrapper]')) {
            e.preventDefault();
          }
          onInteractOutside?.(e);
        }}
        className={cn(
          // max-h: a dialog taller than the screen scrolls; its header and footer are sticky, so the title and the buttons stay visible
          // minmax(0, 1fr): the column shrinks to the dialog, so long text truncates instead of widening it
          // Light theme: the page background (form fields and cards inside are white); dark keeps the raised surface
          "fixed inset-0 m-auto h-fit max-h-[calc(100dvh-1rem)] overflow-y-auto z-50 grid w-full grid-cols-[minmax(0,1fr)] max-w-[calc(100%-2rem)] gap-4 rounded-xl bg-background p-4 text-sm text-popover-foreground ring-1 ring-foreground/10 duration-100 outline-none sm:max-w-sm dark:bg-popover data-open:animate-in data-open:fade-in-0 data-open:zoom-in-95 data-closed:animate-out data-closed:fade-out-0 data-closed:zoom-out-95",
          // Phone: a bottom sheet as tall as its content, at most the screen minus 40px
          "max-sm:top-auto max-sm:m-0 max-sm:max-h-[calc(100dvh-40px)] max-sm:max-w-none max-sm:rounded-b-none max-sm:data-open:zoom-in-100 max-sm:data-open:slide-in-from-bottom-10 max-sm:data-closed:zoom-out-100 max-sm:data-closed:slide-out-to-bottom-10",
          className
        )}
        {...props}
      >
        <DialogCloseContext.Provider value={showCloseButton ? close : null}>{children}</DialogCloseContext.Provider>
        {showCloseButton && !closeInHeader && <DialogCloseButton closeLabel={closeLabel} />}
      </DialogPrimitive.Content>
    </DialogPortal>
  )
}

function DialogHeader({ className, children, ...props }: React.ComponentProps<"div">) {
  const close = React.useContext(DialogCloseContext)
  React.useLayoutEffect(() => {
    if (!close) return undefined
    close.setInHeader(true)
    return () => close.setInHeader(false)
  }, [close])
  return (
    <div
      data-slot="dialog-header"
      className={cn(
        // Full width, a line under the title; sticks to the top while the body scrolls
        // (the offset is the dialog's padding: sticky counts from inside it)
        "sticky -top-4 z-10 -mx-4 -mt-4 flex flex-col gap-2 border-b bg-background p-4 dark:bg-popover",
        className
      )}
      {...props}
    >
      {children}
      {close && <DialogCloseButton closeLabel={close.closeLabel} />}
    </div>
  )
}

function DialogFooter({
  className,
  showCloseButton = false,
  children,
  ...props
}: React.ComponentProps<"div"> & {
  showCloseButton?: boolean
}) {
  const { t } = useUiTranslations()
  return (
    <div
      data-slot="dialog-footer"
      className={cn(
        // Same background as the dialog, a line above; buttons side by side on the right, sticky at the bottom while the body scrolls
        "sticky -bottom-4 z-10 -mx-4 -mb-4 flex flex-wrap justify-end gap-2 border-t bg-background px-4 py-2.5 dark:bg-popover",
        // No body between them: the header's line is the only one, without the grid gap
        "[[data-slot=dialog-header]+&]:-mt-4 [[data-slot=dialog-header]+&]:border-t-0",
        className
      )}
      {...props}
    >
      {children}
      {showCloseButton && (
        <DialogPrimitive.Close asChild>
          <Button variant="outline">{t("close")}</Button>
        </DialogPrimitive.Close>
      )}
    </div>
  )
}

function DialogTitle({
  className,
  ...props
}: React.ComponentProps<typeof DialogPrimitive.Title>) {
  return (
    <DialogPrimitive.Title
      data-slot="dialog-title"
      className={cn(
        // A long title wraps; its lines get room and stay clear of the corner close button
        "pr-6 font-heading text-base leading-snug font-medium [overflow-wrap:anywhere]",
        className
      )}
      {...props}
    />
  )
}

function DialogDescription({
  className,
  ...props
}: React.ComponentProps<typeof DialogPrimitive.Description>) {
  return (
    <DialogPrimitive.Description
      data-slot="dialog-description"
      className={cn(
        "text-sm text-muted-foreground [overflow-wrap:anywhere] *:[a]:underline *:[a]:underline-offset-3 *:[a]:hover:text-foreground",
        className
      )}
      {...props}
    />
  )
}

export {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogOverlay,
  DialogPortal,
  DialogTitle,
  DialogTrigger,
}
