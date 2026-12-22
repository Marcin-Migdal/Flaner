import { useAuth } from "@flaner/shared/context";
import { cn, toast } from "@flaner/shared/utils";
import {
  BigCalendar,
  Button,
  CalendarEvent,
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
  Field,
  FieldError,
  FieldLabel,
  FormCheckbox,
  FormDatePicker,
  FormTextArea,
  FormTextField,
} from "@flaner/ui-components";
import { zodResolver } from "@hookform/resolvers/zod";
import { format, isSameDay, parseISO, startOfToday } from "date-fns";
import { ArrowLeft, CalendarDays, ChevronRight, Plus } from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import { FormProvider, useForm, useWatch } from "react-hook-form";
import type { SchedulerEvent } from "../../api/events/types";
import { useCreateEventMutation, useUpdateEventMutation } from "../../hooks/api/mutation";
import { usePlanningTranslations } from "../../hooks/usePlanningTranslations";
import { CreateSchedulerFormData, getCreateSchedulerSchema } from "../../utils/schemas/create-scheduler-schema";
import { ParticipantSelect } from "../ParticipantSelect";
import { getRandomSlotColor } from "./utils";
import { getSlotColorValue, type SlotColorKey } from "../../utils/slotColors";
import { CustomDateSlotsPopover, type CustomSlotsConfig } from "../CustomDateSlotsPopover/CustomDateSlotsPopover";
import { generateCustomDateSlots } from "../../utils/generateCustomDateSlots";

export type EventModalProps = {
  trigger?: React.ReactNode;
  eventToEdit?: SchedulerEvent | null;
  isOpen?: boolean;
  onOpenChange?: (open: boolean) => void;
  onSuccess?: (event?: SchedulerEvent) => void;
};

export const EventModal = ({
  trigger,
  eventToEdit,
  isOpen: externalIsOpen,
  onOpenChange: externalOnOpenChange,
  onSuccess: externalOnSuccess,
}: EventModalProps) => {
  const { t } = usePlanningTranslations();
  const { user } = useAuth();
  const isFinalizedEdit = !!eventToEdit?.isFinalized;

  const [internalIsOpen, setInternalIsOpen] = useState(false);
  const isControlled = typeof externalIsOpen === "boolean";
  const isOpen = isControlled ? externalIsOpen : internalIsOpen;

  const [showMobileCalendar, setShowMobileCalendar] = useState(false);
  const [selectedRange, setSelectedRange] = useState<[Date, Date?] | null>(null);

  const methods = useForm<CreateSchedulerFormData>({
    resolver: zodResolver(getCreateSchedulerSchema(t, isFinalizedEdit)),
    defaultValues: {
      name: "",
      description: "",
      endDate: new Date(),
      participants: user ? [user.uid] : [],
      proposedDates: [],
      autoVoteProposedDates: true,
    },
  });

  const { mutateAsync: createEvent, isPending: isCreating } = useCreateEventMutation();
  const { mutateAsync: updateEvent, isPending: isUpdating } = useUpdateEventMutation();
  const isSaving = isCreating || isUpdating;

  useEffect(() => {
    if (isOpen) {
      if (eventToEdit) {
        methods.reset({
          name: eventToEdit.name,
          description: eventToEdit.description || "",
          endDate: eventToEdit.endDate ? parseISO(eventToEdit.endDate) : undefined,
          participants: eventToEdit.participants,
          proposedDates: eventToEdit.proposedDates
            .map((d) => ({
              start: parseISO(d.start),
              end: parseISO(d.end),
              color: d.color,
            }))
            .sort((a, b) => {
              const diffStart = a.start.getTime() - b.start.getTime();
              if (diffStart !== 0) return diffStart;
              return a.end.getTime() - b.end.getTime();
            }),
        });
      } else {
        methods.reset({
          name: "",
          description: "",
          endDate: new Date(),
          participants: user ? [user.uid] : [],
          proposedDates: [],
          autoVoteProposedDates: true,
        });
      }
    }
  }, [isOpen, eventToEdit, user, methods]);

  const onSubmit = async (data: CreateSchedulerFormData) => {
    if (!user) return;

    const sortedProposedDates = [...data.proposedDates].sort((a, b) => {
      const diffStart = a.start.getTime() - b.start.getTime();
      if (diffStart !== 0) return diffStart;
      return a.end.getTime() - b.end.getTime();
    });

    const formattedDates = sortedProposedDates.map((d) => {
      const startStr = format(d.start, "yyyy-MM-dd");
      const endStr = format(d.end, "yyyy-MM-dd");
      // Votes stay on the event keyed by slot dates, so an edit does not carry them
      return {
        start: startStr,
        end: endStr,
        color: d.color,
      };
    });

    if (eventToEdit) {
      const participantsChanged =
        data.participants.length !== eventToEdit.participants.length ||
        data.participants.some((uid) => !eventToEdit.participants.includes(uid));

      await updateEvent(
        {
          eventId: eventToEdit.id,
          // A finalized event takes only a new name and description
          data: isFinalizedEdit
            ? { name: data.name, description: data.description || "" }
            : {
                name: data.name,
                description: data.description || "",
                endDate: data.endDate ? format(data.endDate, "yyyy-MM-dd") : undefined,
                // Sent only when changed: an untouched list must not bring back someone who left meanwhile
                participants: participantsChanged ? data.participants : undefined,
                proposedDates: formattedDates,
              },
        },
        {
          onSuccess: () => {
            handleOpenChange(false);
            externalOnSuccess?.(eventToEdit);
          },
        },
      );
    } else {
      await createEvent(
        {
          name: data.name,
          description: data.description || "",
          endDate: data.endDate ? format(data.endDate, "yyyy-MM-dd") : undefined,
          participants: data.participants,
          proposedDates: formattedDates,
          autoVoteProposedDates: data.autoVoteProposedDates,
        },
        {
          onSuccess: (createdEvent) => {
            handleOpenChange(false);
            externalOnSuccess?.(createdEvent);
          },
        },
      );
    }
  };

  const handleOpenChange = (open: boolean) => {
    if (externalOnOpenChange) {
      externalOnOpenChange(open);
    } else {
      setInternalIsOpen(open);
    }

    if (!open) {
      methods.reset();
      setSelectedRange(null);
      setShowMobileCalendar(false);
    }
  };

  const handleDateChange = (range: [Date, Date?] | null) => {
    setSelectedRange(range);

    if (range && range[0] && range[1]) {
      const [start, end] = range;
      const currentDates = methods.getValues("proposedDates") || [];
      const isDuplicate = currentDates.some(
        (existing) => isSameDay(existing.start, start) && isSameDay(existing.end, end),
      );

      if (isDuplicate) {
        toast.attention(t("validation.duplicateSlot"));
        setSelectedRange(null);
        return;
      }

      const color = getRandomSlotColor(start, end, currentDates);
      const newRange = { start, end, color };

      const updatedDates = [...currentDates, newRange].sort((a, b) => {
        const diffStart = a.start.getTime() - b.start.getTime();
        if (diffStart !== 0) return diffStart;
        return a.end.getTime() - b.end.getTime();
      });

      methods.setValue("proposedDates", updatedDates, { shouldValidate: true });
      setSelectedRange(null);
    }
  };

  const handleEventClick = (event: CalendarEvent, e: React.SyntheticEvent) => {
    e.stopPropagation();
    const currentDates = methods.getValues("proposedDates") || [];
    const indexToRemove = typeof event.id === "string" ? parseInt(event.id, 10) : event.id;
    const newDates = currentDates.filter((_, idx) => idx !== indexToRemove);
    methods.setValue("proposedDates", newDates, { shouldValidate: true });
  };

  const handleApplyCustomSlots = (config: CustomSlotsConfig) => {
    const generatedSlots = generateCustomDateSlots(config);
    if (generatedSlots.length === 0) {
      return;
    }

    const currentDates = methods.getValues("proposedDates") || [];
    const newUniqueSlots: { start: Date; end: Date; color: SlotColorKey }[] = [];

    for (const slot of generatedSlots) {
      const isDuplicate = currentDates.some(
        (existing) => isSameDay(existing.start, slot.start) && isSameDay(existing.end, slot.end),
      );
      if (!isDuplicate) {
        const isDuplicateInBatch = newUniqueSlots.some(
          (existing) => isSameDay(existing.start, slot.start) && isSameDay(existing.end, slot.end),
        );
        if (!isDuplicateInBatch) {
          const color = getRandomSlotColor(slot.start, slot.end, [...currentDates, ...newUniqueSlots]);
          newUniqueSlots.push({ start: slot.start, end: slot.end, color });
        }
      }
    }

    if (newUniqueSlots.length === 0) {
      toast.attention(t("customSlots.allDuplicates"));
      return;
    }

    const updatedDates = [...currentDates, ...newUniqueSlots].sort((a, b) => {
      const diffStart = a.start.getTime() - b.start.getTime();
      if (diffStart !== 0) return diffStart;
      return a.end.getTime() - b.end.getTime();
    });

    methods.setValue("proposedDates", updatedDates, { shouldValidate: true });
    toast.success(t("customSlots.appliedSuccess", { count: newUniqueSlots.length }));
  };

  const rawProposedDates = useWatch({ control: methods.control, name: "proposedDates" });

  const calendarEvents: CalendarEvent[] = useMemo(() => {
    const dates = rawProposedDates || [];
    return dates.map((d, index) => ({
      id: index.toString(),
      title: `${format(d.start, "MMM dd")} - ${format(d.end, "MMM dd")}`,
      start: d.start,
      end: d.end,
      color: getSlotColorValue(d.color),
    }));
  }, [rawProposedDates]);

  const datesError = methods.formState.errors.proposedDates?.message;
  const submitButton = (
    <Button type="submit" variant="brand" disabled={isSaving || methods.formState.isSubmitting}>
      {isSaving ? t("actions.saving") : eventToEdit ? t("actions.save") : t("create.submit")}
    </Button>
  );

  return (
    <Dialog open={isOpen} onOpenChange={handleOpenChange}>
      {trigger && <DialogTrigger asChild>{trigger}</DialogTrigger>}
      {!trigger && !isControlled && (
        <DialogTrigger asChild>
          <Button size="icon">
            <Plus className="h-5 w-5" />
          </Button>
        </DialogTrigger>
      )}
      <DialogContent
        className={cn(
          "p-0 gap-0 overflow-hidden",
          isFinalizedEdit
            ? "sm:max-w-lg"
            : "sm:w-[calc(100vw-0.5rem)] max-md:h-[calc(100dvh-0.5rem)] max-md:max-h-[calc(100dvh-0.5rem)] max-md:grid-rows-[auto_minmax(0,1fr)] sm:max-w-[1000px] md:max-w-[1200px] lg:max-w-[1640px] md:w-[95vw]",
        )}
      >
        <DialogHeader className="m-0 px-4 py-4 md:px-6 md:pt-6 md:pb-4">
          <DialogTitle>{eventToEdit ? t("edit.title") : t("create.title")}</DialogTitle>
        </DialogHeader>

        <FormProvider {...methods}>
          <form
            onSubmit={methods.handleSubmit(onSubmit)}
            className={cn(
              "grid grid-cols-1",
              !isFinalizedEdit &&
                // Never taller than the window (minus the header): the submit stays on screen at 1280x720 and on a phone
                "md:grid-cols-[360px_1fr] lg:grid-cols-[420px_1fr] md:grid-rows-[minmax(0,1fr)] md:h-[min(850px,calc(100dvh-6rem))] lg:h-[min(950px,calc(100dvh-6rem))] max-md:grid-rows-[minmax(0,1fr)]",
            )}
          >
            <div
              className={cn(
                "min-h-0 flex-col",
                !isFinalizedEdit && "md:border-r",
                showMobileCalendar ? "hidden md:flex" : "flex",
              )}
            >
              {/* The fields scroll; the buttons below them stay */}
              <div className="flex min-h-0 flex-1 flex-col gap-6 overflow-y-auto p-4 md:p-6">
                <div className="space-y-4">
                  <FormTextField name="name" label={t("fields.name")} placeholder={t("fields.name")} />
                  {isFinalizedEdit ? (
                    <p className="text-sm text-muted-foreground">{t("edit.finalizedNotice")}</p>
                  ) : (
                    <FormDatePicker name="endDate" label={t("fields.endDate")} />
                  )}
                  {/* Phone: the calendar is a step of its own, opened from a row that looks like the other fields */}
                  {!isFinalizedEdit && (
                    <Field data-invalid={!!datesError} className="md:hidden">
                      <FieldLabel id="proposed-dates-label" htmlFor="proposed-dates">
                        {t("create.proposeDates")}
                      </FieldLabel>
                      <Button
                        id="proposed-dates"
                        type="button"
                        variant="outline"
                        size="xl"
                        aria-labelledby="proposed-dates-label proposed-dates-value"
                        aria-invalid={!!datesError}
                        className="h-10 w-full justify-start rounded-lg border-input-border bg-card px-3 text-sm font-normal shadow-none dark:bg-input/30"
                        onClick={() => setShowMobileCalendar(true)}
                      >
                        <CalendarDays className="mr-2 size-4 shrink-0 text-muted-foreground" />
                        <span id="proposed-dates-value" className={cn(!calendarEvents.length && "text-muted-foreground")}>
                          {calendarEvents.length
                            ? t("create.datesPicked", { count: calendarEvents.length })
                            : t("create.pickDates")}
                        </span>
                        <ChevronRight className="ml-auto size-4 shrink-0 text-muted-foreground" />
                      </Button>
                      {datesError && <FieldError>{datesError}</FieldError>}
                    </Field>
                  )}
                  <FormTextArea
                    name="description"
                    label={t("fields.description")}
                    placeholder={t("fields.description")}
                    style={{ resize: "none" }}
                  />
                  {!eventToEdit && (
                    <FormCheckbox
                      name="autoVoteProposedDates"
                      label={t("create.autoVoteProposedDates")}
                    />
                  )}
                </div>

                {!isFinalizedEdit && (
                  <ParticipantSelect
                    creatorId={eventToEdit ? eventToEdit.creatorId : user?.uid}
                    initialParticipantIds={eventToEdit?.participants}
                  />
                )}
              </div>

              <div className="flex shrink-0 flex-col gap-2 px-4 py-2.5 max-md:border-t md:px-6 md:pt-2 md:pb-6">
                {datesError && <p className="text-right text-sm font-medium text-destructive max-md:hidden">{datesError}</p>}
                <div className="flex justify-end">{submitButton}</div>
              </div>
            </div>

            {!isFinalizedEdit && (
              <div
                className={cn(
                  "bg-muted/10 flex-col p-4 max-md:pb-0 md:p-6 overflow-hidden w-full flex-1 min-h-0",
                  showMobileCalendar ? "flex" : "hidden md:flex",
                )}
              >
                <div className="md:hidden flex items-center mb-4">
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon"
                    onClick={() => setShowMobileCalendar(false)}
                    className="mr-2 -ml-2"
                  >
                    <ArrowLeft className="h-5 w-5" />
                  </Button>
                  <h3 className="font-semibold text-sm">{t("create.proposeDates")}</h3>
                </div>
                <h3 className="font-semibold mb-4 text-sm hidden md:block">{t("create.proposeDates")}</h3>
                <div className="min-h-0 flex-1 bg-background rounded-xl border shadow-sm flex flex-col overflow-auto">
                  <BigCalendar
                    fitContainer
                    view="month"
                    views={["month"]}
                    maxEventsPerDay={2}
                    selectionMode="range"
                    selectedDate={selectedRange}
                    events={calendarEvents}
                    disabledDates={{ before: startOfToday() }}
                    onDateChange={handleDateChange}
                    onEventClick={handleEventClick}
                    headerButtonContent={<CustomDateSlotsPopover onApply={handleApplyCustomSlots} />}
                  />
                </div>

                <div className="-mx-4 mt-4 flex shrink-0 flex-col gap-2 border-t px-4 py-2.5 md:hidden">
                  {datesError && <p className="text-right text-sm font-medium text-destructive">{datesError}</p>}
                  <div className="flex justify-end">{submitButton}</div>
                </div>
              </div>
            )}
          </form>
        </FormProvider>
      </DialogContent>
    </Dialog>
  );
};
