export type LanguageType = "pl" | "en";

/** Public profile stored in `users/{uid}`, readable by every signed-in user — never put private data here. */
export type UserProfile = {
  avatarUrl: string;
  language: LanguageType;
  username: string;
  usernameLower: string;
  darkMode: boolean;
  uid: string;
  /** Spooler setting (grams of filament wasted at every print start); unset until the user saves it. */
  startupWaste?: number;
  /** Folded navigation sections (keys such as `planning`); unset = everything unfolded. */
  navCollapsed?: string[];
};

/** The signed-in user: their profile plus private data that only Firebase Auth holds. */
export type UserType = UserProfile & {
  email: string;
  /** ISO timestamp; missing when Firebase Auth does not say. */
  accountCreatedAt?: string;
};

export type SearchedUserType = UserProfile & { invited: boolean; isFriend: boolean };

export * from "./navigation";
export * from "./api";
export * from "./money";
export * from "./widget";
export * from "./quickAction";
export * from "./waitingItem";

import "@tanstack/react-query";

declare module "@tanstack/react-query" {
  interface Register {
    mutationMeta: {
      successMessageKey?: string;
      errorMessageKey?: string;
      /** The caller shows its own error toast (e.g. "No connection" with Retry); the global handler only logs. */
      skipErrorToast?: boolean;
    };
    queryMeta: {
      errorMessageKey?: string;
      /** The view shows the failure itself; the global handler only logs. */
      skipErrorToast?: boolean;
      /** Loaded for a widget on Start: its frame shows the failure, so there is no toast; both ids become Sentry tags. */
      widget?: { id: string; remote: string };
    };
  }
}
