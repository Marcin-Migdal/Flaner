import React, { useState } from "react";
import type { FilamentSpool } from "../../../api/spools";
import type { FilamentTemplate } from "../../../api/templates";
import { useToolsTranslations } from "../../../hooks";
import { ListPanel } from "../../ListPanel";
import { StartFromTemplate } from "../../StartFromTemplate";
import { TemplateItem } from "../TemplateItem";
import { DeleteTemplateModal } from "../modals/DeleteTemplateModal";

type TemplatesTabProps = {
  templates: FilamentTemplate[];
  /** The spools on the shelf, counted per template. */
  spools: FilamentSpool[];
  onAddSpool: (template: FilamentTemplate) => void;
  onAddTemplate: () => void;
  onEditTemplate: (template: FilamentTemplate) => void;
};

export const TemplatesTab: React.FC<TemplatesTabProps> = ({
  templates,
  spools,
  onAddSpool,
  onAddTemplate,
  onEditTemplate,
}) => {
  const { t } = useToolsTranslations();
  const [deletingTemplate, setDeletingTemplate] = useState<FilamentTemplate | null>(null);

  if (templates.length === 0) return <StartFromTemplate onAddTemplate={onAddTemplate} />;

  return (
    <>
      <ListPanel title={`${t("spooler.tabs.templates")} · ${templates.length}`}>
        {templates.map((template) => (
          <TemplateItem
            key={template.id}
            template={template}
            spoolCount={spools.filter((spool) => spool.templateId === template.id).length}
            onAddSpool={() => onAddSpool(template)}
            onEdit={() => onEditTemplate(template)}
            onDelete={() => setDeletingTemplate(template)}
          />
        ))}
      </ListPanel>

      <DeleteTemplateModal
        isOpen={!!deletingTemplate}
        onClose={() => setDeletingTemplate(null)}
        template={deletingTemplate}
      />
    </>
  );
};

export default TemplatesTab;
