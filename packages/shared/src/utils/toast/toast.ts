import type { ReactElement } from "react";
import { toast as sonnerToast } from "sonner";

export type ToastOptions = {
  /** Only for `failure`: the same id replaces the toast instead of stacking, and `dismiss` takes it away */
  id?: string;
  description?: string;
  duration?: number;
  action?: { label: string; onClick: () => void };
}

export const toast = {
  // `id: message`: the same success again (e.g. "Accept all" over many items) replaces the toast instead of stacking;
  // failures stack, each may carry its own Retry
  success: (message: string, options?: ToastOptions) => {
    sonnerToast.success(message, {
      id: message,
      description: options?.description,
      duration: options?.duration,
    });
  },
  failure: (message: string, options?: ToastOptions) => {
    sonnerToast.error(message, {
      id: options?.id,
      description: options?.description,
      duration: options?.duration,
      action: options?.action,
    });
  },
  attention: (message: string, options?: ToastOptions) => {
    sonnerToast.warning(message, {
      description: options?.description,
      duration: options?.duration,
    });
  },
  /** Returns the id to `dismiss` it by. */
  message: (message: string, options?: ToastOptions) =>
    sonnerToast(message, {
      description: options?.description,
      duration: options?.duration,
      action: options?.action,
    }),
  /** Fully custom content (e.g. a clickable card); the same `id` replaces instead of stacking a duplicate. */
  custom: (render: (id: string | number) => ReactElement, options?: { id?: string; duration?: number }) => {
    sonnerToast.custom(render, { id: options?.id, duration: options?.duration });
  },
  dismiss: (id: string | number) => {
    sonnerToast.dismiss(id);
  },
};

export default toast;
