/**
 * The contract between Start (`core`) and the form of a quick action, the default export of an app's own exposed
 * module. An older `core` runs with newer apps and the other way round, so every prop is optional and is never
 * renamed, removed or given another meaning.
 *
 * Start loads the module on the first click, shows a dialog with the action's name while it loads or when it failed,
 * and keeps the form mounted once closed. The form draws its own dialog, resets it at every opening, asks to be
 * closed after a save and throws only when it cannot be shown at all.
 *
 * Start is under no app's route, so links and navigation are absolute.
 */
export type QuickActionFormProps = {
  open?: boolean;
  /** `false` after a save or when the user closes the form */
  onOpenChange?: (open: boolean) => void;
};
