import type { WidgetProps, WidgetSize } from "@flaner/shared/types";
import { cn, toast } from "@flaner/shared/utils";
import { Button, buttonVariants, EmptyState, OverflowTooltip } from "@flaner/ui-components";
import { Check, Disc3, PackageOpen, Printer, TriangleAlert } from "lucide-react";
import { useEffect, useState, type ComponentType } from "react";
import { Link } from "react-router";
import type { FilamentSpool } from "../../api/spools";
import { useGetActiveSpoolsQuery } from "../../hooks/api/query/useGetActiveSpoolsQuery";
import { useGetHasSpoolsQuery } from "../../hooks/api/query/useGetHasSpoolsQuery";
import { useToolsTranslations } from "../../hooks/useToolsTranslations";
import { resolveColorHex } from "../../utils/filamentCatalog";
import { filamentTypeLabel } from "../../utils/filamentNames";
import { isRunningLow } from "../../utils/spoolLifecycle";
import { SPOOLER_WIDGET_META } from "../../utils/startQueryMeta";
import { formatGrams } from "../../utils/weight";
import { shareLeft } from "../../utils/windingRadius";
import type { RecordPrintFormProps } from "../RecordPrintForm";
import { SpoolDrawing } from "../spools/SpoolDrawing";
import {
  leadGramsVariants,
  leadStateVariants,
  rowBarVariants,
  rowNameBoxVariants,
  rowTextVariants,
  rowWeightVariants,
  spoolerWidgetStyles as styles,
} from "./SpoolerWidget.styles";

// In rem, drawn by SpoolerWidget.styles.ts (`leadItem`, `item`)
const LEAD_HEIGHT = 6;
const ROW_HEIGHT = 3;

const SPOOLER_PATH = "/tools/spooler";

/** The spool's drawing without its own label: the row's text says the same */
const Drawing = ({ spool, className }: { spool: FilamentSpool; className: string }) => (
  <span aria-hidden="true">
    <SpoolDrawing
      colorHex={resolveColorHex(spool)}
      currentWeight={spool.currentWeight}
      initialWeight={spool.initialWeight}
      className={className}
    />
  </span>
);

/** Longer than "10000 g" */
const isLongWeight = (weight: string) => weight.length > 7;

const LowIcon = () => <TriangleAlert aria-hidden="true" className={styles.icon} />;

/** The small variant's first item: how many spools are running low and the one with the least left */
const LeadSpool = ({ spool, lowCount }: { spool: FilamentSpool; lowCount: number }) => {
  const { t, i18n } = useToolsTranslations();
  const weight = formatGrams(spool.currentWeight, i18n.language);
  const hasLow = lowCount > 0;

  return (
    <OverflowTooltip content={spool.name}>
      <Link to={SPOOLER_PATH} className={styles.lead}>
        <span className={styles.leadDrawing}>
          <Drawing spool={spool} className={styles.leadSpool} />
        </span>
        <span className={leadStateVariants({ isLow: hasLow })}>
          {hasLow ? <LowIcon /> : <Check aria-hidden="true" className={styles.icon} />}
          {hasLow ? t("spooler.widget.low", { count: lowCount }) : t("spooler.widget.noneLow")}
        </span>
        <span className={styles.leadName}>{spool.name}</span>
        <span className={styles.leadWeight}>
          <span className={leadGramsVariants({ isLow: isRunningLow(spool), isLong: isLongWeight(weight) })}>{weight}</span>
          <span className={styles.leadTotal}>{t("spooler.widget.ofTotal", { total: formatGrams(spool.initialWeight, i18n.language) })}</span>
        </span>
      </Link>
    </OverflowTooltip>
  );
};

type SpoolRowProps = {
  spool: FilamentSpool;
  size: WidgetSize;
  /** Without it there is no button */
  onRecordPrint?: () => void;
};

const SpoolRow = ({ spool, size, onRecordPrint }: SpoolRowProps) => {
  const { t, i18n } = useToolsTranslations();
  const isLarge = size === "large";
  const isLow = isRunningLow(spool);
  const colorHex = resolveColorHex(spool);
  const material = filamentTypeLabel(t, spool);
  const share = shareLeft(spool.currentWeight, spool.initialWeight) * 100;

  const bar = (
    <span aria-hidden="true" className={rowBarVariants({ size })}>
      <span className={styles.bar}>
        <span className={styles.barFill} style={{ width: `${share}%`, backgroundColor: colorHex }} />
      </span>
    </span>
  );

  return (
    <div className={styles.row}>
      <OverflowTooltip content={isLarge ? `${spool.name} · ${material}` : spool.name}>
        <Link to={SPOOLER_PATH} className={styles.rowLink}>
          <Drawing spool={spool} className={styles.rowSpool} />
          <span className={rowTextVariants({ size })}>
            <span className={rowNameBoxVariants({ size })}>
              <span className={styles.rowName}>{spool.name}</span>
              {isLarge ? <span className={styles.rowMaterial}>{material}</span> : bar}
            </span>
            {isLarge && bar}
            <span className={rowWeightVariants({ size, isLow })}>
              {isLow && (
                <>
                  <LowIcon />
                  <span className="sr-only">{t("spooler.widget.runningLow")}</span>
                </>
              )}
              {formatGrams(spool.currentWeight, i18n.language)}
            </span>
          </span>
        </Link>
      </OverflowTooltip>
      {onRecordPrint && (
        <Button
          variant="outline"
          size="lg"
          aria-label={`${t("spooler.spools.recordPrint")}: ${spool.name}`}
          className={styles.record}
          onClick={onRecordPrint}
        >
          <Printer aria-hidden="true" />
          <span className={styles.recordText}>{t("spooler.spools.recordPrint")}</span>
        </Button>
      )}
    </div>
  );
};

type SpoolerContentProps = WidgetProps & { onRecordPrint: (spoolId: string) => void };

const SpoolerContent = ({
  size = "medium",
  contentHeight = 0,
  skeleton = null,
  isOffline = false,
  onHeaderChange,
  onRecordPrint,
}: SpoolerContentProps) => {
  const { t } = useToolsTranslations();
  const { data: spools, error, isFetching } = useGetActiveSpoolsQuery({ meta: SPOOLER_WIDGET_META });
  const hasNoActive = spools?.length === 0;
  // Asked only when nothing is active (not on an old empty answer that is being checked again):
  // finished spools tell "nothing now" from "never used"
  const {
    data: hasSpools,
    error: hasSpoolsError,
    isFetching: isFetchingHasSpools,
  } = useGetHasSpoolsQuery({ meta: SPOOLER_WIDGET_META, enabled: hasNoActive && !isFetching });

  const isSmall = size === "small";
  // The first spool always shows; the rest only as whole rows, so nothing is cut or scrolls
  const capacity = isSmall
    ? 1 + Math.max(0, Math.floor((contentHeight - LEAD_HEIGHT) / ROW_HEIGHT))
    : Math.max(1, Math.floor(contentHeight / ROW_HEIGHT));
  const allCount = spools && spools.length > capacity ? spools.length : undefined;

  useEffect(() => {
    onHeaderChange?.(allCount === undefined ? {} : { allCount });
  }, [allCount, onHeaderChange]);

  if (!spools && error) throw error;
  // Offline, an empty answer may only mean that no spools are saved on this device
  if (!spools || (isOffline && hasNoActive)) return skeleton;

  if (hasNoActive) {
    // Back from the Spooler, where a spool was just added, "You have no spools yet" would be false
    if (isFetching || isFetchingHasSpools) return skeleton;
    if (hasSpools === undefined && hasSpoolsError) throw hasSpoolsError;
    if (hasSpools === undefined) return skeleton;
    if (hasSpools) {
      return <EmptyState size="compact" icon={<PackageOpen aria-hidden="true" />} title={t("spooler.widget.noneActive")} />;
    }
    return (
      <EmptyState
        size="compact"
        icon={<Disc3 aria-hidden="true" />}
        title={t("spooler.widget.never")}
        action={
          <Link to={SPOOLER_PATH} className={cn(buttonVariants({ variant: "outline" }))}>
            {t("spooler.widget.goToSpooler")}
          </Link>
        }
      />
    );
  }

  const lowCount = spools.filter(isRunningLow).length;

  return (
    <ul className={styles.list}>
      {spools.slice(0, capacity).map((spool, index) =>
        isSmall && index === 0 ? (
          <li key={spool.id} className={styles.leadItem}>
            <LeadSpool spool={spool} lowCount={lowCount} />
          </li>
        ) : (
          <li key={spool.id} className={styles.item}>
            <SpoolRow spool={spool} size={size} onRecordPrint={isSmall ? undefined : () => onRecordPrint(spool.id)} />
          </li>
        ),
      )}
    </ul>
  );
};

/** The Spooler on Start: what is running low and the unfinished spools (loaded by core through the `./SpoolerWidget` expose). */
export const SpoolerWidget = (props: WidgetProps) => {
  const { t } = useToolsTranslations();
  // Loaded on the first click. It stays mounted whatever the widget shows: a print may empty the last spool, and then
  // the form offers the next one
  const [Form, setForm] = useState<ComponentType<RecordPrintFormProps> | null>(null);
  const [spoolId, setSpoolId] = useState<string>();
  const [isFormOpen, setIsFormOpen] = useState(false);

  const openForm = async (id: string) => {
    try {
      const { RecordPrintForm } = await import("../RecordPrintForm");
      setForm(() => RecordPrintForm);
      setSpoolId(id);
      setIsFormOpen(true);
    } catch {
      toast.failure(t("spooler.widget.formFailed"));
    }
  };

  return (
    <>
      <SpoolerContent {...props} onRecordPrint={(id) => void openForm(id)} />
      {Form && <Form open={isFormOpen} onOpenChange={setIsFormOpen} initialSpoolId={spoolId} />}
    </>
  );
};

export default SpoolerWidget;
