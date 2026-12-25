import type { SplitGroup } from "../../api/splits/types";
import type { Debt } from "../../utils/debtSimplification";
import { getUserBalances, getUserStanding, sortDebtsForUser } from "../../utils/splitLedger";

export type CurrencyAmount = { currency: string; amount: number };

/** A debt between the user and another person */
export type UserDebt = Debt & { personId: string; isOwn: boolean };

export type UnsettledGroup = {
  id: string;
  name: string;
  /** The user's balance per currency, the main currency first; a zero when their debts cancel out */
  balances: CurrencyAmount[];
  /** The user's debts, those they pay first (`isOwn`) */
  debts: UserDebt[];
};

export type SplitsOverview = {
  /** What the user owes and is owed in all split groups, per currency, the main currency first */
  owes: CurrencyAmount[];
  isOwed: CurrencyAmount[];
  /** The currency of a total with nothing in it */
  mainCurrency: string;
  /** Split groups where the user owes or is owed, the largest balance first */
  groups: UnsettledGroup[];
};

/** The currencies of the debts: the one used in most split groups first, then the one with the largest sum. */
const rankCurrencies = (groupDebts: Debt[][]): string[] => {
  const usage = new Map<string, { groups: number; sum: number }>();
  groupDebts.forEach((debts) => {
    new Set(debts.map((debt) => debt.currency)).forEach((currency) => {
      const { groups, sum } = usage.get(currency) ?? { groups: 0, sum: 0 };
      const added = debts.reduce((total, debt) => (debt.currency === currency ? total + debt.amount : total), 0);
      usage.set(currency, { groups: groups + 1, sum: sum + added });
    });
  });
  return [...usage]
    .sort(([codeA, a], [codeB, b]) => b.groups - a.groups || b.sum - a.sum || codeA.localeCompare(codeB))
    .map(([currency]) => currency);
};

/** What the widget shows, from the user's split groups. Currencies are never added together. */
export const getSplitsOverview = (splitGroups: SplitGroup[], userId: string): SplitsOverview => {
  const unsettled = splitGroups
    .map((group) => ({ group, debts: getUserStanding(group, userId).debts }))
    .filter(({ debts }) => debts.length > 0);
  const currencies = rankCurrencies(unsettled.map(({ debts }) => debts));
  const rank = ({ currency }: CurrencyAmount) => currencies.indexOf(currency);

  const sumBySide = (side: "from" | "to") =>
    currencies.flatMap((currency): CurrencyAmount[] => {
      const amount = unsettled
        .flatMap(({ debts }) => debts)
        .reduce((sum, debt) => (debt[side] === userId && debt.currency === currency ? sum + debt.amount : sum), 0);
      return amount > 0 ? [{ currency, amount }] : [];
    });

  const groups = unsettled.map(({ group, debts }): UnsettledGroup => {
    const balances = Object.entries(getUserBalances(group, userId))
      .map(([currency, amount]) => ({ currency, amount }))
      .sort((a, b) => rank(a) - rank(b));
    return {
      id: group.id,
      name: group.name,
      balances: balances.length > 0 ? balances : [{ currency: debts[0].currency, amount: 0 }],
      debts: sortDebtsForUser(debts, userId, group.defaultCurrency).map((debt) => {
        const isOwn = debt.from === userId;
        return { ...debt, isOwn, personId: isOwn ? debt.to : debt.from };
      }),
    };
  });

  return {
    owes: sumBySide("from"),
    isOwed: sumBySide("to"),
    mainCurrency: currencies[0],
    // Amounts compare only within one currency, so the main currency's split groups come first
    groups: groups.sort(
      ({ balances: [a] }, { balances: [b] }) => rank(a) - rank(b) || Math.abs(b.amount) - Math.abs(a.amount),
    ),
  };
};
