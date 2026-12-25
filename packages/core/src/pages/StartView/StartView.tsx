import { useAuth } from "@flaner/shared/context";
import { useToday, useUnsavedChangesWarning } from "@flaner/shared/hooks";
import { Button, ConfirmationPopup, EmptyState, PageHeader } from "@flaner/ui-components";
import { format, parseISO } from "date-fns";
import { enUS, pl } from "date-fns/locale";
import { CloudAlert, House, LayoutDashboard, Pencil, Plus } from "lucide-react";
import { useCallback, useEffect, useMemo, useRef } from "react";
import { useTranslation } from "react-i18next";
import type { DashboardArrangement } from "../../api/dashboards";
import { useDashboardQuery, useSaveDashboardMutation } from "../../hooks";
import { WITHDRAWN_QUICK_ACTIONS } from "../../quickActionRegistry";
import { makeRoom } from "../../utils/arrangement";
import { fitToCatalogue, moveTakenLast, pickDefault } from "../../utils/releases";
import { DEFAULT_DASHBOARDS, findWidget, getNewestDefault, WITHDRAWN_WIDGETS } from "../../widgetRegistry";
import { AddWidgetDialog } from "./components/AddWidgetDialog";
import { DashboardEditBar } from "./components/DashboardEditBar";
import { DashboardGrid, DashboardSkeleton, type DashboardGridEditing } from "./components/DashboardGrid";
import { useGridMode } from "./components/DashboardGrid/useGridMode";
import { LiveAnnouncer, useAnnouncement } from "./components/LiveAnnouncer";
import { QuickActions } from "./components/QuickActions";
import { QuickActionsEdit } from "./components/QuickActionsEdit";
import { RestoreDefault } from "./components/RestoreDefault";
import { WidgetAnnouncement } from "./components/WidgetAnnouncement";
import { startViewStyles } from "./StartView.styles";
import { useAddWidget } from "./useAddWidget";
import { useDashboardEditor } from "./useDashboardEditor";
import { useNewWidgets } from "./useNewWidgets";
import { useRemovedToast } from "./useRemovedToast";
import { useSaveFailedToast } from "./useSaveFailedToast";

const isShown = (id: string) => !!findWidget(id);

/** An arrangement from an earlier release as this version shows it */
const fit = (arrangement: DashboardArrangement): DashboardArrangement => ({
  ...arrangement,
  widgets: fitToCatalogue(arrangement.widgets, { getSizes: (id) => findWidget(id)?.sizes, withdrawn: WITHDRAWN_WIDGETS }),
});

export function StartView() {
  const { t, i18n } = useTranslation("common");
  const today = useToday();
  const locale = i18n.language.startsWith("pl") ? pl : enUS;
  const { ref, mode } = useGridMode();

  const dashboard = useDashboardQuery();
  const isKnown = dashboard.data !== undefined;
  const { user } = useAuth();
  const saved = dashboard.data?.arrangement;
  const shown = useMemo(
    () => fit(saved ?? pickDefault(DEFAULT_DASHBOARDS, user?.accountCreatedAt).arrangement),
    [saved, user?.accountCreatedAt],
  );
  const editor = useDashboardEditor(shown);
  const { arrangement, isEditing, canUndo, removedId } = editor;
  const saveFailed = useSaveFailedToast();
  const save = useSaveDashboardMutation({ onShown: editor.close, onRejected: saveFailed.show });
  const leaving = useUnsavedChangesWarning(editor.hasChanges);
  const [announcement, announce] = useAnnouncement();
  const { undo: undoStep } = editor;
  const undo = useCallback(() => {
    undoStep();
    announce(t("start.edit.said.undone"));
  }, [undoStep, announce, t]);
  const dismissRemovedToast = useRemovedToast(removedId, undo);

  const news = useNewWidgets(dashboard.data, shown.widgets);
  const startEditing = () => {
    news.dismiss();
    editor.open();
  };
  const adding = useAddWidget(ref, { ...editor, open: startEditing });

  const editBarRef = useRef<HTMLElement>(null);
  const editButtonRef = useRef<HTMLButtonElement>(null);
  const wasEditing = useRef(false);
  // The button just pressed is gone or disabled: the focus must not fall back to the top of the page
  useEffect(() => {
    const bar = editBarRef.current;
    const focused = document.activeElement;
    if (isEditing && (!ref.current?.contains(focused) || focused?.matches(":disabled"))) bar?.focus({ preventScroll: true });
    if (!isEditing && wasEditing.current) editButtonRef.current?.focus();
    wasEditing.current = isEditing;
  }, [isEditing, canUndo, removedId, ref]);

  const done = () => {
    if (!editor.hasChanges) return editor.close();
    const quickActions = arrangement.quickActions.filter((id) => !WITHDRAWN_QUICK_ACTIONS.includes(id));
    saveFailed.dismiss();
    save.mutate({ arrangement: { widgets: moveTakenLast(arrangement.widgets, isShown), quickActions } });
  };

  const editing: DashboardGridEditing = {
    onPlace: (grid, id, to) =>
      editor.change((current) => ({ ...current, widgets: makeRoom(current.widgets, { grid, id, to, isShown }) })),
    // Its "Undo" would take back the step that has just begun
    onPickUp: dismissRemovedToast,
    onRemove: (id) => editor.change((current) => ({ ...current, widgets: current.widgets.filter((widget) => widget.id !== id) })),
  };

  const renderDashboard = () => {
    if (!mode) return null;
    if (!isKnown && dashboard.isError) {
      return (
        <EmptyState
          icon={<CloudAlert />}
          title={t("start.loadFailed")}
          action={
            <Button variant="outline" size="lg" onClick={() => dashboard.refetch()}>
              {t("start.retry")}
            </Button>
          }
        />
      );
    }
    if (!isKnown) return <DashboardSkeleton mode={mode} />;
    if (!arrangement.widgets.some(({ id }) => isShown(id))) {
      return (
        <EmptyState
          variant="card"
          className={startViewStyles.empty}
          icon={<LayoutDashboard />}
          title={t("start.empty")}
          action={
            mode !== "single" && (
              <Button variant={isEditing ? "outline" : "brand"} size="lg" onClick={adding.open}>
                <Plus aria-hidden="true" />
                {t("start.edit.addWidget")}
              </Button>
            )
          }
        />
      );
    }
    return (
      <DashboardGrid
        mode={mode}
        widgets={arrangement.widgets}
        editing={isEditing && mode !== "single" ? editing : undefined}
        onHold={mode === "single" ? undefined : startEditing}
        onAnnounce={announce}
      />
    );
  };

  return (
    <div ref={ref} className={startViewStyles.root}>
      {isEditing ? (
        <DashboardEditBar
          ref={editBarRef}
          canUndo={canUndo}
          onCancel={editor.close}
          onUndo={undo}
          addButtonRef={adding.buttonRef}
          onAddWidget={adding.open}
          onDone={done}
        />
      ) : (
        <PageHeader
          icon={<House />}
          title={t("start.title")}
          description={format(parseISO(today), "EEEE, d MMMM", { locale })}
          actions={
            // The single column of a very narrow screen is for display only (the widgets get no `editing` there either)
            !(dashboard.isError && !isKnown) &&
            mode !== "single" && (
              <Button ref={editButtonRef} variant="outline" size="lg" disabled={!isKnown} onClick={startEditing}>
                <Pencil aria-hidden="true" />
                {t("start.edit.open")}
              </Button>
            )
          }
        />
      )}
      {!isEditing && (isKnown || !dashboard.isError) && <QuickActions ids={arrangement.quickActions} isLoading={!isKnown} />}
      {isEditing && (
        <QuickActionsEdit
          ids={arrangement.quickActions}
          onChange={(update) => editor.change((current) => ({ ...current, quickActions: update(current.quickActions) }))}
        />
      )}
      {/* The single column cannot be edited, so there is nowhere to add them */}
      {!isEditing && mode && mode !== "single" && news.announced.length > 0 && (
        <WidgetAnnouncement
          widgets={news.announced}
          onAdd={adding.open}
          onDismiss={() => {
            news.dismiss();
            editButtonRef.current?.focus();
          }}
        />
      )}
      {renderDashboard()}
      <LiveAnnouncer announcement={announcement} />
      {isEditing && <RestoreDefault onRestore={() => editor.replace(fit(getNewestDefault()))} />}
      <AddWidgetDialog
        open={adding.isOpen}
        widgets={arrangement.widgets}
        newIds={news.badgedIds}
        onAdd={adding.add}
        onClose={adding.close}
        onClosed={adding.moveFocus}
      />
      <ConfirmationPopup
        open={leaving.state === "blocked"}
        onOpenChange={(open) => !open && leaving.reset?.()}
        title={t("start.unsavedChanges.title")}
        description={t("start.unsavedChanges.description")}
        confirmLabel={t("start.unsavedChanges.discard")}
        cancelLabel={t("start.unsavedChanges.stay")}
        variant="destructive"
        onConfirm={() => leaving.proceed?.()}
      />
    </div>
  );
}

export default StartView;
