import React, { useMemo, useState } from "react";
import { Disc3, Plus, Settings } from "lucide-react";
import {
  Button,
  EmptyState,
  PageHeader,
  Skeleton,
  Tabs,
  TabsContent,
  TabsList,
  TabsTrigger,
} from "@flaner/ui-components";
import type { FilamentTemplate } from "../../api/templates";
import { useGetSpoolsQuery, useGetTemplatesQuery, useToolsTranslations } from "../../hooks";
import { MaterialFilter } from "../../components/spools/MaterialFilter";
import { SpoolFormModal, type SpoolFormTarget } from "../../components/spools/modals/SpoolFormModal";
import { SpoolsTab } from "../../components/spools/SpoolsTab";
import { SpoolerSettingsModal } from "../../components/settings/SpoolerSettingsModal";
import { StartFromTemplate } from "../../components/StartFromTemplate";
import { TemplateFormModal } from "../../components/templates/modals/TemplateFormModal";
import { TemplatesTab } from "../../components/templates/TemplatesTab";
import { countMaterials } from "../../utils/filamentCatalog";
import { formatTotalWeight } from "../../utils/weight";
import { spoolerViewStyles as styles } from "./SpoolerView.styles";

type TemplateForm = { template: FilamentTemplate | null };

export const SpoolerView: React.FC = () => {
  const { t, i18n } = useToolsTranslations();
  const [activeTab, setActiveTab] = useState<string>("spools");
  const [selectedMaterial, setSelectedMaterial] = useState<string | null>(null);
  const [isSettingsOpen, setIsSettingsOpen] = useState<boolean>(false);
  const [spoolForm, setSpoolForm] = useState<SpoolFormTarget | null>(null);
  const [templateForm, setTemplateForm] = useState<TemplateForm | null>(null);

  const { data: spools, isError: isSpoolsError } = useGetSpoolsQuery();
  const { data: templates, isError: isTemplatesError } = useGetTemplatesQuery();

  const activeSpools = useMemo(() => (spools ?? []).filter((s) => !s.isFinished), [spools]);
  const materials = useMemo(() => countMaterials(activeSpools), [activeSpools]);
  // The last spool of the selected material can go: show every spool again then
  const material = materials.some((m) => m.material === selectedMaterial) ? selectedMaterial : null;

  const openAddSpool = () => setSpoolForm({ mode: "add" });
  const openAddTemplate = () => setTemplateForm({ template: null });

  const renderMissing = (isError: boolean) =>
    isError ? (
      <EmptyState title={t("errors.fetchError", { ns: "common" })} />
    ) : (
      <div className={styles.skeletonGrid}>
        {[0, 1, 2, 3].map((index) => (
          <Skeleton key={index} className={styles.skeletonCard} />
        ))}
      </div>
    );

  const renderContent = () => {
    if (!spools) return renderMissing(isSpoolsError);
    // Whether this is a new user is known only with both lists; spools alone already make a shelf
    if (spools.length === 0 && !templates) return renderMissing(isTemplatesError);
    if (spools.length === 0 && templates?.length === 0) return <StartFromTemplate onAddTemplate={openAddTemplate} />;

    return (
      <Tabs value={activeTab} onValueChange={setActiveTab} className={styles.tabs}>
        <div className={styles.toolbar}>
          <TabsList className={styles.tabsList}>
            <TabsTrigger value="spools">
              {t("spooler.tabs.spools")} ({activeSpools.length})
            </TabsTrigger>
            <TabsTrigger value="templates">
              {t("spooler.tabs.templates")}
              {templates && ` (${templates.length})`}
            </TabsTrigger>
          </TabsList>
          {activeTab === "spools" && materials.length > 1 && (
            <MaterialFilter materials={materials} selected={material} onSelect={setSelectedMaterial} />
          )}
        </div>

        <TabsContent value="spools">
          <SpoolsTab
            spools={spools}
            material={material}
            hasTemplates={templates?.length !== 0}
            onOpenForm={setSpoolForm}
            onAddTemplate={openAddTemplate}
          />
        </TabsContent>

        <TabsContent value="templates">
          {templates ? (
            <TemplatesTab
              templates={templates}
              spools={activeSpools}
              onAddSpool={(template) => setSpoolForm({ mode: "add", template })}
              onAddTemplate={openAddTemplate}
              onEditTemplate={(template) => setTemplateForm({ template })}
            />
          ) : (
            renderMissing(isTemplatesError)
          )}
        </TabsContent>
      </Tabs>
    );
  };

  // A spool needs a template first
  const isTemplateNext = activeTab === "templates" || templates?.length === 0;
  const hasAnything = Boolean(spools && templates && (spools.length > 0 || templates.length > 0));
  const addLabel = t(isTemplateNext ? "spooler.templates.addTemplate" : "spooler.spools.addSpool");

  return (
    <div className={styles.root}>
      <PageHeader
        icon={<Disc3 />}
        title={t("spooler.title")}
        description={
          activeSpools.length > 0
            ? t("spooler.summary", {
                count: activeSpools.length,
                weight: formatTotalWeight(
                  activeSpools.reduce((sum, spool) => sum + spool.currentWeight, 0),
                  i18n.language,
                ),
              })
            : undefined
        }
        actions={
          <>
            <Button
              variant="ghost"
              size="icon-lg"
              aria-label={t("spooler.settings.preferences")}
              title={t("spooler.settings.preferences")}
              onClick={() => setIsSettingsOpen(true)}
            >
              <Settings />
            </Button>
            {hasAnything && (
              <Button
                size="xl"
                className={styles.addButton}
                aria-label={addLabel}
                onClick={isTemplateNext ? openAddTemplate : openAddSpool}
              >
                <Plus />
                <span className={styles.addLabel}>{addLabel}</span>
              </Button>
            )}
          </>
        }
      />

      {renderContent()}

      <SpoolFormModal
        target={spoolForm}
        onClose={() => setSpoolForm(null)}
        // A filter on another material would hide the new spool
        onAdded={() => setSelectedMaterial(null)}
        templates={templates ?? []}
      />

      <TemplateFormModal
        isOpen={!!templateForm}
        onClose={() => setTemplateForm(null)}
        initialData={templateForm?.template ?? null}
      />

      <SpoolerSettingsModal isOpen={isSettingsOpen} onClose={() => setIsSettingsOpen(false)} />
    </div>
  );
};

export default SpoolerView;
