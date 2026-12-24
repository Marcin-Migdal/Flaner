/** An event in the Scheduler; absolute, because Start is under no app's route */
export const eventLink = (id: string) => ({ pathname: "/planning/scheduling", hash: id });
