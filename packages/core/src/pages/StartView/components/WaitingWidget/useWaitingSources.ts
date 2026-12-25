import { MFE_NAMES, type MfeName } from "@flaner/shared/constants";
import type { WaitingItem, WaitingItemsProps } from "@flaner/shared/types";
import { useCallback, useEffect, useEffectEvent, useState } from "react";
import { renewableProvider, type RenewableProvider } from "../../../../mf";

export type WaitingSource = { app: MfeName; provider: RenewableProvider<WaitingItemsProps> };

const SOURCES = [MFE_NAMES.COMMUNITY, MFE_NAMES.PLANNING].map(
  (app): WaitingSource => ({ app, provider: renewableProvider<WaitingItemsProps>(app, "WaitingItems") }),
);

/** How long the skeleton waits for the apps; without a connection only for what is saved on the device */
const WAIT = { online: 8000, offline: 1000 };

/** What an app has said so far: its items, an error, or neither while it is still loading */
export type WaitingAnswerState = { items?: WaitingItem[]; error?: Error };
type SourceState = WaitingAnswerState & { attempt: number };

const FIRST_STATE: SourceState = { attempt: 0 };

/** Gathers the items of the apps for "Waiting for you": waits for all of them, but not for ever, and asks again. */
export const useWaitingSources = (isOffline: boolean) => {
  const [states, setStates] = useState<Partial<Record<MfeName, SourceState>>>({});
  const [isOverdue, setIsOverdue] = useState(false);
  /** The apps that had not answered when the first items were shown; undefined until then */
  const [lateApps, setLateApps] = useState<MfeName[]>();

  const sources = SOURCES.map((source) => {
    const { attempt, items, error } = states[source.app] ?? FIRST_STATE;
    // Offline, nothing waiting may only mean that nothing is saved on this device
    return { ...source, attempt, error, items: isOffline && items?.length === 0 ? undefined : items };
  });
  const isPending = sources.some(({ items, error }) => !items && !error);
  const isAnyKnown = sources.some(({ items }) => items);
  const isShown = isAnyKnown && (lateApps !== undefined || !isPending || isOverdue);
  if (isShown && !lateApps && sources.some(({ items }) => items?.length)) setLateApps(sources.filter(({ items }) => !items).map(({ app }) => app));

  // Back online with nothing listed yet: the apps are asked again (see `WidgetBody`), so the wait starts anew
  const [wasOffline, setWasOffline] = useState(isOffline);
  if (wasOffline !== isOffline) {
    setWasOffline(isOffline);
    if (!isOffline && !lateApps) setIsOverdue(false);
  }

  const missing = sources.filter(({ items }) => !items);
  const attempts = sources.reduce((sum, { attempt }) => sum + attempt, 0);
  useEffect(() => {
    if (!isPending) return;
    const timer = window.setTimeout(() => setIsOverdue(true), isOffline ? WAIT.offline : WAIT.online);
    return () => window.clearTimeout(timer);
  }, [isPending, isOffline, attempts]);

  const onAnswer = useCallback(
    (app: MfeName, answer: WaitingAnswerState) =>
      setStates((current) => ({ ...current, [app]: { ...answer, attempt: current[app]?.attempt ?? 0 } })),
    [],
  );

  /** Mounts the modules of these apps anew */
  const restart = (apps: WaitingSource[]) => {
    setIsOverdue(false);
    setStates((current) => {
      const restarted = apps.map(({ app }): [MfeName, SourceState] => [app, { attempt: (current[app]?.attempt ?? 0) + 1 }]);
      return { ...current, ...Object.fromEntries(restarted) };
    });
  };

  // What failed without a connection is asked for again once it is back
  const restartFailed = useEffectEvent(() => restart(sources.filter(({ error }) => error)));
  const hasFailed = sources.some(({ error }) => error);
  useEffect(() => {
    if (!hasFailed) return;
    const onOnline = () => restartFailed();
    window.addEventListener("online", onOnline);
    return () => window.removeEventListener("online", onOnline);
  }, [hasFailed]);

  const itemsOf = (isLate: boolean) =>
    sources.flatMap(({ app, items }) => (items && !!lateApps?.includes(app) === isLate ? items : []));

  return {
    sources,
    onAnswer,
    isShown,
    /** Items to order together, and those of an app that came late, which go below them */
    items: itemsOf(false),
    lateItems: itemsOf(true),
    isPartial: missing.length > 0,
    isRetrying: isPending && !isOverdue,
    retry: () => {
      missing.forEach(({ provider, error }) => !error && provider.renew());
      restart(missing);
    },
    /** Set when no app could be loaded */
    failure: sources.every(({ error }) => error) ? sources[0].error : undefined,
  };
};
