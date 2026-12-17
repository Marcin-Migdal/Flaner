import { cn } from "@flaner/shared/utils";
import { OverflowTooltip } from "@flaner/ui-components";
import { categoryPathStyles as styles } from "./CategoryPath.styles";

export type CategoryPathProps = {
  category: string;
  /** Without it: the category alone. */
  subcategory?: string;
  className?: string;
  /** The category before a subcategory (e.g. muted). */
  categoryClassName?: string;
};

/** "Category / Subcategory" on one line. Too long, it shortens the category and keeps the subcategory; a tooltip has both. */
export const CategoryPath = ({ category, subcategory, className, categoryClassName }: CategoryPathProps) => (
  <OverflowTooltip content={subcategory ? `${category} / ${subcategory}` : category}>
    <span className={cn(styles.root, className)}>
      <span className={cn(styles.category, subcategory && categoryClassName)}>{category}</span>
      {subcategory && <span className={styles.subcategory}>&nbsp;/ {subcategory}</span>}
    </span>
  </OverflowTooltip>
);
