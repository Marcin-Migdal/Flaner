import type { NotificationAnswers, NotificationTargets, NotificationType } from "@flaner/shared/api";
import { MFE_NAMES } from "@flaner/shared/constants";
import { loadRemote } from "@module-federation/runtime";

type ByType<V> = Partial<Record<NotificationType, V>>;

/** Every MFE's expose `./{name}` (exporting `name`), merged. An MFE without it, or one that fails to load, adds nothing. */
const loadFromEveryMfe = async <V>(name: string): Promise<ByType<V>> => {
  const results = await Promise.allSettled(
    Object.values(MFE_NAMES).map((mfe) => loadRemote<Record<string, ByType<V>>>(`${mfe}/${name}`)),
  );
  return results.reduce<ByType<V>>(
    (merged, result) => (result.status === "fulfilled" ? { ...merged, ...result.value?.[name] } : merged),
    {},
  );
};

/**
 * Every MFE's notification targets (its `./notificationTargets` expose), merged, so an MFE's notifications open
 * nowhere instead of breaking the others when it fails to load.
 */
export const loadNotificationTargets = (): Promise<NotificationTargets> =>
  loadFromEveryMfe("notificationTargets");

/** Every MFE's invitations answered in place (its `./notificationAnswers` expose), merged the same way. */
export const loadNotificationAnswers = (): Promise<NotificationAnswers> =>
  loadFromEveryMfe("notificationAnswers");
