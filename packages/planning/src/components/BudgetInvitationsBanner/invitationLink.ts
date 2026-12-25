/** `?invitation={accountId}` opens the terms of that invitation at once ("Check" in "Waiting for you" on Start). */
export const INVITATION_PARAM = "invitation";

/** The terms of an account invitation; absolute, because Start is under no app's route */
export const invitationLink = (accountId: string) => ({
  pathname: "/planning/budget/settings",
  search: `?${INVITATION_PARAM}=${accountId}`,
});
