import type { QuickActionCheckProps } from "@flaner/shared/types";
import { Suspense, useCallback, useState } from "react";
import { lazyProvider } from "../../../../../../mf";
import type { FormQuickAction } from "../../../../../../quickActionRegistry";
import { QuickActionErrorBoundary } from "../QuickActionForm/QuickActionErrorBoundary";

type QuickActionCheckHostProps = {
  /** From the action's `check` */
  module: string;
  app: FormQuickAction["app"];
  /** Stable between renders */
  onReasonChange: (module: string, reason: string | undefined) => void;
};

/** Runs an app's check of its quick actions. Draws nothing, also when it fails: then nothing is known. */
export const QuickActionCheck = ({ app, module, onReasonChange }: QuickActionCheckHostProps) => {
  const [Check] = useState(() => lazyProvider<QuickActionCheckProps>(app, module));
  const report = useCallback((reason: string | undefined) => onReasonChange(module, reason), [module, onReasonChange]);
  return (
    <QuickActionErrorBoundary operation={module} fallback={null}>
      <Suspense fallback={null}>
        <Check onReasonChange={report} />
      </Suspense>
    </QuickActionErrorBoundary>
  );
};
