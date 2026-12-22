import React from "react";
import { Disc3, Plus } from "lucide-react";
import { Button, Card, EmptyState } from "@flaner/ui-components";
import { useToolsTranslations } from "../../hooks";

type StartFromTemplateProps = {
  onAddTemplate: () => void;
};

/** Without a template nothing else can be done here: the one task to start with. */
export const StartFromTemplate: React.FC<StartFromTemplateProps> = ({ onAddTemplate }) => {
  const { t } = useToolsTranslations();
  return (
    <Card padding="none">
      <EmptyState
        icon={<Disc3 />}
        title={t("spooler.start.title")}
        description={t("spooler.start.description")}
        action={
          <Button size="lg" onClick={onAddTemplate}>
            <Plus />
            {t("spooler.templates.addTemplate")}
          </Button>
        }
      />
    </Card>
  );
};

export default StartFromTemplate;
