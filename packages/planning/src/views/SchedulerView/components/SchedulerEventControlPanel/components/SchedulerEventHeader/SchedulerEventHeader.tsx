import { useIsMobile } from "@flaner/shared/hooks";
import {
  Badge,
  Button,
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
  OverflowTooltip,
  Skeleton,
} from "@flaner/ui-components";
import { format, parseISO } from "date-fns";
import { enUS, pl } from "date-fns/locale";
import { CalendarCheck, Check, ChevronsUpDown, EllipsisVertical, LogOut, Pencil, Plus, RotateCcw, Trash2, X } from "lucide-react";
import { getWinningSlot, type SchedulerEvent } from "../../../../../../api/events/types";
import type { ParticipantResult } from "../../../../../../api/participants";
import { usePlanningTranslations } from "../../../../../../hooks/usePlanningTranslations";
import { slotLabel } from "../../../../../../utils/slotLabel";
import { SchedulerPeopleButton } from "../SchedulerPeopleButton";
import { schedulerEventHeaderStyles as styles } from "./SchedulerEventHeader.styles";

export type SchedulerEventHeaderProps = {
  events?: SchedulerEvent[];
  isEventsLoading: boolean;
  activeEvent: SchedulerEvent | null;
  participants: ParticipantResult[];
  isOwner: boolean;
  /** Dates the signed-in user has not voted on yet */
  unvotedCount?: number;
  /** People who have not voted on any date */
  notVotingCount?: number;
  onRejectUnvoted: () => void;
  onSelectEvent: (eventId: string) => void;
  onEditEvent: (event: SchedulerEvent) => void;
  onDeleteEvent: (event: { id: string; name: string }) => void;
  onLeaveEvent: (eventId: string) => void;
  onCreateEventClick: () => void;
  onFinalizeClick: () => void;
  onReopenClick: () => void;
  onOpenPeople: () => void;
};

/**
 * The event's controls above the calendar: its name with the event switcher, its people, the voting deadline (or the
 * confirmed date) and the actions — "Add", "Confirm date" / "Reopen voting", and the "⋮" menu: the rest as "no" for
 * everyone, edit and delete for the owner, leave for the others.
 */
export const SchedulerEventHeader = ({
  events,
  isEventsLoading,
  activeEvent,
  participants,
  isOwner,
  unvotedCount = 0,
  notVotingCount = 0,
  onRejectUnvoted,
  onSelectEvent,
  onEditEvent,
  onDeleteEvent,
  onLeaveEvent,
  onCreateEventClick,
  onFinalizeClick,
  onReopenClick,
  onOpenPeople,
}: SchedulerEventHeaderProps) => {
  const { t, i18n } = usePlanningTranslations();
  const isMobile = useIsMobile();
  const locale = i18n.language?.startsWith("pl") ? pl : enUS;

  if (isEventsLoading) {
    return (
      <div className={styles.main}>
        <Skeleton className={styles.skeletonTitle} />
        <Skeleton className={styles.skeletonPeople} />
      </div>
    );
  }

  const addButton = (
    <Button
      type="button"
      variant="outline"
      size={isMobile ? "icon-lg" : "xl"}
      className={isMobile ? styles.iconButton : undefined}
      onClick={onCreateEventClick}
      title={t("hub.addEvent")}
      aria-label={t("hub.addEvent")}
    >
      <Plus aria-hidden="true" />
      {!isMobile && t("actions.add")}
    </Button>
  );

  if (!activeEvent) {
    return (
      <div className={styles.titleRow}>
        <h1 className={styles.title}>{t("hub.noEvents")}</h1>
        <div className={styles.phoneTools}>{addButton}</div>
      </div>
    );
  }

  const winningSlot = getWinningSlot(activeEvent);
  const confirmedDate = winningSlot ? slotLabel(winningSlot, locale, "MMMM") : null;
  const deadline =
    !activeEvent.isFinalized && activeEvent.endDate
      ? t("scheduler.deadline", { date: format(parseISO(activeEvent.endDate), "d MMMM", { locale }) })
      : null;
  const otherEvents = events ?? [];

  const canRejectUnvoted = !activeEvent.isFinalized && unvotedCount > 0;

  const moreMenu = (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button
          type="button"
          variant="ghost"
          size="icon-lg"
          className={styles.iconButton}
          title={t("scheduler.moreActions")}
          aria-label={t("scheduler.moreActions")}
        >
          <EllipsisVertical />
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end">
        {isOwner && (
          <DropdownMenuItem onSelect={() => onEditEvent(activeEvent)}>
            <Pencil aria-hidden="true" />
            {t("actions.edit")}
          </DropdownMenuItem>
        )}
        {canRejectUnvoted && (
          <DropdownMenuItem onSelect={onRejectUnvoted}>
            <X aria-hidden="true" />
            {t("scheduler.rejectUnvoted", { count: unvotedCount })}
          </DropdownMenuItem>
        )}
        {(isOwner || canRejectUnvoted) && <DropdownMenuSeparator />}
        {isOwner ? (
          <DropdownMenuItem className={styles.destructiveItem} onSelect={() => onDeleteEvent({ id: activeEvent.id, name: activeEvent.name })}>
            <Trash2 aria-hidden="true" />
            {t("actions.delete")}
          </DropdownMenuItem>
        ) : (
          <DropdownMenuItem className={styles.destructiveItem} onSelect={() => onLeaveEvent(activeEvent.id)}>
            <LogOut aria-hidden="true" />
            {t("scheduler.leave")}
          </DropdownMenuItem>
        )}
      </DropdownMenuContent>
    </DropdownMenu>
  );

  const ownerButton =
    isOwner &&
    (activeEvent.isFinalized ? (
      <Button type="button" variant="outline" size="xl" className={styles.ownerButton} onClick={onReopenClick}>
        <RotateCcw aria-hidden="true" />
        {t("actions.reopenVoting")}
      </Button>
    ) : (
      <Button type="button" size="xl" className={styles.ownerButton} onClick={onFinalizeClick}>
        <CalendarCheck aria-hidden="true" />
        {t("scheduler.finalize")}
      </Button>
    ));

  const title = (
    <h1 className={styles.title}>
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <button type="button" className={styles.switcher} title={t("scheduler.switchEvent")}>
            <OverflowTooltip content={activeEvent.name}>
              <span className={styles.titleText}>{activeEvent.name}</span>
            </OverflowTooltip>
            <ChevronsUpDown aria-hidden="true" className={styles.switcherIcon} />
          </button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="start">
          {otherEvents.map((event) => (
            <DropdownMenuItem key={event.id} onSelect={() => onSelectEvent(event.id)}>
              <OverflowTooltip content={event.name}>
                <span className={styles.menuItemText}>{event.name}</span>
              </OverflowTooltip>
              {event.id === activeEvent.id && <Check aria-hidden="true" className={styles.activeMark} />}
            </DropdownMenuItem>
          ))}
        </DropdownMenuContent>
      </DropdownMenu>
    </h1>
  );

  const peopleButton = (
    <SchedulerPeopleButton
      participants={participants}
      count={activeEvent.participants.length}
      notVotingCount={activeEvent.isFinalized ? 0 : notVotingCount}
      fullWidth={isMobile}
      onClick={onOpenPeople}
    />
  );

  const description = activeEvent.description && (
    <p className={styles.description} title={activeEvent.description}>
      {activeEvent.description}
    </p>
  );

  if (isMobile) {
    return (
      <div className={styles.root}>
        <div className={styles.main}>
          <div className={styles.titleRow}>
            {title}
            <div className={styles.phoneTools}>
              {ownerButton}
              {addButton}
              {moreMenu}
            </div>
          </div>
          {deadline && <p className={styles.deadline}>{deadline}</p>}
        </div>
        {confirmedDate && (
          <div className={styles.confirmedCard}>
            <span className={styles.confirmedIconTile}>
              <CalendarCheck aria-hidden="true" />
            </span>
            <div className={styles.confirmedText}>
              <span className={styles.confirmedDate}>{confirmedDate}</span>
              <span className={styles.confirmedNote}>{t("scheduler.confirmed")}</span>
            </div>
          </div>
        )}
        {peopleButton}
        {description}
      </div>
    );
  }

  return (
    <div className={styles.root}>
      <div className={styles.main}>
        <div className={styles.titleRow}>{title}</div>
        <div className={styles.peopleRow}>
          {peopleButton}
          {deadline && <span className={styles.deadline}>{deadline}</span>}
          {confirmedDate && (
            <Badge variant="success" className={styles.confirmedChip}>
              <CalendarCheck aria-hidden="true" />
              <span className={styles.confirmedChipText}>{t("scheduler.confirmedDate", { date: confirmedDate })}</span>
            </Badge>
          )}
        </div>
      </div>
      <div className={styles.actions}>
        {addButton}
        {ownerButton}
        {moreMenu}
      </div>
      {description}
    </div>
  );
};

export default SchedulerEventHeader;
