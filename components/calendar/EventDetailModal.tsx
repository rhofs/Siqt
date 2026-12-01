'use client';

import { closeOnBackdrop } from '../../lib/backdrop';
import { useState } from 'react';
import { pickableMembers } from '../../lib/workspaceMembers';
import BelongsToPicker from '../BelongsToPicker';
import AssigneePicker, { PersonPill } from '../AssigneePicker';
import { suggestEventAttendees } from '../../lib/assigneeSuggestions';
import { X, Trash2, MapPin } from 'lucide-react';
import { Event, HierarchyWorkspace, AppUser, useTaskStore } from '../../store/useTaskStore';
import DatesField from './DatesField';
import DateSheet from '../mobile/DateSheet';
import { AnimatePresence } from 'framer-motion';
import { useIsMobile } from '../../hooks/useIsMobile';
import { dropTime, eventRange } from '../../lib/eventDates';
import FloatingPopover from '../FloatingPopover';
import ColorSwatchPicker from '../ColorSwatchPicker';
import EventActivityPanel from './EventActivityPanel';
import EventFiles from './EventFiles';
import GoogleIcon from '../icons/GoogleIcon';
import { googleMapsSearchUrl } from '../../lib/googleMapsUrl';
import LocationAutocompleteInput from '../LocationAutocompleteInput';
import RepeatPicker from './RepeatPicker';
import { parseRecurrence } from '../../lib/recurrence';

// "5 Nov" for an occurrence's YYYY-MM-DD.
const occurrenceLabel = (key: string) => {
  const [y, m, d] = key.split('-').map(Number);
  return new Date(y, m - 1, d).toLocaleDateString(undefined, { day: 'numeric', month: 'short' });
};

// Exported so QuickCreatePopover offers the exact same palette when creating an event as this
// modal does when editing one — they were previously separate concerns only because the create
// popover had no color field at all.
export const EVENT_COLOR_CHOICES = ['#c89642', '#618cd1', '#9a61d1', '#349f7c', '#cd6565', '#31a0b3', '#cb6798', '#8d97a5'];

type EventDetailModalProps = {
  event: Event | null;
  workspaces: HierarchyWorkspace[];
  users: AppUser[];
  currentUserId: string | null;
  onClose: () => void;
  onUpdate: (patch: {
    title?: string;
    description?: string | null;
    location?: string | null;
    startDate?: string;
    endDate?: string;
    allDay?: boolean;
    color?: string | null;
    spaceId?: string | null;
    workspaceId?: string;
    recurrence?: string | null;
  }) => void;
  onSetAssignees: (assigneeIds: string[]) => void;
  onDelete: () => void;
  // Opened from one occurrence of a repeating event: that day (YYYY-MM-DD), and how to leave just it out.
  occurrenceKey?: string | null;
  onDeleteOccurrence?: () => void;
};

// Opens on clicking an Event bar in the Planner. Deliberately much smaller than the Task modal —
// no subtasks/docs/status/custom-fields, none of that concept applies to an Event. Does now have
// Activity & Comments (backlog #12 — see EventActivityPanel), the one thing from the Task modal
// that genuinely does apply here (a date-range edit needs somewhere to log to).
export default function EventDetailModal({ event, workspaces, users, currentUserId, onClose, onUpdate, onSetAssignees, onDelete, occurrenceKey, onDeleteOccurrence }: EventDetailModalProps) {
  const [titleDraft, setTitleDraft] = useState(event?.title ?? '');
  const [editingTitle, setEditingTitle] = useState(false);
  const [assigneePickerOpen, setAssigneePickerOpen] = useState(false);
  // The date window (DateSheet), opened on the dates or straight on one end's clock.
  const [dateDialog, setDateDialog] = useState<{ time?: 'start' | 'end' } | null>(null);
  const isMobile = useIsMobile();

  if (!event) return null;
  // An all-day event shows no times, whatever is stored on it — the old "All day" checkbox could be
  // ticked on an event that kept its 12:00–14:00.
  const startIso = new Date(event.startDate).toISOString();
  const endIso = new Date(event.endDate).toISOString();
  const shownStart = event.allDay ? dropTime(startIso)! : startIso;
  const shownEnd = event.allDay ? dropTime(endIso)! : endIso;
  const repeats = !!parseRecurrence(event.recurrence);

  // Per-assignee sync now (see EventGoogleSync in schema.prisma) — the badge only speaks for the
  // person actually looking at it: is *this* viewer's own Google Calendar one of the ones this
  // event is mirrored to. A teammate's own sync status isn't this viewer's business to see here.
  const syncedForViewer = !!currentUserId && event.googleSyncedUserIds.includes(currentUserId);
  const viewerGoogleEmail = users.find((u) => u.id === currentUserId)?.googleEmail;
  const commitTitle = () => {
    setEditingTitle(false);
    const trimmed = titleDraft.trim();
    if (trimmed && trimmed !== event.title) onUpdate({ title: trimmed });
    else setTitleDraft(event.title);
  };

  return (
    <>
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-scrim/70 backdrop-blur-xs" {...closeOnBackdrop(onClose)}>
      <div onClick={(e) => e.stopPropagation()} className="w-[420px] bg-neutral-900 border border-neutral-800 rounded-xl shadow-2xl overflow-hidden">
        {/* Same "where did this come from" tell as the ClickUp reference screenshot (Google icon
            + "in <account email>") — shown for any event synced to Google, whether it originated
            there or was pushed out from Siqt, not just imports. */}
        {syncedForViewer && (
          <div className="px-5 pt-3 flex items-center gap-1.5 text-[10px] text-neutral-500">
            <GoogleIcon className="w-3 h-3 shrink-0" />
            <span>
              {event.importedFromGoogle ? 'Google Calendar event' : 'Synced to your Google Calendar'}
              {viewerGoogleEmail ? ` · ${viewerGoogleEmail}` : ''}
            </span>
          </div>
        )}
        <div className="px-5 py-4 border-b border-neutral-800 flex items-center justify-between">
          {editingTitle ? (
            <input
              autoFocus
              value={titleDraft}
              onChange={(e) => setTitleDraft(e.target.value)}
              onBlur={commitTitle}
              onKeyDown={(e) => {
                if (e.key === 'Enter') commitTitle();
                if (e.key === 'Escape') {
                  setTitleDraft(event.title);
                  setEditingTitle(false);
                }
              }}
              className="flex-1 bg-neutral-950 border border-blue-500 rounded-lg px-2 py-1 text-sm text-app-strong focus:outline-none mr-2"
            />
          ) : (
            <button onClick={() => setEditingTitle(true)} className="font-bold text-sm text-app-strong cursor-text text-left truncate mr-2">
              {event.title}
            </button>
          )}
          <button onClick={onClose} className="text-neutral-400 hover:text-app-strong cursor-pointer shrink-0">
            <X className="w-3.5 h-3.5" />
          </button>
        </div>

        <div className="p-5 space-y-3 max-h-[80vh] overflow-y-auto">
          {/* Where the event belongs — who sees it, who can be on it — and how it moves. */}
          <div className="space-y-1.5">
            <label className="text-[10px] uppercase tracking-wide text-neutral-500 font-semibold">Belongs to</label>
            <BelongsToPicker
              full
              workspaces={workspaces}
              value={{ workspaceId: event.workspaceId, spaceId: event.spaceId }}
              onChange={(next) => {
                if (next.workspaceId !== event.workspaceId) {
                  const target = workspaces.find((w) => w.id === next.workspaceId);
                  const leaving = event.assignees.filter((a) => !target?.members.some((m) => m.id === a.id));
                  const where = target?.isPersonal ? 'Private' : target?.name ?? 'that workspace';
                  if (
                    leaving.length > 0 &&
                    !window.confirm(
                      `${leaving.map((a) => a.name.split(' ')[0]).join(', ')} ${leaving.length === 1 ? "isn't" : "aren't"} in ${where}, and will come off this event. Move it anyway?`
                    )
                  )
                    return;
                }
                onUpdate({ workspaceId: next.workspaceId, spaceId: next.spaceId });
              }}
            />
          </div>
          {/* The same Dates field as creating an event (components/calendar/DatesField.tsx): the dates
              open the date window, and the times sit under them — "Add start time" / "Add end time"
              straight to the clock face. This used to be two small popovers with a time dropdown and
              an "All day" checkbox, unlike anything in the create window ("Klokka kommer kun når jeg
              lager eventet, ikke om jeg endrer", 2026-11-13). All day is now what it is when creating:
              no time on either end (lib/eventDates.ts). */}
          <div className="space-y-1.5">
            <label className="text-[10px] uppercase tracking-wide text-neutral-500 font-semibold">Dates</label>
            <DatesField
              start={shownStart}
              end={shownEnd}
              endName="End"
              onOpen={(time) => setDateDialog({ time })}
              onClearTime={(which) => onUpdate(which === 'start' ? eventRange(dropTime(shownStart)!, shownEnd) : eventRange(shownStart, dropTime(shownEnd)))}
            />
          </div>

          {/* Repeating — "Kunne sette events som recurring" (2026-10-23). The dates above are the
              first occurrence's; changing them moves the whole series. */}
          <div className="space-y-1.5">
            <label className="text-[10px] uppercase tracking-wide text-neutral-500 font-semibold">Repeat</label>
            <RepeatPicker value={event.recurrence} startDate={event.startDate} onChange={(recurrence) => onUpdate({ recurrence })} />
            {repeats && (
              <p className="text-[10.5px] text-neutral-500">
                The dates are the first time it happens — changing them moves every occurrence. Drag one in the Planner to move only that one.
              </p>
            )}
          </div>

          {!event.spaceId && (
            <div className="space-y-1.5">
              <label className="text-[10px] uppercase tracking-wide text-neutral-500 font-semibold flex items-center gap-2">
                Color
                {/* Back to automatic: the one person's colour, or the default (CalendarView's eventColorOf). */}
                {event.color && (
                  <button
                    onClick={() => onUpdate({ color: null })}
                    className="normal-case tracking-normal font-normal text-[10.5px] text-blue-400 hover:text-blue-300 cursor-pointer"
                  >
                    Auto
                  </button>
                )}
              </label>
              <ColorSwatchPicker value={event.color} onChange={(color) => onUpdate({ color })} choices={EVENT_COLOR_CHOICES} size="sm" />
              {!event.color && event.assignees.length === 1 && (
                <p className="text-[10.5px] text-neutral-500 flex items-center gap-1.5">
                  <span className="w-2 h-2 rounded-full" style={{ backgroundColor: users.find((u) => u.id === event.assignees[0].id)?.color ?? event.assignees[0].color }} />
                  Shows in {event.assignees[0].name.split(' ')[0]}&apos;s colour while they are the only one on it.
                </p>
              )}
            </div>
          )}

          <div className="space-y-1.5">
            <label className="text-[10px] uppercase tracking-wide text-neutral-500 font-semibold flex items-center gap-1">
              <MapPin className="w-3 h-3" /> Location
            </label>
            <LocationAutocompleteInput
              value={event.location ?? ''}
              onChange={(v) => onUpdate({ location: v || null })}
              placeholder="Add a location..."
              className="w-full bg-neutral-950 border border-neutral-700 rounded-lg px-3 py-2 text-xs text-app-strong focus:outline-none focus:border-blue-500"
            />
            {event.location && (
              <a
                href={googleMapsSearchUrl(event.location)}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1 text-[10px] text-blue-400 hover:text-blue-300"
              >
                <MapPin className="w-2.5 h-2.5" /> View on Google Maps
              </a>
            )}
          </div>

          <div className="space-y-1.5">
            <label className="text-[10px] uppercase tracking-wide text-neutral-500 font-semibold">Description</label>
            <textarea
              value={event.description ?? ''}
              onChange={(e) => onUpdate({ description: e.target.value || null })}
              rows={3}
              placeholder="Add a description... (paste a picture to attach it)"
              className="w-full bg-neutral-950 border border-neutral-700 rounded-lg px-3 py-2 text-xs text-app-strong focus:outline-none focus:border-blue-500 resize-none"
            />
          </div>

          <EventFiles eventId={event.id} />

          <div className="space-y-1.5">
            <label className="text-[10px] uppercase tracking-wide text-neutral-500 font-semibold">Attendees</label>
            <div className="flex items-center gap-1.5 flex-wrap">
              {event.assignees.map((a) => (
                <PersonPill key={a.id} user={a} onRemove={() => onSetAssignees(event.assignees.map((x) => x.id).filter((id) => id !== a.id))} />
              ))}
              <FloatingPopover
                open={assigneePickerOpen}
                onClose={() => setAssigneePickerOpen(false)}
                panelClassName="w-72 md:w-64 bg-neutral-900 border border-neutral-800 rounded-xl shadow-2xl p-2"
                anchor={
                  <button
                    onClick={() => setAssigneePickerOpen((o) => !o)}
                    title="Add attendee"
                    className="w-6 h-6 rounded-full border border-dashed border-neutral-600 text-neutral-500 hover:border-blue-400 hover:text-blue-400 text-xs flex items-center justify-center cursor-pointer"
                  >
                    +
                  </button>
                }
              >
                <AssigneePicker
                  heading="Attendees"
                  people={pickableMembers(workspaces, users, event.workspaceId, event.assignees.map((a) => a.id))}
                  selectedIds={event.assignees.map((a) => a.id)}
                  suggestedIds={suggestEventAttendees(useTaskStore.getState().events, event.workspaceId, event.id)}
                  onToggle={(uid) => {
                    const ids = event.assignees.map((a) => a.id);
                    onSetAssignees(ids.includes(uid) ? ids.filter((id) => id !== uid) : [...ids, uid]);
                  }}
                  currentUserId={currentUserId}
                />
              </FloatingPopover>
            </div>
          </div>

          <EventActivityPanel eventId={event.id} />

          {repeats && occurrenceKey && onDeleteOccurrence && (
            <button
              onClick={() => {
                onDeleteOccurrence();
                onClose();
              }}
              className="w-full flex items-center justify-center gap-1.5 text-xs text-red-400 hover:text-red-300 hover:bg-red-500/10 py-2 rounded cursor-pointer transition"
            >
              <Trash2 className="w-3.5 h-3.5" /> Delete only this one ({occurrenceLabel(occurrenceKey)})
            </button>
          )}
          <button
            onClick={() => {
              onDelete();
              onClose();
            }}
            className="w-full flex items-center justify-center gap-1.5 text-xs text-red-400 hover:text-red-300 hover:bg-red-500/10 py-2 rounded cursor-pointer transition"
          >
            <Trash2 className="w-3.5 h-3.5" /> {repeats ? 'Delete every occurrence' : 'Delete event'}
          </button>
        </div>
      </div>
    </div>
    <AnimatePresence>
      {dateDialog && (
        <DateSheet
          dialog={!isMobile}
          initialTimeFor={dateDialog.time}
          start={shownStart}
          end={shownEnd}
          endName="End"
          onClose={() => setDateDialog(null)}
          onSave={(st, en) => {
            // An event always has dates: clearing both in the window changes nothing.
            const first = st ?? en;
            if (first) {
              const next = eventRange(first, en ?? st);
              if (next.startDate !== startIso || next.endDate !== endIso || next.allDay !== event.allDay) onUpdate(next);
            }
            setDateDialog(null);
          }}
        />
      )}
    </AnimatePresence>
    </>
  );
}
