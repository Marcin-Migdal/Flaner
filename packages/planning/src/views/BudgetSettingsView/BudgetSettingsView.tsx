import { useIsMobile } from "@flaner/shared/hooks";
import { Settings } from "lucide-react";
import { PageHeader, Tabs, TabsContent, TabsList, TabsTrigger } from "@flaner/ui-components";
import { BudgetInvitationsBanner } from "../../components/BudgetInvitationsBanner";
import { LostMainAccountDialog } from "../../components/LostMainAccountDialog";
import { useHashTab } from "../../hooks/useHashTab";
import { usePlanningTranslations } from "../../hooks/usePlanningTranslations";
import { budgetSettingsViewStyles as styles } from "./BudgetSettingsView.styles";
import { BudgetAccountsSection } from "./components/BudgetAccountsSection";
import { BudgetCategoriesSection } from "./components/BudgetCategoriesSection";
import { BudgetRulesSection } from "./components/BudgetRulesSection";
import { BudgetSecuritySection } from "./components/BudgetSecuritySection";

const TABS = ["accounts", "categories", "rules"] as const;

/** `/planning/budget/settings`: tabs Accounts & security | Categories (`#categories`) | Rules (`#rules`). */
export const BudgetSettingsView = () => {
  const { t } = usePlanningTranslations();
  const isMobile = useIsMobile();
  const [tab, setTab] = useHashTab(TABS);

  return (
    <div className={styles.root}>
      <PageHeader
        title={t("nav.budgetSettings")}
        icon={<Settings />}
        // Phone: the tabs right below name the same things
        description={!isMobile && t("budget.settings.description")}
      />
      <BudgetInvitationsBanner />
      <LostMainAccountDialog />

      <Tabs value={tab} onValueChange={setTab}>
        <TabsList>
          {TABS.map((value) => (
            <TabsTrigger key={value} value={value}>
              {t(`budget.settings.tabs.${value}`)}
            </TabsTrigger>
          ))}
        </TabsList>
        <TabsContent value="accounts" className={styles.tabContent}>
          <BudgetAccountsSection />
          <BudgetSecuritySection />
        </TabsContent>
        <TabsContent value="categories" className={styles.tabContent}>
          <BudgetCategoriesSection />
        </TabsContent>
        <TabsContent value="rules" className={styles.tabContent}>
          <BudgetRulesSection />
        </TabsContent>
      </Tabs>
    </div>
  );
};

export default BudgetSettingsView;
