import type { TFunction } from "i18next";
import type {
  BudgetCategory,
  BudgetCategoryIcon,
  BudgetCategoryTree,
  BudgetCategoryType,
  ChartColorIndex,
} from "../../api/budget";

type DefaultCategory = {
  /** Key under `budget.defaultCategories.<type>` in the planning namespace. */
  key: string;
  icon: BudgetCategoryIcon;
  color: ChartColorIndex;
  /** Key and icon of each subcategory; the icon differs from the parent's and the siblings' (#340). */
  subcategories?: [key: string, icon: BudgetCategoryIcon][];
};

// The default list (#159). Seeded once in the active UI language; plain user text afterwards.
const EXPENSE: DefaultCategory[] = [
  {
    key: "shopping",
    icon: "shopping-bag",
    color: 8,
    subcategories: [
      ["groceries", "shopping-cart"],
      ["newspapers", "newspaper"],
      ["householdChemicals", "spray-can"],
      ["hobbies", "palette"],
      ["clothing", "shirt"],
      ["electronics", "laptop"],
      ["alcohol", "wine"],
      ["other", "circle-ellipsis"],
    ],
  },
  {
    key: "kidsEducation",
    icon: "backpack",
    color: 3,
    subcategories: [
      ["education", "graduation-cap"],
      ["childcare", "baby"],
      ["toys", "toy-brick"],
      ["other", "circle-ellipsis"],
    ],
  },
  {
    key: "home",
    icon: "house",
    color: 2,
    subcategories: [
      ["mortgage", "key-round"],
      ["furniture", "sofa"],
      ["garden", "sprout"],
      ["renovation", "paint-roller"],
      ["services", "wrench"],
      ["other", "circle-ellipsis"],
    ],
  },
  {
    key: "personal",
    icon: "user",
    color: 6,
    subcategories: [
      ["cosmetics", "sparkles"],
      ["ticketsTaxis", "car-taxi-front"],
      ["sport", "dumbbell"],
      ["barber", "scissors"],
      ["spa", "bath"],
      ["pets", "paw-print"],
      ["loanRepayment", "hand-coins"],
      ["loanGiven", "handshake"],
      ["lifeInsurance", "umbrella"],
      ["other", "circle-ellipsis"],
    ],
  },
  {
    key: "taxes",
    icon: "landmark",
    color: 1,
    subcategories: [
      ["incomeTax", "file-text"],
      ["vat", "percent"],
      ["socialSecurity", "shield-check"],
      ["capitalGains", "trending-up"],
      ["other", "circle-ellipsis"],
    ],
  },
  {
    key: "gifts",
    icon: "gift",
    color: 5,
    subcategories: [
      ["charity", "hand-heart"],
      ["gift", "party-popper"],
    ],
  },
  {
    key: "bills",
    icon: "receipt",
    color: 4,
    subcategories: [
      ["streaming", "clapperboard"],
      ["electricity", "zap"],
      ["gas", "flame"],
      ["internet", "wifi"],
      ["mobile", "smartphone"],
      ["landline", "phone"],
      ["tv", "tv"],
      ["water", "droplet"],
      ["sewage", "waves"],
      ["homeInsurance", "shield-check"],
      ["rent", "key-round"],
      ["bankFees", "credit-card"],
      ["other", "circle-ellipsis"],
    ],
  },
  {
    key: "entertainment",
    icon: "music",
    color: 7,
    subcategories: [
      ["concerts", "mic-vocal"],
      ["restaurants", "utensils"],
      ["filmsGames", "gamepad-2"],
      ["booksCinema", "popcorn"],
      ["trips", "plane"],
      ["gambling", "dices"],
      ["other", "circle-ellipsis"],
    ],
  },
  {
    key: "car",
    icon: "car",
    color: 2,
    subcategories: [
      ["carWash", "droplets"],
      ["fuel", "fuel"],
      ["parking", "square-parking"],
      ["service", "wrench"],
      ["fees", "receipt-text"],
      ["insurance", "shield-check"],
      ["other", "circle-ellipsis"],
    ],
  },
  {
    key: "business",
    icon: "briefcase",
    color: 8,
    subcategories: [
      ["marketing", "megaphone"],
      ["legal", "scale"],
      ["hosting", "server"],
      ["office", "printer"],
      ["goods", "package"],
      ["other", "circle-ellipsis"],
    ],
  },
  {
    key: "health",
    icon: "heart-pulse",
    color: 6,
    subcategories: [
      ["tests", "test-tube"],
      ["medicines", "pill"],
      ["dentist", "smile"],
      ["eyeDoctor", "glasses"],
      ["doctor", "stethoscope"],
      ["insurance", "shield-plus"],
      ["other", "circle-ellipsis"],
    ],
  },
  { key: "savings", icon: "piggy-bank", color: 3 },
];

const INCOME: DefaultCategory[] = [
  { key: "salary", icon: "wallet", color: 3 },
  { key: "bonus", icon: "award", color: 1 },
  { key: "services", icon: "handshake", color: 2 },
  { key: "sales", icon: "tag", color: 5 },
  { key: "giftReceived", icon: "gift", color: 8 },
  { key: "investments", icon: "trending-up", color: 6 },
  { key: "interest", icon: "percent", color: 7 },
  { key: "refund", icon: "undo-2", color: 4 },
  { key: "cashDeposit", icon: "banknote", color: 2 },
  { key: "other", icon: "circle-ellipsis", color: 1 },
];

const build = (
  categories: DefaultCategory[],
  type: BudgetCategoryType,
  t: TFunction,
  newId: () => string,
): BudgetCategory[] =>
  categories.map(({ key, icon, color, subcategories = [] }) => {
    // Income categories are flat: the key itself is the name
    const base = `budget.defaultCategories.${type}.${key}`;
    return {
      id: newId(),
      name: t(type === "expense" ? `${base}.name` : base),
      icon,
      color,
      subcategories: subcategories.map(([sub, subIcon]) => ({
        id: newId(),
        name: t(`${base}.subcategories.${sub}`),
        icon: subIcon,
      })),
    };
  });

/** The default category tree in the language of `t` (planning namespace), with fresh ids. */
export const buildDefaultCategoryTree = (
  t: TFunction,
  newId: () => string = () => crypto.randomUUID(),
): BudgetCategoryTree => ({
  expense: build(EXPENSE, "expense", t, newId),
  income: build(INCOME, "income", t, newId),
});
