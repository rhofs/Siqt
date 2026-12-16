'use client';

import TaskSeriesDialog from '../components/TaskSeriesDialog';
import TaskTemplateEditor from '../components/TaskTemplateEditor';
import { sortedStatusesOfTask, statusesOfTask } from '../lib/listStatuses';
import { offerCompleteSubtasks } from '../lib/completeSubtasks';
import { isDoneStatus } from '../lib/taskDoneDust';
import { closeOnBackdrop, closeTopOverlay, topOverlay } from '../lib/backdrop';
import { Suspense, useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { useRouter, usePathname, useSearchParams } from 'next/navigation';
import dynamic from 'next/dynamic';
import { AnimatePresence, motion, useAnimationControls } from 'framer-motion';
import {
  DndContext,
  closestCenter,
  pointerWithin,
  PointerSensor,
  useSensor,
  useSensors,
  useDroppable,
  useDraggable,
  DragOverlay,
  type DragEndEvent,
  type DragStartEvent,
  type DragOverEvent,
  type Modifier,
} from '@dnd-kit/core';
import { SortableContext, horizontalListSortingStrategy, verticalListSortingStrategy, arrayMove, useSortable } from '@dnd-kit/sortable';
import { CSS, getEventCoordinates } from '@dnd-kit/utilities';
import {
  Globe,
  List as ListIcon,
  Folder as FolderIconLucide,
  Calendar as CalendarIcon,
  CalendarOff,
  Bell,
  UserPlus,
  Paperclip,
  Bookmark,
  ClipboardList,
  MoreHorizontal,
  Settings2,
  CircleDot,
  Minus,
  Repeat,
  House as HouseIcon,
  UserCircle,
  LogOut,
  Archive,
  ArrowLeft,
  Plus,
  Pencil,
  Trash2,
  FolderInput,
  X,
  Maximize2,
  Undo2,
  CheckCircle2,
  Eye,
  EyeOff,
  Palette,
  RefreshCw,
  FileText,
  Check,
  MessageSquare,
  MessageCircle,
  ChevronUp,
  ChevronDown,
  Filter,
  Lock,
  ChevronRight,
  ChevronLeft,
  GripVertical,
  CornerDownRight,
  CornerUpLeft,
  ListPlus,
  ListMinus,
  Link2,
  Building2,
  Search,
  Unlink,
  ListChecks,
  ClipboardCheck,
  Settings,
  Copy,
  Users,
  type LucideIcon,
  BookOpen,
  AlignLeft,
  SlidersHorizontal,
} from 'lucide-react';
import { useTaskStore, HierarchySpace, HierarchyFolder, HierarchyList, HierarchyDocFolder, HierarchyRoom, HierarchyWorkspace, StatusDef, CustomFieldDef, Task, TaskDoc, AppUser } from '../store/useTaskStore';
import { useHistoryStore } from '../store/useHistoryStore';
import { hapticTap } from '../lib/haptics';
import SiqtMark from '../components/SiqtMark';
import BootScreen from '../components/BootScreen';
import { traceMoment } from '../lib/perfTrace';
import TaskCreateSheet, { type NewTaskInput } from '../components/mobile/TaskCreateSheet';
import { MATERIALIZE_MS } from '../components/TaskMaterialize';

// How long the launch intro lasts at least, counted from the start of the page load: "vi tåler å
// vente i allefall 3 sekunder på 'introen' om vi starter appen fresh, da får appen tid til å loade
// litt lenger i bakgrunnen". Before this the boot screen vanished the instant data arrived — often
// before its animation had begun — so the logo barely showed at all.
const INTRO_MIN_MS = 2800;
import { setNativeBackHandler, runNativeBackHandler, consumeIgnoredPopState, leaveApp } from '../lib/nativeBack';
import { Capacitor } from '@capacitor/core';
import { setMentionJumpHandler } from '../lib/mentionJump';
import { readStartPage } from '../lib/startPage';
import OfficeContext from '../components/mobile/OfficeContext';
import HomeContext from '../components/mobile/HomeContext';
import { CHAT_PUSH_MS, CHAT_PUSH_EASE } from '../lib/chatTransition';
import { armPush, releasePush } from '../lib/pushClock';
import TaskListSentinel from '../components/TaskListSentinel';
import { useSessionStore } from '../store/useSessionStore';
import { useChatStore, holdChatUpdates } from '../store/useChatStore';
import { usePresenceConnection } from '../lib/collab/usePresenceConnection';
import { SessionSync } from '../components/SessionSync';
import { signOut } from 'next-auth/react';
import { collectListIdsUnder, getOrderedListIds, planSidebarPlacement, type SidebarItemType } from '../lib/folderTree';
import { isDescendantOfDocFolder } from '../lib/docFolderTree';
import { buildNavQueryString, dateKey, parseNavUrl } from '../lib/navUrl';
import DatePickerPopover from '../components/DatePickerPopover';
import { startDateColor, dueDateColor, DATE_BADGE_COLOR_HEX, startDateTooltip, dueDateTooltip } from '../lib/dateBadgeColor';
import ColorSwatchPicker from '../components/ColorSwatchPicker';
import ConfirmDialog from '../components/ConfirmDialog';
import FloatingPopover from '../components/FloatingPopover';
import StatusEditor from '../components/StatusEditor';
import DraggedTaskCard from '../components/DraggedTaskCard';
import StatusGlyph, { statusKind } from '../components/StatusGlyph';
import { homeLabel, homeOfTask, workspaceColor } from '../lib/whereIs';
import { activeGlowStyle } from '../lib/activeGlowStyle';
import { copyToClipboard } from '../lib/copyToClipboard';
import { contextMenuPosition, fitMenuElement } from '../lib/contextMenuPosition';
import { formatBytes } from '../lib/formatBytes';
import AttachmentPreview, { type PreviewFile } from '../components/AttachmentPreview';
import { parseTaskTemplate, type AppTemplate } from '../lib/templates';
import DocExportMenu from '../components/collab/DocExportMenu';
import TaskRow, { ColumnDef } from '../components/TaskRow';
import FolderTree, { FOLDER_ICON_CHOICES, FOLDER_ICON_MAP, readCollapsedFolders } from '../components/FolderTree';
import CalendarView from '../components/calendar/CalendarView';
import QuickCreatePopover from '../components/calendar/QuickCreatePopover';
import EventDetailModal from '../components/calendar/EventDetailModal';
import SpaceHome from '../components/SpaceHome';
import DocsBrowser from '../components/DocsBrowser';
import DocSubpagesPanel from '../components/DocSubpagesPanel';
import { getChildDocs } from '../lib/docFolderTree';
import OfficePage from '../components/OfficePage';
import ManageableAvatar from '../components/ManageableAvatar';
import ChatPanel from '../components/ChatPanel';
import ChatThreadPanel from '../components/ChatThreadPanel';
import ChatSidebar from '../components/ChatSidebar';
import MyTasksPage from '../components/MyTasksPage';
import DirectMessagesPage from '../components/DirectMessagesPage';
import ProfilePage from '../components/ProfilePage';
import NotificationsPanel, { NotificationList, type AppNotification } from '../components/NotificationsPanel';
import QuickAddTaskRow, { type QuickAddExtras } from '../components/QuickAddTaskRow';
import { TaskPlannerToggle } from '../components/PlannerToggle';
import { dateFieldsByList, isTaskInPlanner, parsePlannerMarkerId, plannerDefaults, plannerMarkers } from '../lib/taskDates';
import { expandOccurrences, parseExceptions, parseOccurrenceId } from '../lib/recurrence';
import CommandPalette from '../components/CommandPalette';
import TrashPanel from '../components/TrashPanel';
import OnboardingFlow from '../components/OnboardingFlow';
import SettingsPanel, { readHiddenNavTabs, readHideWeekNumbers, type NavTabId } from '../components/SettingsPanel';
import type { NavTab, MenuTile } from '../components/mobile/navTypes';
import { CONTEXT_NAV_TAB_IDS } from '../components/mobile/navTypes';
import MobileBottomNav from '../components/mobile/MobileBottomNav';
import MobileSpacesSheet from '../components/mobile/MobileSpacesSheet';
import MobileDocPagesSheet from '../components/mobile/MobileDocPagesSheet';
import MobileCalendarFilterSheet from '../components/mobile/MobileCalendarFilterSheet';
import { useIsMobile } from '../hooks/useIsMobile';
import AccessControlPanel from '../components/AccessControlPanel';
import MentionText from '../components/MentionText';
import MentionTextarea from '../components/MentionTextarea';
import WikiView from '../components/wiki/WikiView';
import { archivedLast } from '../lib/archivedLast';
import InAppBanner from '../components/InAppBanner';
import ChatNotifier from '../components/ChatNotifier';
import { pickableMembers, taskAudience, taskPickableMembers, workspaceIdForList, workspaceIdForSpace } from '../lib/workspaceMembers';
import AssigneePicker, { PersonPill } from '../components/AssigneePicker';
import { suggestTaskAssignees } from '../lib/assigneeSuggestions';
import { PuffHost } from '../components/calendar/PuffBurst';
import UpdateReloader from '../components/UpdateReloader';

// Client-only: HocuspocusProvider needs `window.location` and a real WebSocket, neither available
// during SSR — a live collaborative editor has no reason to render server-side anyway.
const CollabDocEditor = dynamic(() => import('../components/collab/CollabDocEditor'), { ssr: false });
// Client-only for the same reason: a task's description is a live Doc too.
const TaskDescriptionDoc = dynamic(() => import('../components/TaskDescriptionDoc'), { ssr: false });
import type { MentionKind } from '../lib/mentions';

function DocTab({
  doc,
  isActive,
  onSelect,
  onDelete,
  onUnlink,
}: {
  doc: TaskDoc;
  isActive: boolean;
  onSelect: () => void;
  onDelete: () => void;
  onUnlink?: () => void;
}) {
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({ id: doc.id });
  const style = {
    transform: CSS.Transform.toString(transform),
    transition,
    opacity: isDragging ? 0.5 : 1,
  };
  // A doc with a spaceId is also a standalone Docs-tab doc — it has somewhere else to keep
  // living, so it gets a separate "detach without destroying" affordance next to Delete.
  const canUnlink = doc.spaceId !== null && onUnlink;

  // A document reads as a document: a card with its page icon, not a bare word — "'Post record debrief'
  // ser bare ut som tekst". Unlink and delete sit inside the card; they used to hang off its corner,
  // where the row's own scrolling cut the delete cross in half.
  return (
    <div
      ref={setNodeRef}
      style={style}
      {...attributes}
      {...listeners}
      className={`group/doc shrink-0 flex items-center rounded-lg border transition-colors ${
        isActive ? 'border-blue-500/50 bg-blue-500/10' : 'border-neutral-700 bg-neutral-900 hover:border-neutral-600'
      }`}
    >
      <button
        onClick={onSelect}
        title={isActive ? 'Close document' : 'Open document'}
        className={`flex items-center gap-1.5 pl-2.5 pr-1.5 py-1.5 text-[12px] font-medium cursor-pointer max-w-[220px] ${
          isActive ? 'text-blue-400' : 'text-neutral-300 hover:text-app-strong'
        }`}
      >
        <FileText className="w-3.5 h-3.5 shrink-0" />
        <span className="truncate">{doc.title || 'Untitled'}</span>
      </button>
      {canUnlink && (
        <button
          onClick={(e) => {
            e.stopPropagation();
            onUnlink();
          }}
          title="Unlink from this task (keeps the doc in the Docs tab)"
          className="w-6 h-6 rounded-md flex items-center justify-center text-neutral-500 hover:text-blue-400 hover:bg-neutral-800 opacity-60 group-hover/doc:opacity-100 cursor-pointer"
        >
          <Unlink className="w-3 h-3" />
        </button>
      )}
      <button
        onClick={(e) => {
          e.stopPropagation();
          onDelete();
        }}
        title="Delete document (moves it to Trash)"
        className="w-6 h-6 mr-1 rounded-md flex items-center justify-center text-neutral-500 hover:text-red-400 hover:bg-neutral-800 opacity-60 group-hover/doc:opacity-100 cursor-pointer"
      >
        <X className="w-3.5 h-3.5" />
      </button>
    </div>
  );
}

function SortableColumnHeader({
  col,
  onToggleSort,
  sortIcon,
  onContextMenuOpen,
  onResize,
  onResetWidth,
}: {
  col: ColumnDef;
  onToggleSort: () => void;
  sortIcon: React.ReactNode;
  onContextMenuOpen?: (e: React.MouseEvent) => void;
  onResize: (deltaPx: number) => void;
  onResetWidth: () => void;
}) {
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({ id: col.key });
  const style = {
    transform: CSS.Transform.toString(transform),
    transition,
    opacity: isDragging ? 0.4 : 1,
  };

  return (
    <div
      ref={setNodeRef}
      style={style}
      {...attributes}
      {...listeners}
      onContextMenu={(e) => {
        e.preventDefault();
        onContextMenuOpen?.(e);
      }}
      className="group/col relative text-center flex items-center justify-center gap-1 cursor-grab active:cursor-grabbing select-none"
      title="Drag to reorder, right-click for more options"
    >
      <button onClick={onToggleSort} className="hover:text-neutral-300 cursor-pointer flex items-center gap-1">
        {col.label} {sortIcon}
      </button>
      {/* The right-click menu, also as ClickUp's "···" on hover — a menu nobody can see is one nobody
          finds (it is where Edit statuses lives for the Status column). */}
      {onContextMenuOpen && (
        <button
          onPointerDown={(e) => e.stopPropagation()}
          onClick={(e) => {
            e.stopPropagation();
            onContextMenuOpen(e);
          }}
          title="Column options"
          className="absolute right-2 top-1/2 -translate-y-1/2 w-5 h-5 rounded flex items-center justify-center text-neutral-500 hover:text-neutral-200 hover:bg-neutral-800 opacity-0 group-hover/col:opacity-100 transition-opacity cursor-pointer"
        >
          <MoreHorizontal className="w-3.5 h-3.5" />
        </button>
      )}
      <ColumnResizeHandle onResize={onResize} onReset={onResetWidth} />
    </div>
  );
}

function ColumnResizeHandle({ onResize, onReset }: { onResize: (deltaPx: number) => void; onReset: () => void }) {
  const [resizing, setResizing] = useState(false);

  return (
    <div
      onPointerDown={(e) => {
        e.stopPropagation();
        e.preventDefault();
        setResizing(true);
        (e.target as HTMLElement).setPointerCapture(e.pointerId);
      }}
      onPointerMove={(e) => {
        if (!resizing) return;
        e.stopPropagation();
        onResize(e.movementX);
      }}
      onPointerUp={(e) => {
        e.stopPropagation();
        setResizing(false);
      }}
      onClick={(e) => e.stopPropagation()}
      onDoubleClick={(e) => {
        e.stopPropagation();
        onReset();
      }}
      title="Drag to resize, double-click to reset"
      className={`absolute top-0 right-0 h-full w-2 -mr-1 cursor-col-resize z-10 ${resizing ? 'bg-blue-500/60' : 'hover:bg-blue-500/40'}`}
    />
  );
}

function DroppableSidebarItem({
  id,
  dragId,
  children,
}: {
  id: string;
  dragId: string;
  children: (isOver: boolean, dragHandleProps: { attributes: any; listeners: any; isDragging: boolean }) => React.ReactNode;
}) {
  const { setNodeRef: setDropRef, isOver } = useDroppable({ id });
  const { setNodeRef: setDragRef, attributes, listeners, isDragging } = useDraggable({ id: dragId });
  const setNodeRef = (node: HTMLElement | null) => {
    setDropRef(node);
    setDragRef(node);
  };
  return (
    <div ref={setNodeRef} style={isDragging ? { opacity: 0.4 } : undefined}>
      {children(isOver, { attributes, listeners, isDragging })}
    </div>
  );
}

function SortableFieldOption({
  option,
  colorChoices,
  onChangeLabel,
  onChangeColor,
  onDelete,
}: {
  option: { id: string; label: string; color: string };
  colorChoices: string[];
  onChangeLabel: (label: string) => void;
  onChangeColor: (color: string) => void;
  onDelete: () => void;
}) {
  const [paletteOpen, setPaletteOpen] = useState(false);
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({ id: option.id });
  const style = { transform: CSS.Transform.toString(transform), transition, opacity: isDragging ? 0.5 : 1 };

  return (
    <div ref={setNodeRef} style={style} className="space-y-1">
      <div className="flex items-center gap-2">
        <span {...attributes} {...listeners} className="text-neutral-600 hover:text-neutral-400 cursor-grab active:cursor-grabbing shrink-0">
          <GripVertical className="w-3.5 h-3.5" />
        </span>
        <button
          onClick={() => setPaletteOpen((o) => !o)}
          className="w-5 h-5 rounded-full shrink-0 cursor-pointer ring-1 ring-neutral-700"
          style={{ backgroundColor: option.color }}
        />
        <input
          value={option.label}
          onChange={(e) => onChangeLabel(e.target.value)}
          className="flex-1 min-w-0 bg-neutral-950 border border-neutral-700 rounded-lg px-2 py-1 text-xs text-app-strong focus:outline-none focus:border-blue-500"
        />
        <button onClick={onDelete} className="text-neutral-500 hover:text-red-400 text-xs cursor-pointer shrink-0">
          <Trash2 className="w-3.5 h-3.5" />
        </button>
      </div>
      {paletteOpen && (
        <div className="pl-6">
          <ColorSwatchPicker value={option.color} onChange={onChangeColor} choices={colorChoices} size="sm" />
        </div>
      )}
    </div>
  );
}

// Muted/pastel variants of the base Tailwind accent hues — same hues, lower saturation
// and slightly lifted lightness so status pills, calendar bars, and sidebar color dots
// read as soft accents instead of solid neon fills.
export const DEFAULT_STATUSES: StatusDef[] = [
  // Calm grey, not the old mustard (#c89642) — "den gulfargen, synes den er så stygg" (2026-10-02).
  { id: 'default-todo', name: 'To Do', color: '#8d97a5', order: 0 },
  { id: 'default-progress', name: 'In Progress', color: '#618cd1', order: 1 },
  { id: 'default-review', name: 'Review', color: '#9a61d1', order: 2 },
  { id: 'default-done', name: 'Done', color: '#349f7c', order: 3, isDone: true },
];

const FIELD_COLOR_CHOICES = ['#c89642', '#618cd1', '#9a61d1', '#349f7c', '#cd6565', '#31a0b3', '#cb6798', '#8d97a5'];

// Icon per activity-log kind (Comment.activityKind) — same neutral Lucide icon language as the
// rest of the app instead of emoji. Entries logged before this existed have `activityKind: null`
// and fall back to the plain dot marker in the render below.
const ACTIVITY_ICONS: Record<string, LucideIcon> = {
  created: Plus,
  title: Pencil,
  status: RefreshCw,
  archived: CheckCircle2,
  unarchived: Undo2,
  becameSubtask: CornerDownRight,
  leftSubtask: CornerUpLeft,
  movedList: FolderInput,
  datesChanged: CalendarIcon,
  assigned: UserCircle,
  unassigned: UserCircle,
  subtaskAdded: ListPlus,
  subtaskRemoved: ListMinus,
  docCreated: FileText,
  docDeleted: Trash2,
  docEdited: Pencil,
  descriptionEdited: AlignLeft,
  fileAdded: Paperclip,
  fileRemoved: Paperclip,
  customField: SlidersHorizontal,
  privacy: Lock,
  planner: CalendarIcon,
};

const listPathLabel = (space: HierarchySpace, listId: string): string => {
  const list = space.lists.find((l) => l.id === listId);
  if (!list) return '';
  const parts: string[] = [list.name];
  let folderId = list.folderId;
  while (folderId) {
    const folder = space.folders.find((f) => f.id === folderId);
    if (!folder) break;
    parts.unshift(folder.name);
    folderId = folder.parentId;
  }
  return parts.join(' / ');
};

const DEFAULT_COLUMN_WIDTHS: Record<string, number> = { name: 280 };
// Mirrors MobileBottomNav.tsx's own `NAV_CLOSED_HEIGHT` (4.75rem tab-row height + safe-area) plus
// its `ISLAND_EXTRA_BOTTOM_GAP_PX` (10px external gap below the island) — kept as a literal
// Tailwind arbitrary-value class (not built from a template string) so Tailwind's static content
// scanner can actually find and generate it; a runtime-interpolated class name here would silently
// produce no CSS at all. Used by Planner's Month "Fit" view, which has no scroll of its own (unlike
// Chat/Board) to bring a nav-obscured bottom row back into view, so it needs real, precisely-sized
// clearance instead of the "just let content run under it" treatment that works for scrolling lists.

// Keeps a right-click / long-press menu inside the screen.
//
// All six menus below were positioned with the raw pointer coordinates, which is fine on a desktop
// where you rarely click within 200px of the right edge, and wrong on a phone where half the screen
// is within 200px of it. Reported from a device: long-pressing a Space on the right-hand side of the
// row opened a menu with its labels cut off past the edge.
//
// The width is the one thing here that is not measured, because every one of these menus is `w-48`
// by construction — if that ever stops being true, this constant is where it breaks. Vertical uses a
// deliberately generous estimate rather than a measurement: these menus hold between two and six
// short items, and opening slightly higher than strictly necessary near the bottom of the screen is
// invisible, while overflowing it is not.
const NAV_TOTAL_HEIGHT_PB_CLASS = 'pb-[calc(4.75rem+env(safe-area-inset-bottom)+10px)]';

// The search pill's own *static* label (shown before it's even tapped), not just what
// CommandPalette shows once it's open — per direct feedback: "the same should be written in the
// search bar before you press it" for whatever it's actually scoped to search (see
// CommandPalette.tsx's own scopeKind, which this mirrors exactly). Used by both the desktop pill
// and the mobile per-view header pill below, so the two can never drift out of sync with each
// other or with what actually happens once tapped.
// Shared by both panes of the chat push transition so they cannot drift out of step — two
// different curves would make the incoming pane arrive before or after the outgoing one settles,
// which is exactly what breaks the illusion that one is sliding over the other.
//
// easeOut, not a spring: this is a screen moving under a finger's intent, not an object with
// weight. A spring's overshoot on a full-screen pane reads as a wobble rather than as energy.
//
// It was never linear, but it has been a pure ease-out until now, which starts at maximum speed —
// and a movement that begins abruptly cannot feel smooth however carefully it lands. Both ends are
// eased now, with the acceleration kept short so the response to the tap is still immediate.
// Now an ease-in-OUT, not a pure ease-out. The previous curve started at full speed, which is what
// kept it from feeling smooth however long it ran: motion that begins abruptly reads as a jump no
// matter how gracefully it ends. A short acceleration at the start gives the eye something to
// follow into the movement, and the long tail still does the braking.
//
// Both values moved to lib/chatTransition.ts, because ChatSidebar has to fade its selected row out
// on exactly the same curve and duration — see that file.
const CHAT_PUSH_TRANSITION = { duration: CHAT_PUSH_MS / 1000, ease: CHAT_PUSH_EASE };

// Views reached only from the launcher, which in the contexts layout are a level below a context
// rather than a place of their own — so Back has somewhere to go from each of them. Planner is
// deliberately absent: it is a tab, not a destination inside one.
const DEEP_LAUNCHER_VIEWS: string[] = ['profile', 'mytasks', 'directMessages'];

// A workspace's own mark: its logo if it has one, otherwise the first letter of its name on its own
// colour. The fallback is the normal case, not a degraded one — most workspaces will never upload
// anything, and a letter on a chosen colour is a perfectly good identity.
//
// The accent blue is the last resort, for workspaces that predate the colour field. It is also why
// picking a colour matters more than it looks: without one, every workspace's mark is the same blue
// square, which is no identification at all once the mark is the thing you navigate by.
function WorkspaceMark({
  workspace,
  className = 'w-6 h-6 rounded-md text-[11px]',
}: {
  workspace: { name: string; color: string | null; avatarUrl: string | null } | null | undefined;
  className?: string;
}) {
  if (workspace?.avatarUrl) {
    // eslint-disable-next-line @next/next/no-img-element
    return <img src={workspace.avatarUrl} alt={workspace.name} className={`${className} object-cover shrink-0`} />;
  }
  return (
    <span
      className={`${className} shrink-0 flex items-center justify-center font-bold text-white`}
      style={{ backgroundColor: workspace?.color ?? '#2563eb' }}
    >
      {(workspace?.name ?? '?').slice(0, 1).toUpperCase()}
    </span>
  );
}

const searchPillLabel = (view: string) =>
  view === 'docs' ? 'Search docs...' : view === 'chat' ? 'Search chats and channels...' : 'Search...';

const NAME_WIDTH_RANGE = { min: 140, max: 640 };
const COLUMN_WIDTH_RANGE = { min: 70, max: 300 };
// What a List shows before anyone has said otherwise, and what a List whose stored value is
// unreadable falls back to. Named rather than written inline twice, because the two copies would
// eventually disagree about what "default" means and only one of them is the one people see.
const DEFAULT_VISIBLE_COLUMNS = ['status', 'assignee', 'startDate', 'dueDate'];

// Total: a stored value that is missing, malformed or not an array of strings resolves to the
// defaults rather than throwing. This is read on every List open, and a board that refuses to render
// because someone hand-edited a row is a worse failure than a board with the wrong columns.
// Same totality rule as parseVisibleColumns: anything unreadable resolves to the defaults rather
// than throwing, because this runs on every List open and a board that refuses to render is worse
// than a board with default widths. Non-numeric entries are dropped individually so one bad value
// cannot discard a whole layout.
function parseColumnWidths(json: string | null | undefined): Record<string, number> {
  if (!json) return DEFAULT_COLUMN_WIDTHS;
  try {
    const parsed = JSON.parse(json);
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return DEFAULT_COLUMN_WIDTHS;
    const clean: Record<string, number> = {};
    for (const [key, value] of Object.entries(parsed)) {
      if (typeof value === 'number' && Number.isFinite(value)) clean[key] = value;
    }
    return { ...DEFAULT_COLUMN_WIDTHS, ...clean };
  } catch {
    return DEFAULT_COLUMN_WIDTHS;
  }
}

type ListSort = { by: 'none' | 'dueDate' | 'startDate' | 'name'; order: 'asc' | 'desc' };
const DEFAULT_LIST_SORT: ListSort = { by: 'none', order: 'asc' };
const SORT_FIELDS = ['none', 'dueDate', 'startDate', 'name'] as const;

// Total, like the other two parsers here: unreadable resolves to manual order rather than throwing.
function parseListSort(json: string | null | undefined): ListSort {
  if (!json) return DEFAULT_LIST_SORT;
  try {
    const parsed = JSON.parse(json);
    const by = (SORT_FIELDS as readonly string[]).includes(parsed?.by) ? parsed.by : 'none';
    return { by, order: parsed?.order === 'desc' ? 'desc' : 'asc' };
  } catch {
    return DEFAULT_LIST_SORT;
  }
}

function parseVisibleColumns(json: string | null | undefined): string[] {
  if (!json) return DEFAULT_VISIBLE_COLUMNS;
  try {
    const parsed = JSON.parse(json);
    if (!Array.isArray(parsed)) return DEFAULT_VISIBLE_COLUMNS;
    const keys = parsed.filter((k): k is string => typeof k === 'string');
    // An empty array is a real choice — every column switched off — and must survive a reload as
    // itself rather than being read as "unconfigured" and silently refilled.
    return keys;
  } catch {
    return DEFAULT_VISIBLE_COLUMNS;
  }
}
const ACTIVITY_PANEL_STORAGE_KEY = 'siqt.showActivityPanel';
const COLLAPSED_SPACES_STORAGE_KEY = 'siqt.collapsedSpaces';
// What the Planner filter hides — List ids, and the ids of List-less workspaces hidden there.
const PLANNER_HIDDEN_STORAGE_KEY = 'siqt.plannerHidden';
// Tasks whose document section was closed — see setTaskDocClosed.
const CLOSED_TASK_DOCS_STORAGE_KEY = 'siqt.closedTaskDocs';

// Same "only persist the collapsed ones" shape as FolderTree.tsx's readCollapsedFolders —
// Spaces default to expanded, so the minority (collapsed) is what's worth remembering.
function readCollapsedSpaces(): Set<string> {
  if (typeof window === 'undefined') return new Set();
  try {
    const raw = localStorage.getItem(COLLAPSED_SPACES_STORAGE_KEY);
    return raw ? new Set(JSON.parse(raw)) : new Set();
  } catch {
    return new Set();
  }
}

function setSpaceCollapsed(spaceId: string, collapsed: boolean) {
  try {
    const next = readCollapsedSpaces();
    if (collapsed) next.add(spaceId);
    else next.delete(spaceId);
    localStorage.setItem(COLLAPSED_SPACES_STORAGE_KEY, JSON.stringify([...next]));
  } catch {}
}

const timeAgo = (dateStr: string | Date) => {
  const diffMs = Date.now() - new Date(dateStr).getTime();
  const mins = Math.floor(diffMs / 60000);
  if (mins < 1) return 'just now';
  if (mins < 60) return `${mins}m ago`;
  const hrs = Math.floor(mins / 60);
  if (hrs < 24) return `${hrs}h ago`;
  const days = Math.floor(hrs / 24);
  return `${days}d ago`;
};

// The dragged card sits centred (vertically) on the pointer, wherever on the row it was grabbed — so
// what you see and what is measured are one place (the task drop-target effect measures the pointer).
const centerOverlayOnPointer: Modifier = ({ activatorEvent, draggingNodeRect, transform }) => {
  if (!activatorEvent || !draggingNodeRect) return transform;
  const at = getEventCoordinates(activatorEvent);
  if (!at) return transform;
  const grabbedAt = at.y - draggingNodeRect.top;
  const half = Math.min(draggingNodeRect.height, 36) / 2;
  return { ...transform, y: transform.y + grabbedAt - half };
};

export default function Home() {
  return (
    <Suspense fallback={null}>
      <PageContent />
    </Suspense>
  );
}

function PageContent() {
  const {
    tasks,
    events,
    workspaces,
    users,
    comments,
    docs,
    activeWorkspaceId,
    lastRealWorkspaceId,
    setActiveWorkspaceId,
    activeSpaceId,
    activeListIds,
    isLoading,
    showArchived,
    activeView,
    setActiveView,
    calendarGranularity,
    calendarFocusDate,
    setCalendarGranularity,
    setCalendarFocusDate,
    activeDocFolderId,
    activeStandaloneDocId,
    setDocsNavigation,
    activeOfficeUserId,
    setActiveOfficeUserId,
    activeOfficeRoomId,
    setActiveOfficeRoomId,
    fetchInitialData,
    setNavigation,
    setShowArchived,
    optimisticMoveTask,
    optimisticCreateTask,
    optimisticCreateEvent,
    updateEvent,
    optimisticSetEventAssignees,
    deleteEvent,
    optimisticDeleteTask,
    optimisticArchiveTask,
    optimisticSetAssignees,
    optimisticSetDates,
    optimisticSetList,
    optimisticSetParent,
    optimisticSetTitle,
    optimisticSetDescription,
    setTaskPrivacy,
    createCustomField,
    updateCustomField,
    deleteCustomField,
    updateUser,
    setUsername,
    markOnboarded,
    duplicateTask,
    duplicateList,
    duplicateSpaceDoc,
    duplicateFolder,
    createRoom,
    updateRoom,
    deleteRoom,
    assignUserToRoom,
    updateWorkspaceMessage,
    createWorkspace,
    addWorkspaceMember,
    removeWorkspaceMember,
    deleteWorkspace,
    memberInvitesIncoming,
    fetchMemberInvites,
    acceptMemberInvite,
    declineMemberInvite,
    refetchTasks,
    refetchEvents,
    ensurePersonalWorkspace,
    updateSpace,
    reorderSpace,
    createSpace,
    deleteSpace,
    moveList,
    reorderList,
    reorderTaskByGesture,
    setListVisibleColumns,
    setListColumnWidths,
    setListSort,
    templates,
    fetchTemplates,
    saveTemplate,
    deleteTemplate,
    updateTemplate,
    createTaskFromTemplate,
    applyTemplateToTask,
    addTaskAttachment,
    removeTaskAttachment,
    updateList,
    deleteList,
    archiveList,
    moveFolder,
    updateFolder,
    deleteFolder,
    updateDocFolder,
    moveDocFolder,
    deleteDocFolder,
    createSpaceDoc,
    updateSpaceDoc,
    moveSpaceDoc,
    moveDocToBoardFolder,
    reorderSpaceDoc,
    deleteSpaceDoc,
    archiveSpaceDoc,
    setDocTaskLink,
    fetchComments,
    addComment,
    logActivity,
    fetchDocs,
    createDoc,
    updateDoc,
    deleteDoc,
    reorderDocs,
  } = useTaskStore();

  const { currentUserId } = useSessionStore();
  // Keep this phone's push token current with the server at every launch (lib/nativePush.ts's
  // syncNativePushToken has why). A no-op in a browser; never prompts for permission.
  useEffect(() => {
    if (!currentUserId) return;
    void import('../lib/nativePush').then((m) => m.syncNativePushToken());
  }, [currentUserId]);
  usePresenceConnection(activeWorkspaceId ?? null);
  const isMobile = useIsMobile();

  // Unread badges (Phase 8) — fetched here, not just inside ChatSidebar (which only mounts once
  // the user has already navigated into Chat), so the nav-rail/Me-zone badges below can show
  // *before* the user opens it. No global "anything changed anywhere" broadcast room exists (the
  // real-time signal is per-channel, only for whatever's open in ChatPanel) — a 30s poll is the
  // pragmatic, no-new-infrastructure way to keep these reasonably fresh otherwise.
  const chatChannelsByWorkspace = useChatStore((s) => s.channelsByWorkspace);
  const chatDms = useChatStore((s) => s.dms);
  const fetchChatChannels = useChatStore((s) => s.fetchChannels);
  const fetchChatDMs = useChatStore((s) => s.fetchDMs);
  // Drives the Connections badge (desktop Me zone + mobile launcher tile) — see the poll effect
  // below for why this needed fetching at app level at all.
  const fetchConnectionRequests = useChatStore((s) => s.fetchConnectionRequests);
  const connectionRequestsIncoming = useChatStore((s) => s.connectionRequestsIncoming);
  const createOrOpenDM = useChatStore((s) => s.createOrOpenDM);
  const setActiveChatChannelId = useChatStore((s) => s.setActiveChannelId);
  // Read as a plain id (not the resolved channel object) specifically so it can be encoded into
  // the URL and compared by value — the resolved object is derived separately below, and selecting
  // an object literal here is exactly the infinite-render-loop trap documented in Known bugs.
  const activeChatChannelId = useChatStore((s) => s.activeChannelId);
  // The Wiki page being read, or null for its cover. Page state here rather than in the wiki
  // component so it lives in the URL with the rest of the navigation (see lib/navUrl.ts).
  const [activeWikiPageId, setActiveWikiPageId] = useState<string | null>(null);
  const setActiveChatSidebarTab = useChatStore((s) => s.setActiveChatSidebarTab);

  // "Send DM" from ManageableAvatar (Office, backlog #9) — jumps straight into the real
  // conversation instead of just navigating to Chat and leaving the user to find/start it
  // themselves. Same createOrOpenDM + setActiveChannelId + setActiveChatSidebarTab shape
  // ChatSidebar.tsx's own "start a new chat" flow already uses.
  const handleStartDMFromOffice = async (targetUserId: string) => {
    if (!currentUserId || targetUserId === currentUserId) return;
    const dm = await createOrOpenDM([currentUserId, targetUserId]);
    if (!dm) return;
    setActiveChatChannelId(dm.id);
    setActiveChatSidebarTab('dms');
    setActiveView('chat');
  };
  useEffect(() => {
    fetchChatDMs();
    if (activeWorkspaceId) fetchChatChannels(activeWorkspaceId);
    const interval = setInterval(() => {
      fetchChatDMs();
      if (activeWorkspaceId) fetchChatChannels(activeWorkspaceId);
    }, 30000);
    return () => clearInterval(interval);
  }, [activeWorkspaceId, fetchChatDMs, fetchChatChannels]);
  // Channels (current workspace) + DMs (all, workspace-agnostic) — both now live under the one
  // Chat nav-rail tab (components/ChatSidebar.tsx's Channels/DMs toggle), so one combined badge.
  const chatUnreadCount = useMemo(() => {
    const channelsUnread = activeWorkspaceId ? (chatChannelsByWorkspace[activeWorkspaceId] || []).reduce((sum, c) => sum + (c.unreadCount || 0), 0) : 0;
    const dmsUnread = chatDms.reduce((sum, d) => sum + (d.unreadCount || 0), 0);
    return channelsUnread + dmsUnread;
  }, [chatChannelsByWorkspace, activeWorkspaceId, chatDms]);

  // The same two numbers, kept apart — because in the contexts layout the two kinds of conversation
  // live in two different places, and one combined badge could not say which.
  //
  // This exists because removing the Chat tile left nowhere for unread to show at all: the per-DM
  // and per-channel counts are inside their lists, which you only see once you have already gone
  // looking. Push notifications were unaffected and still arrive, but the app itself had gone quiet,
  // which is the half nobody notices until a message is missed.
  const dmUnreadCount = useMemo(() => chatDms.reduce((sum, d) => sum + (d.unreadCount || 0), 0), [chatDms]);
  const channelUnreadCount = useMemo(
    () =>
      activeWorkspaceId
        ? (chatChannelsByWorkspace[activeWorkspaceId] || []).reduce((sum, c) => sum + (c.unreadCount || 0), 0)
        : 0,
    [chatChannelsByWorkspace, activeWorkspaceId]
  );

  // Same "fetch eagerly + 30s poll" shape as the chat unread badges just above — a workspace
  // invite (backlog #8) should be noticeable in the switcher without having to already be
  // looking at it, and there's no push mechanism for this yet either.
  useEffect(() => {
    fetchMemberInvites();
    const interval = setInterval(fetchMemberInvites, 30000);
    return () => clearInterval(interval);
  }, [fetchMemberInvites]);

  // Incoming/outgoing connection requests, same shape again — and this one was a real bug, not
  // just a freshness improvement: nothing in the app called fetchConnectionRequests on load at
  // all. The store action and the whole accept/decline UI in DirectMessagesPage existed, but the
  // list was only ever populated *after* the user themselves accepted, declined, or sent
  // something — so an incoming request was completely invisible to the person who had to act on
  // it. Reported live: "Can send request, dont see it anywhere. how do we accept/reject?"
  useEffect(() => {
    fetchConnectionRequests();
    const interval = setInterval(fetchConnectionRequests, 30000);
    return () => clearInterval(interval);
  }, [fetchConnectionRequests]);

  // Same "poll every 30s, no new infrastructure" shape as the two above — Tasks/Events have no
  // real-time push at all (unlike Chat's Hocuspocus room or Docs' collaborative editing), so a
  // change made on one device/tab was never reflected on another until a manual page reload.
  // Reported live: added something on mobile, had to refresh on PC to see it in the calendar.
  // Scoped to 'board'/'calendar' specifically (not always-on like the two polls above) since a
  // full task/event refetch is heavier than a small unread-count query — only worth the traffic
  // while actually looking at data that could go stale.
  useEffect(() => {
    if (activeView !== 'board' && activeView !== 'calendar') return;
    const interval = setInterval(() => {
      refetchTasks();
      refetchEvents();
    }, 30000);
    return () => clearInterval(interval);
  }, [activeView, refetchTasks, refetchEvents]);

  // Just for the breadcrumb's "/ #channel-name" or "/ Someone" segment — the channel/DM list and
  // messages themselves live inside ChatSidebar/ChatPanel, which read the rest of useChatStore
  // directly. Checks real channels (current workspace) and DMs (flat, workspace-agnostic) since
  // both now share the one 'chat' view.
  //
  // Split into two steps deliberately — a real, previously-shipped infinite-render-loop bug lived
  // here: the Zustand selector used to build the {kind, text} object directly inline, which
  // constructs a brand-new object on literally every store read (not just when the active
  // channel/DM actually changes). Zustand's hook re-invokes the selector on every store update
  // (the 30s chat-unread poll above alone guarantees a few per minute) and compares the result by
  // reference — a selector that never returns a stable reference makes React's
  // useSyncExternalStore conclude the snapshot is perpetually "unstable," which manifests as an
  // uncatchable render loop (repeating update/dispatch frames in the console, the tab hanging or
  // showing a generic browser error page — reported live as "This page couldn't load" every time
  // a DM was opened). Fix: the selector itself returns a stable reference pulled straight from the
  // store's own arrays (.find() on an unchanged array element is reference-stable across
  // re-renders, same safe shape the old channel-only version of this selector already had) — the
  // {kind, text} object is now built in a separate useMemo, which only ever runs when that
  // reference (or currentUserId) actually changes.
  // Everything that changes when a conversation opens or closes reads this, not activeChatEntity
  // directly — the search pill, the floating nav, the pane switch. If any one of them used the raw
  // value it would flip at a different moment than the others and something would jump mid-slide,
  // which is the same class of bug as the shared padding fixed a round earlier.
  // True from the moment Back is pressed until the slide-out has finished. Without it, pressing
  // Back cleared activeChannelId instantly, ChatPanel re-rendered as its "Pick a channel" empty
  // state, and what actually slid off screen was a blank pane — the conversation never animated
  // away at all. Reported as "går for fort vekk", which is what a disappearance looks like when
  // you expect a movement. The store is cleared only once the animation is done.
  // Mobile only. Selection checkboxes used to sit permanently on every row, immediately outside the
  // status circle — two controls of near-identical size where only "square vs round" told them
  // apart, on a surface where a mistap is easy. They now appear only after Select is pressed.
  // Desktop is untouched: there the checkbox is already hidden until the row is hovered, which is
  // an affordance a touch screen simply does not have.
  // How many rows of the task list are actually rendered. The list used to render every task it
  // had, so cost grew linearly: 102 tasks was already measurable and a real workspace will hold far
  // more.
  //
  // Incremental rendering rather than true virtualisation, deliberately. Windowing keeps the DOM
  // constant at any list size, but every row here participates in three things that assume it
  // exists — dnd-kit drag-and-drop, framer-motion's shared `layoutId` transition into the task
  // modal, and AnimatePresence enter/exit — and windowing breaks all three for anything scrolled
  // out of view. Growing the window keeps every rendered row behaving exactly as it does today and
  // still removes the thing that actually hurts: one enormous synchronous render.
  //
  // Declared HERE, with the other hooks, and not beside taskListNavKey where it is used. That spot
  // is below `if (isLoading) return …`, so these two hooks ran only after loading finished — React
  // saw a different number of hooks between renders and tore the whole page down. Build and
  // typecheck both pass on that; it only fails at runtime, which is exactly why it reached the
  // device. Every hook in this component belongs above that early return.
  const TASK_PAGE_SIZE = 30;
  const [visibleTaskCount, setVisibleTaskCount] = useState(TASK_PAGE_SIZE);
  // Tasks whose subtasks are folded out in the List view (desktop) — ClickUp's arrow: "trykke på en
  // sånn pil ned, og så ser du alle subtasks under, og i subtasks kan du også gjøre det videre".
  const [expandedTaskIds, setExpandedTaskIds] = useState<Set<string>>(() => new Set());
  const toggleTaskExpanded = useCallback((id: string) => {
    setExpandedTaskIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }, []);
  // The launch intro: the boot screen stays over the freshly loaded app until INTRO_MIN_MS after the
  // page began loading (at least a moment, so its exit always plays), then fades away. Above the
  // isLoading return, as every hook here must be.
  const [bootDone, setBootDone] = useState(false);
  useEffect(() => {
    if (isLoading || bootDone) return;
    const t = window.setTimeout(() => setBootDone(true), Math.max(150, INTRO_MIN_MS - performance.now()));
    return () => window.clearTimeout(t);
  }, [isLoading, bootDone]);
  // Phone: "Add Task" opens a ClickUp-style card (components/mobile/TaskCreateSheet.tsx) instead of
  // the inline add row. And the task that was just made, which arrives with its materialise animation.
  const [taskComposerOpen, setTaskComposerOpen] = useState(false);
  const [materializeTaskId, setMaterializeTaskId] = useState<string | null>(null);
  // The task just made: bring its card into view — clear of the floating bottom nav on a phone — and
  // end its entrance once it has played.
  useEffect(() => {
    if (!materializeTaskId) return;
    const id = materializeTaskId;
    let raf = 0;
    raf = requestAnimationFrame(() => {
      raf = requestAnimationFrame(() => {
        const card = document.querySelector(`[data-task-row="${id}"]`) as HTMLElement | null;
        if (!card) return;
        let scroller: HTMLElement | null = card.parentElement;
        while (scroller && !/(auto|scroll)/.test(getComputedStyle(scroller).overflowY)) scroller = scroller.parentElement;
        if (!scroller) return;
        const r = card.getBoundingClientRect();
        const floor = (window.visualViewport?.height ?? window.innerHeight) - (window.innerWidth < 768 ? 120 : 24);
        const ceiling = scroller.getBoundingClientRect().top + 16;
        const delta = r.bottom > floor ? r.bottom - floor : r.top < ceiling ? r.top - ceiling : 0;
        if (delta) scroller.scrollBy({ top: delta, behavior: 'smooth' });
      });
    });
    const done = window.setTimeout(() => setMaterializeTaskId((cur) => (cur === id ? null : cur)), MATERIALIZE_MS);
    return () => {
      cancelAnimationFrame(raf);
      window.clearTimeout(done);
    };
  }, [materializeTaskId]);
  const [selectionMode, setSelectionMode] = useState(false);
  // Choosing a List or Doc in the Spaces drawer pushes the board in from the right, the same way
  // opening a DM pushes a conversation in. Before this the board simply appeared the moment the
  // drawer unmounted, which reads as a cut — reported as "den cutter inn, skyves altså ikke inn fra
  // høyre mot venstre, som DMs gjør".
  //
  // Driven by animation controls rather than by a `key` on the list: re-keying would remount every
  // TaskRow, and this is the list measured at 370ms of blocked main thread when it re-renders
  // needlessly. A counter is enough to say "a navigation just happened"; the rows never unmount.
  //
  // Safe to transform here specifically because TaskRow contains no `position: fixed` descendants —
  // checked, not assumed. A transform creates a containing block, so wrapping anything that did
  // would silently relocate it (the mobile nav's own comment further down is about exactly that
  // trap). The app shell is `overflow-hidden`, so starting off-screen right cannot leave a stray
  // horizontal scroll behind either.
  const boardPushControls = useAnimationControls();
  const pushClockTokenRef = useRef(0);
  // The Home/Office layer a context push slides away from (or back to). Driven from the same moment
  // as the board, two frames after the push begins: animating from its own mount meant its first
  // frames were spent building it — the layer is a full HomeContext — so the screen behind visibly
  // stuttered while it moved ("det bak hakker", 2026-10-19).
  const contextLayerControls = useAnimationControls();
  const [boardPushSeq, setBoardPushSeq] = useState(0);
  // True for the length of the push. Two things depend on it, and both are why the sheet cannot
  // simply close the moment a List is tapped:
  //   - the drawer stays *mounted* (see its `open` prop below) so it has something to slide with;
  //   - and the board has to be rendered, which the gate around the task list normally refuses
  //     while a sheet covers it. That gate exists to keep the board from re-rendering pointlessly
  //     behind a static sheet; here the render is the entire point, and it is bounded to one
  //     deliberate navigation rather than happening on every workspace switch.
  const [boardPushing, setBoardPushing] = useState(false);
  // Which way the movement runs. Going back has to be the same gesture played backwards, or the two
  // directions read as two unrelated effects — asked for directly: "husk at den samme effekten skal
  // skje reversert når vi går tilbake".
  const boardPushDirRef = useRef<'forward' | 'back'>('forward');
  // Which drawer this push belongs to. Both sheets are the same component with different data, and
  // both need to stay mounted while they slide — but only the one the gesture actually came from.
  // Keying both off `boardPushing` alone would open the other one on top of the app.
  // 'context' opens neither drawer — both sheets test for their own name — and instead keeps the
  // context screen layer below mounted while <main> slides over it.
  const boardPushSheetRef = useRef<'spaces' | 'personal' | 'context'>('spaces');
  // Which context screen that layer should show for the duration of a push. A ref, because by the
  // time it renders, the state that would have told us (showingHomeContext) is already false — the
  // navigation that started the push is what made it false.
  const pushContextRef = useRef<'home' | 'office'>('home');
  // Set on a cold launch into the contexts layout, consumed once the data it needs exists.
  // Landing on Home cannot happen in the URL effect itself: it needs the personal workspace, and on
  // a genuine cold launch neither the user nor the workspace list has arrived yet.
  const coldLaunchHomeRef = useRef(false);
  // Set when Settings sends you to the full Profile screen. Back then reopens Settings rather than
  // dropping you into the context — "trykker tilbake burde jeg havne tilbake til settings, men jeg
  // havner helt ut". Edit profile is a detour from a panel, not a destination you navigated to.
  const returnToSettingsRef = useRef(false);
  // Set by SettingsPanel while it is open — see its registerBack prop.
  const settingsBackRef = useRef<(() => boolean) | null>(null);

  // Notifications. Polled on the same 30s cadence as the chat unread counts and workspace invites —
  // there is no realtime channel for these, and inventing one for a bell would be a lot of machinery
  // for something a person checks a few times a day. The push notification is what arrives
  // immediately; this is what the app knows when you open it.
  const [notifications, setNotifications] = useState<AppNotification[]>([]);
  const [notificationsOpen, setNotificationsOpen] = useState(false);
  const notificationUnread = notifications.filter((n) => !n.readAt).length;
  const fetchNotifications = useCallback(async () => {
    if (!currentUserId) return;
    try {
      const res = await fetch('/api/notifications');
      if (res.ok) setNotifications(await res.json());
    } catch {
      // Silent: a failed poll is not worth a toast, and the next one is thirty seconds away.
    }
  }, [currentUserId]);
  useEffect(() => {
    if (!currentUserId) return;
    void fetchNotifications();
    const interval = setInterval(() => void fetchNotifications(), 30000);
    return () => clearInterval(interval);
  }, [currentUserId, fetchNotifications]);
  const markNotificationsRead = async (id?: string) => {
    // Optimistic, because the only visible effect is a badge going away and nobody should watch a
    // round trip for that. A failed write simply reappears on the next poll.
    setNotifications((prev) =>
      prev.map((n) => (id ? (n.id === id ? { ...n, readAt: new Date().toISOString() } : n) : { ...n, readAt: n.readAt ?? new Date().toISOString() }))
    );
    try {
      await fetch('/api/notifications/read', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(id ? { id } : {}),
      });
    } catch {}
  };


  // `boardPushing` is set HERE, in the same batch as the tap that closes the drawer — not in the
  // effect below. That ordering is the whole difference between the drawer sliding and the drawer
  // vanishing.
  //
  // Its `open` is `mobileSpacesOpen || boardPushing`. Choosing a List sets mobileSpacesOpen false
  // in the tap's own batch, so if boardPushing only became true afterwards in an effect, there was
  // one render in between where both were false: the drawer unmounted, then remounted an instant
  // later already sitting at its animation target, invisible. Reported exactly — "hovedsida
  // klipper bare rett ut, så den skyves over et tomt område."
  // Puts <main> and <header> somewhere without moving them there. Two calls, and the first one is
  // not redundant.
  //
  // `controls.set()` on a value framer has not seen yet creates that value WITHOUT an owner element,
  // and framer only hands an animation to the browser when the value has one. So a push that began
  // with a plain `.set({ transform })` still ran in JavaScript on the main thread — silently, with
  // nothing in the console and nothing wrong on screen except the stutter it was meant to remove.
  // Found by printing framer's own decision, not by looking at the page.
  //
  // `.start()` creates the value the right way (owned), which is why it goes first; with duration 0
  // it only writes the value on the next frame, so `.set()` after it is what makes the write happen
  // now. `initial={{ transform: 'none' }}` on both elements belongs to the same fix: it gives that
  // first `.start()` a known value to begin from instead of one read back out of the DOM.
  const parkBoard = useCallback(
    (transform: string) => {
      void boardPushControls.start({ transform, transition: { duration: 0 } });
      boardPushControls.set({ transform });
    },
    [boardPushControls]
  );

  const startContextPush = (dir: 'forward' | 'back', which: 'home' | 'office') => {
    pushContextRef.current = which;
    startBoardPush(dir, 'context');
  };

  const startBoardPush = (dir: 'forward' | 'back', sheet: 'spaces' | 'personal' | 'context' = 'spaces') => {
    // Temporary: measure the first few List openings on a phone (lib/perfTrace.ts).
    if (dir === 'forward') traceMoment('list-open', { main: '[data-trace="board-main"]', layer: '[data-trace="context-layer"]', nav: '[data-trace="nav"]' });
    // TEMPORARY (2026-10-19): the way back too, for the DM → Home stutter.
    else traceMoment('push-back', { main: '[data-trace="board-main"]', layer: '[data-trace="context-layer"]', nav: '[data-trace="nav"]' }, 1000);
    // Fetched chat data waits for the slide to finish (useChatStore's holdChatUpdates): the two frames
    // before it starts, the slide, and a little to spare.
    holdChatUpdates(CHAT_PUSH_MS + 120);
    // The nav and the Spaces drawer change pose in this same tap, but must not start moving until
    // the board does, two frames from now (lib/pushClock.ts). Released in the effect below.
    pushClockTokenRef.current = armPush();
    boardPushDirRef.current = dir;
    boardPushSheetRef.current = sheet;
    setBoardPushing(true);
    setBoardPushSeq((n) => n + 1);
  };

  useEffect(() => {
    if (boardPushSeq === 0) return;
    const back = boardPushDirRef.current === 'back';
    const clockToken = pushClockTokenRef.current;

    // Forward: the board arrives from the right. Back: it leaves to the right, uncovering the
    // drawer settling in behind it.
    // `transform`, not framer's `x`, here and in every other push in the app (2026-11-13).
    //
    // framer-motion runs `x` in JavaScript: one style write per frame, on the main thread. A push is
    // exactly when the main thread is busiest — the incoming screen mounts, its fetches answer, the
    // outgoing one unmounts — so every long task in those 520ms was a visible skip. Several rounds of
    // "hakker" were spent removing such tasks one at a time. `transform` (like `opacity`) is one of
    // the few values framer hands to the browser as a native animation, which runs on the compositor
    // and keeps moving while the main thread is busy.
    //
    // Two rules come with it. Never animate from or to `none` — framer cannot interpolate it and
    // jumps — so every push sets an explicit translateX first. And do not mix `x`/`y`/`scale` with
    // `transform` on one element: the shorthand values rebuild `transform` and overwrite it.
    parkBoard(back ? 'translateX(0%)' : 'translateX(100%)');

    // Started on the next frame rather than immediately. Going back mounts the Spaces tree, which
    // is the most expensive render on mobile in this app — the one measured at 370ms of blocked
    // main thread. Starting the movement in the same frame meant its first steps competed with
    // that render, which is the "hakk i det første sekundet" on the way out. One frame of delay
    // lets the drawer paint first, so the animation begins against a settled screen.
    // TWO frames, not one. The first lets the incoming view mount and paint; the second is when the
    // movement begins. One frame was enough for the task list and not for a Doc, whose editor is
    // heavy enough to starve the animation's opening frames — which does not look like a slow
    // animation, it looks like no animation at all. Reported as Docs being "smooth ut" but
    // cutting in.
    //
    // This is a mitigation rather than a cure: a mount slow enough will still eat the first frames
    // whenever it happens. The honest fix is a cheaper first paint for the doc editor.
    let cancelled = false;
    let inner = 0;
    const frame = requestAnimationFrame(() => {
      inner = requestAnimationFrame(() => {
      // The context layer moves on the same frame as the board (see contextLayerControls).
      if (boardPushSheetRef.current === 'context') {
        void contextLayerControls.start(
          back
            ? {
                transform: 'translateX(0%)',
                opacity: 1,
                transition: { transform: CHAT_PUSH_TRANSITION, opacity: { duration: (CHAT_PUSH_MS * 0.35) / 1000, ease: 'easeOut' } },
              }
            : {
                transform: 'translateX(-33%)',
                opacity: [1, 1, 0],
                transition: { transform: CHAT_PUSH_TRANSITION, opacity: { duration: CHAT_PUSH_MS / 1000, times: [0, 0.78, 1], ease: 'linear' } },
              }
        );
      }
      void boardPushControls
        .start({ transform: back ? 'translateX(100%)' : 'translateX(0%)', transition: CHAT_PUSH_TRANSITION })
        // Ended by the animation's own completion, NOT by a timer running alongside it. A parallel
        // `setTimeout(CHAT_PUSH_MS)` finished a frame too early — because of the rAF delay above —
        // so the reset to x:0 fired while the movement was still running, and the movement then
        // drove the page straight back off the right edge. `.set()` does not cancel an animation in
        // flight; it only loses to it. That is what blanked Planner, Chat and Docs a second time.
        .then(() => {
          if (cancelled) return;
          // The backstop below got there first: the push is already over and the effect that parks
          // the page has already run. This completion has just written its final keyframe after it
          // — x:100% on the way back — so park the page again, or it stays off the right edge.
          if (safetyFired) parkBoard('none');
          else setBoardPushing(false);
        });
      // And everything that was waiting for the board starts now, on this frame.
      releasePush(clockToken);
      });
    });

    // Backstop. If the animation is interrupted rather than completed, its promise may never
    // settle — and `boardPushing` stuck true would leave the drawer mounted over the app with no
    // way to dismiss it. Deliberately longer than the movement so it never wins the race it is
    // insuring against.
    let safetyFired = false;
    const safety = window.setTimeout(() => {
      if (cancelled) return;
      safetyFired = true;
      setBoardPushing(false);
    }, CHAT_PUSH_MS + 250);

    return () => {
      cancelled = true;
      cancelAnimationFrame(frame);
      if (inner) cancelAnimationFrame(inner);
      window.clearTimeout(safety);
      // A no-op if the frame above already ran, or if a newer push has armed the clock since.
      releasePush(clockToken);
    };
  }, [boardPushSeq, boardPushControls, contextLayerControls, parkBoard]);

  // THE BOARD MUST NEVER BE LEFT OFF-SCREEN, and this is the guarantee of it.
  //
  // A back push ends with <main> parked at x:100%, hidden behind the drawer — correct for that
  // moment, and catastrophic a moment later: <main> holds *every* view, so tapping Planner, Chat or
  // Docs afterwards showed a blank screen with the whole page sitting past the right edge. Reported
  // exactly that way, and it is the worst kind of regression: invisible on the screen it was built
  // for and total on three others.
  //
  // Keyed on the push ending rather than written into the timeout that ends it, so an interrupted
  // push — a second tap mid-flight, an unmount, a direction change — cannot leave the page stranded
  // somewhere off the edge. The drawer still covers it at that instant, so the correction is never
  // seen. Idempotent on the forward direction, which already finishes at 0.
  useEffect(() => {
    if (boardPushing) return;
    // stop() first: a native animation outlives a plain set() — the value is written, and the
    // animation goes on drawing over it. `none` rather than translateX(0): a transform, even an
    // empty one, makes <main> the containing block of every `position: fixed` element inside it and
    // a stacking context of its own. At rest it must be neither.
    boardPushControls.stop();
    parkBoard('none');
  }, [boardPushing, boardPushControls, parkBoard]);

  // Going back to the Spaces drawer, as the reverse of picking a List.
  //
  // `afterPush` is for work that would change what the leaving page *shows*. A page sliding out has
  // to keep showing what you were looking at — change its contents first and the movement is no
  // longer that page leaving, it is a different screen appearing and then leaving. Reported exactly
  // that way: "den list viewen klipper til et annet bilde, ser nesten ut som en kopi av spaces
  // viewen."
  const pushBackToSpaces = (openSheet: () => void, afterPush?: () => void) => {
    startBoardPush('back', currentWorkspace?.isPersonal ? 'personal' : 'spaces');
    openSheet();
    if (afterPush) window.setTimeout(afterPush, CHAT_PUSH_MS);
  };

  // Which navigation the app uses is no longer a choice — it is which surface you are on.
  //
  // It was a setting for exactly as long as that was useful: while the contexts layout was being
  // lived with, a switch let it be compared against the old one on the same data and turned off if
  // it went wrong. It did not go wrong, it became the default, and then desktop kept the tree while
  // mobile kept the contexts — at which point "classic" stopped being the old layout and became the
  // desktop one. A preference that nobody can sensibly choose is just a branch with a UI on it.
  //
  // So `isMobile` is the whole condition now. Everything that used to read `useContexts` reads this.
  const useContexts = isMobile;

  // Which context screen a conversation was opened from, so Back can return there.
  //
  // Without it, opening a DM from Home's Messages list and pressing Back landed on the *old* Chat
  // screen — a different navigation system than the one the tap started in, with no way back to
  // Home except the bottom nav. A ref rather than state: nothing renders differently because of it,
  // and it must be readable inside the close timeout without re-subscribing to anything.
  const chatOriginRef = useRef<'home' | 'office' | null>(null);

  // Which half of each context is showing. Lifted out of the two screens because it has to survive
  // them unmounting: opening a DM from Messages leaves Home entirely, and on the way back Home was
  // remounting with its own useState default — landing you on My Spaces after a round trip that
  // started in Messages. Reported twice, both times as Back going to the wrong place.
  const [homeTab, setHomeTab] = useState<'spaces' | 'messages'>('spaces');
  // Which Spaces/folders are expanded in the context screens. Up here for the same reason as the
  // tabs, plus one more: the push layer renders a SECOND instance of the same screen, and the two
  // have to agree or the screen visibly collapses the moment an animation starts.
  const [openContextSpaceIds, setOpenContextSpaceIds] = useState<Set<string>>(new Set());
  const [openContextFolderIds, setOpenContextFolderIds] = useState<Set<string>>(new Set());
  const toggleInSet = (
    setter: React.Dispatch<React.SetStateAction<Set<string>>>,
    id: string
  ) =>
    setter((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  const [officeTab, setOfficeTab] = useState<'spaces' | 'rooms'>('spaces');

  // True while a conversation opened from a context is on screen. It suppresses the conversation
  // pane's own slide-in, because in that case the whole main area is already sliding — see
  // openConversationFromContext.
  const [chatFromContext, setChatFromContext] = useState(false);

  // Which context the open conversation belongs to — 'home' for a DM, 'office' for a channel or a
  // room — as state rather than only as the ref below, because the bottom nav has to read it.
  //
  // A conversation is not a place of its own in this layout; it is a level deeper inside Me or
  // Office. The nav did not know that: `activeView` becomes 'chat' and no tab matched, so the tab
  // you were in stopped being active and the pill vanished. Invisible while the nav is hidden, and
  // then very visible the moment it comes back — the pill cut into place instead of simply still
  // being there. Reported as "den burde jo ikke forsvinne, når vi er på Me fanen i meldinger", which
  // is exactly right: you are still in Me.
  const [chatContextOrigin, setChatContextOrigin] = useState<'home' | 'office' | null>(null);

  // True for the length of a back push out of a conversation into its context.
  //
  // It exists for one element: the search pill, which is deliberately hidden while a conversation is
  // open and comes back when the channel clears — and the channel clear is deferred to the END of
  // the push, so the pill mounted after everything else had finished and animated in on its own.
  // Reported precisely: "helt på slutten så kommer det enda en animering, men bare av søkefeltet."
  //
  // Bringing it back when the push STARTS instead means it travels with the shell, which is what its
  // own -83% enter offset was built for ("going back the pill returns from the left alongside the
  // list"). By the time <main> resets, the pill is already there and has nothing left to do.
  //
  // Its own state rather than `boardPushing && sheet === 'context'`: that flips when the animation's
  // promise settles, which is not the same moment the channel clears, and the gap between them is a
  // frame where the pill would unmount and remount — a flash instead of a late slide.
  const [returningToContext, setReturningToContext] = useState(false);

  const [chatClosing, setChatClosing] = useState(false);
  // The open conversation. Selected as a KEY (what the page shows of it: id, kind, name, members), not
  // as the object: fetchDMs/fetchChannels replace every object with an equal new one, and selecting
  // the object made each of those refreshes re-render this whole page — several times while the DM
  // list slides back in, since the list fetches as it appears. "fra en samtale tilbake til oversikten
  // i DMs så hakker den bak" (2026-10-19). The object itself is read once per key.
  const activeChatKey = useChatStore((s) => {
    const id = s.activeChannelId;
    if (!id) return null;
    const channel =
      (activeWorkspaceId ? (s.channelsByWorkspace[activeWorkspaceId] || []).find((c) => c.id === id) : null) ?? s.dms.find((d) => d.id === id);
    if (!channel) return null;
    return [channel.id, channel.type, channel.name ?? '', ...(channel.members ?? []).map((m) => `${m.user.id}:${m.user.name}`)].join('|');
  });
  const activeChatEntityRaw = useMemo(() => {
    if (!activeChatKey) return null;
    const s = useChatStore.getState();
    const id = s.activeChannelId;
    if (!id) return null;
    return (activeWorkspaceId ? (s.channelsByWorkspace[activeWorkspaceId] || []).find((c) => c.id === id) : null) ?? s.dms.find((d) => d.id === id) ?? null;
    // eslint-disable-next-line react-hooks/exhaustive-deps -- read once per key, see above
  }, [activeChatKey]);
  // Null the instant Back is pressed, even though the store still holds the channel for another
  // ~460ms so the conversation can finish sliding out with its content intact.
  const activeChatEntity = chatClosing ? null : activeChatEntityRaw;

  // "A conversation is filling the screen right now." Two things hide behind it — the search pill
  // and the bottom nav — and they have to agree, so they read one expression rather than two copies
  // of it. `!returningToContext` is what makes both of them come back at the START of the back push
  // instead of after it; see that flag's own comment.
  const chatCoversScreen = activeView === 'chat' && isMobile && !!activeChatEntity && !returningToContext;

  // Deliberately NOT chatCoversScreen, and the difference is one frame that is very easy to see.
  //
  // This drives the per-view header's height. chatCoversScreen carries `!returningToContext`, which
  // flips the instant Back is pressed — so the header grew back to its full height at the exact
  // moment the conversation started sliding away, and the conversation, which lives below it,
  // dropped ~28px as it went. Reported as "når DM animeres ut (tilbake), faller den ned litt".
  //
  // The raw entity is the right thing to read here: it stays set until the channel is actually
  // cleared, which is the end of the slide in both flows — the contexts path defers it, and the
  // classic path holds it through `chatClosing`. So the row keeps its height for the whole
  // movement and changes only once there is no longer a conversation to shift.
  const chatRowCollapsed = activeView === 'chat' && isMobile && !!activeChatEntityRaw;

  // TEMPORARY (2026-10-19): frame timing on the phone for opening and closing a conversation from the
  // Chat list — "hakker den bak" — to confirm the fix rather than guess (lib/perfTrace.ts; read the
  // traces back from the server). Remove with perfTrace.
  const chatOpenForTrace = activeView === 'chat' && isMobile && !!activeChatEntity && !chatFromContext;
  const chatOpenSeenRef = useRef<boolean | null>(null);
  useEffect(() => {
    // The conversation sliding in or out of the Chat list: fetched chat data waits for it (see
    // holdChatUpdates) — the opening conversation's own first messages excepted.
    if (chatOpenSeenRef.current !== null && chatOpenSeenRef.current !== chatOpenForTrace) holdChatUpdates(CHAT_PUSH_MS + 80);
    if (chatOpenSeenRef.current !== null && chatOpenSeenRef.current !== chatOpenForTrace) {
      traceMoment(chatOpenForTrace ? 'dm-open' : 'dm-close', { panel: '[data-trace="chat-panel"]', list: '[data-trace="chat-list"]' }, 900);
    }
    chatOpenSeenRef.current = chatOpenForTrace;
  }, [chatOpenForTrace]);

  // "Something deeper than a context is filling the screen." The bottom nav hides behind this, on
  // the same reasoning ClickUp uses and the user's own: at that point the thing on screen is what
  // you are focused on, and three tabs to somewhere else are just taking up room.
  //
  // Scoped to the contexts layout on purpose. In the classic layout the nav is the only way between
  // views on every one of these screens, so hiding it there would not be a refinement, it would be
  // a trap. When classic goes, this reads as plain `isMobile`.
  //
  // `returningToContext` appears here for the same reason it does above: coming back defers its
  // state change to the end of the push, so without it the nav would fade in only once everything
  // else had already settled — the same late arrival the search pill had.
  const deepViewCoversScreen =
    useContexts &&
    isMobile &&
    !returningToContext &&
    (chatCoversScreen ||
      (activeView === 'board' && activeSpaceId !== 'everything') ||
      (activeView === 'docs' && !!activeStandaloneDocId) ||
      (activeView === 'office' && (!!activeOfficeUserId || !!activeOfficeRoomId)));

  const navHidden = chatCoversScreen || deepViewCoversScreen;

  const closeChatConversation = () => {
    hapticTap();
    const origin = chatOriginRef.current;
    // Opened from a context, so it closes back into that context — as one push, matching the way
    // in. The old path let the Chat screen's own list slide in from the left first and only then
    // changed view, which is the "rar animasjonsgreie" reported on the way back: a screen nobody
    // asked for, appearing for half a second between two others.
    if (origin) {
      chatOriginRef.current = null;
      setReturningToContext(true);
      startContextPush('back', origin);
      // Same deferral as backToContext, and for the same reason: the conversation has to stay
      // mounted and visible while it slides out. Clearing the channel here instead unmounted it
      // before it moved.
      window.setTimeout(() => {
        setChatFromContext(false);
        setChatContextOrigin(null);
        setReturningToContext(false);
        setActiveChatChannelId(null);
        if (origin === 'home') {
          setNavigation('everything');
          setActiveView('board');
        } else {
          setActiveOfficeUserId(null);
          setActiveOfficeRoomId(null);
          setActiveView('office');
        }
      }, CHAT_PUSH_MS);
      return;
    }
    setChatClosing(true);
    window.setTimeout(() => {
      setActiveChatChannelId(null);
      setChatClosing(false);
    }, CHAT_PUSH_MS);
  };

  // Declared up here because the Back handling below reads it.
  const [createTaskOpen, setCreateTaskOpen] = useState(false);

  // iPhone Back (the edge swipe) and a mobile browser's Back go through the same handler as the
  // Android button.
  //
  // Android's Back button calls the handler above and only falls back to history.back() when it
  // declines. A swipe on an iPhone went straight to history instead, skipping everything the handler
  // knows: it did not close the "New" sheet (which is not in history — the swipe navigated the page
  // underneath and the sheet stayed), and a List was restored from the URL alone, which does not
  // undo the context push, so people landed back in the List they had just left. Reported on iOS,
  // 2026-09-29. So on the web on a phone, a history pop asks the handler first; if it handled the
  // Back, the URL restore that would follow is skipped once (swallowUrlRestoreRef, read in Effect 2).
  //
  // Not in the Android app: its Back button already runs the handler before history, and running it
  // again on the resulting pop would go back twice.
  const swallowUrlRestoreRef = useRef(false);
  const ignoreNextPopRef = useRef(false);
  const createEntryRef = useRef(false);
  const createTaskOpenRef = useRef(createTaskOpen);
  // The address the screen was last drawn from, to tell a pop that changed it from one that did
  // not. Read from the address bar (useSearchParams is declared further down), after each render.
  const renderedSearchRef = useRef('');
  useEffect(() => {
    createTaskOpenRef.current = createTaskOpen;
    renderedSearchRef.current = window.location.search.replace(/^\?/, '');
  });
  useEffect(() => {
    if (!isMobile || Capacitor.isNativePlatform()) return;
    const onPop = () => {
      // Only a pop that changed the address leads to a URL restore to skip. The "New" sheet's own
      // entry has the same address as the one under it, and a skip flag left standing would eat the
      // next real Back instead.
      const addressChanged = window.location.search.replace(/^\?/, '') !== renderedSearchRef.current;
      // An overlay's own entry being stepped back over after it closed some other way (useBackLayer).
      if (consumeIgnoredPopState()) return;
      // Our own step back, removing the "New" sheet's entry after it closed some other way.
      if (ignoreNextPopRef.current) {
        ignoreNextPopRef.current = false;
        return;
      }
      if (createTaskOpenRef.current) {
        createEntryRef.current = false;
        setCreateTaskOpen(false);
        if (addressChanged) swallowUrlRestoreRef.current = true;
        return;
      }
      if (runNativeBackHandler() && addressChanged) swallowUrlRestoreRef.current = true;
    };
    window.addEventListener('popstate', onPop);
    return () => window.removeEventListener('popstate', onPop);
  }, [isMobile]);
  // The "New" sheet gets an entry of its own in history (same URL), so a swipe back pops exactly
  // that and closes the sheet. When it closes any other way (×, Create), that entry is stepped back
  // over, silently.
  useEffect(() => {
    if (!isMobile || Capacitor.isNativePlatform()) return;
    if (createTaskOpen && !createEntryRef.current) {
      createEntryRef.current = true;
      window.history.pushState(window.history.state, '', window.location.href);
    } else if (!createTaskOpen && createEntryRef.current) {
      createEntryRef.current = false;
      ignoreNextPopRef.current = true;
      window.history.back();
    }
  }, [createTaskOpen, isMobile]);

  // What Android's Back gesture should do, registered for components/NativeBackButton.tsx.
  //
  // It mirrors the two visible Back buttons in the header, and it exists because they are not
  // interchangeable with history.back(): each runs an exit animation and changes state afterwards,
  // while history.back() changes the URL and the page restores from it at once. Going through the
  // URL therefore cleared a conversation before it had finished sliding away, and took a List
  // straight back with no movement at all — both reported.
  //
  // Returns false for everything else, which falls through to history.back(). That is the right
  // answer for an open task modal, a Doc, the Planner: real history, no animation of their own.
  useEffect(() => {
    if (!isMobile) {
      setNativeBackHandler(null);
      return;
    }
    setNativeBackHandler(() => {
      // The "New" sheet is on top of everything: Back closes it, nothing else.
      if (createTaskOpen) {
        setCreateTaskOpen(false);
        return true;
      }
      // The panel first: it is on top of everything, so Back belongs to it before it belongs to the
      // app underneath. One level at a time — a sub-screen returns to the list, the list closes.
      if (previewFile) {
        setPreviewFile(null);
        return true;
      }
      if (notificationsOpen) {
        setNotificationsOpen(false);
        return true;
      }
      if (settingsOpen) {
        if (settingsBackRef.current?.()) return true;
        setSettingsOpen(false);
        return true;
      }
      if (activeView === 'chat' && activeChatEntity) {
        closeChatConversation();
        return true;
      }
      // Same condition the header's own Back button renders under. The drawer being open already
      // means we are *at* the overview, so there is nothing to go back to from here.
      // The contexts layout owns its own Back: everything below assumes the Spaces sheet is the
      // level above a board, which stopped being true the moment Home and Office existed.
      if (
        useContexts &&
        ((activeView === 'board' && activeSpaceId !== 'everything') ||
          DEEP_LAUNCHER_VIEWS.includes(activeView))
      ) {
        backToContext();
        return true;
      }
      // Home and Office are the top of the contexts layout. Back steps back a tab (Messages → My
      // Spaces, the one you start on), and from the first tab the app goes to the background. Home is a
      // board on "everything" underneath, so without this it fell through to the old-layout rule below
      // and opened the old Personal Spaces sheet with All Tasks behind it — "det kommer en task list som
      // spawner inn. Og så havner jeg i en gammel look av spaces".
      if (useContexts) {
        const onHome = activeView === 'board' && !!currentWorkspace?.isPersonal && activeSpaceId === 'everything' && !mobilePersonalSpacesOpen;
        const onOffice = activeView === 'office' && !activeOfficeUserId && !activeOfficeRoomId;
        if (onHome && homeTab !== 'spaces') {
          setHomeTab('spaces');
          return true;
        }
        if (onOffice && officeTab !== 'spaces') {
          setOfficeTab('spaces');
          return true;
        }
        if (onHome || onOffice) {
          leaveApp();
          return true;
        }
        // All of a real workspace's tasks belong to Office, not to the old Spaces sheet.
        if (activeView === 'board' && activeSpaceId === 'everything' && !mobileSpacesOpen && !mobilePersonalSpacesOpen) {
          backToContext();
          return true;
        }
      }
      if ((activeView === 'board' || activeView === 'docs') && !mobileSpacesOpen && !mobilePersonalSpacesOpen) {
        pushBackToSpaces(
          () => {
            if (currentWorkspace?.isPersonal) setMobilePersonalSpacesOpen(true);
            else setMobileSpacesOpen(true);
          },
          () => {
            if (activeSpaceId !== 'everything') setNavigation(activeSpaceId, []);
          }
        );
        return true;
      }
      return false;
    });
    return () => setNativeBackHandler(null);
    // No dependency array on purpose. The handler closes over a dozen pieces of state, and a stale
    // closure here is not a subtle bug — it would run the wrong exit animation, or none. Re-assigning
    // one function reference per render is cheaper than getting that list right and keeping it right.
  });

  const activeChatChannelLabel = useMemo(() => {
    if (!activeChatEntity) return null;
    if (activeChatEntity.type !== 'dm' && activeChatEntity.type !== 'group_dm') {
      return { kind: 'channel' as const, text: activeChatEntity.name ?? '' };
    }
    const others = (activeChatEntity.members ?? []).map((m) => m.user).filter((u) => u.id !== currentUserId);
    return { kind: 'dm' as const, text: others.map((u) => u.name).join(', ') || 'Just you' };
  }, [activeChatEntity, currentUserId]);

  // Breadcrumb's own first segment — used to just say the literal word "Workspace" regardless of
  // which tab was open, which read as redundant/confusing once the actual workspace name is
  // already shown up in the header's own workspace switcher (top-left). Now reflects whichever
  // view is actually active instead, matching the nav-rail's own labels.
  const BREADCRUMB_VIEW_LABEL: Record<typeof activeView, string> = {
    board: 'Spaces',
    calendar: 'Planner',
    docs: 'Docs',
    office: 'Office',
    chat: 'Chat',
    mytasks: 'My assigned tasks',
    directMessages: 'Connections',
    profile: 'Profile',
    wiki: 'Wiki',
  };
  const breadcrumbViewLabel = BREADCRUMB_VIEW_LABEL[activeView];

  // The Thread side panel (Phase 5) needs the actual root message object, not just its id — it's
  // already sitting in messagesByChannel (a thread root is a completely normal main-feed message,
  // it just also happens to have threadReplyCount > 0), so this is a lookup, not a fetch.
  const activeThreadRootMessage = useChatStore((s) => {
    if (!s.activeThreadRootId || !s.activeChannelId) return null;
    return (s.messagesByChannel[s.activeChannelId] || []).find((m) => m.id === s.activeThreadRootId) ?? null;
  });
  const setActiveThreadRootId = useChatStore((s) => s.setActiveThreadRootId);

  const [sortBy, setSortBy] = useState<'dueDate' | 'startDate' | 'name' | 'none'>('none');
  const [sortOrder, setSortOrder] = useState<'asc' | 'desc'>('asc');

  const [activeAdd, setActiveAdd] = useState(false);
  // Focus the quick-add field when it is OPENED, rather than whenever the element happens to mount.
  //
  // It used to carry a plain `autoFocus`, and that misfired in a way that was hard to attribute:
  // start typing a task in My Tasks, switch to the Spaces tab, and the keyboard sprang open on a
  // screen with no text field in sight. The cause is that tapping the tab both changes the view and
  // opens the sheet, and the board re-renders in between — `activeAdd` is still true, so the input
  // mounts once more and `autoFocus` fires again, on a screen the user has already left.
  //
  // This effect lives in the page component, which does not remount, so it runs only when the
  // composer is actually opened. The half-typed draft survives a trip to another tab exactly as
  // before; what no longer survives is the keyboard following you there.
  const newTaskInputRef = useRef<HTMLInputElement | null>(null);
  useEffect(() => {
    if (activeAdd) newTaskInputRef.current?.focus();
  }, [activeAdd]);

  const [modalTaskStack, setModalTaskStack] = useState<string[]>([]);
  const modalTaskStackRef = useRef(modalTaskStack);
  useEffect(() => {
    modalTaskStackRef.current = modalTaskStack;
  });
  // Where you were in the list when a task opened, put back when it closes: "når jeg trykker meg inn
  // på en task nede, og så krysser meg tilbake, så havner jeg øverst i lista". The list is emptied while
  // a task is open (filteredTasks returns nothing then — no reason to render rows behind a full-screen
  // task), which drops the scroll position to the top. It is recorded as you scroll, never while a task
  // is open (the drop itself fires a scroll event), and restored in a layout effect — before the
  // re-filled list is painted, so the top of the list never flashes by. Only for the same list.
  const contentScrollRef = useRef<HTMLDivElement>(null);
  const listScrollMemoRef = useRef<{ key: string; top: number } | null>(null);
  const modalOpenRef = useRef(false);
  const listScrollKey = `${activeView}|${activeSpaceId}|${[...activeListIds].sort().join(',')}|${showArchived}`;
  useLayoutEffect(() => {
    const wasOpen = modalOpenRef.current;
    const open = modalTaskStack.length > 0;
    modalOpenRef.current = open;
    if (!wasOpen || open) return;
    const memo = listScrollMemoRef.current;
    const el = contentScrollRef.current;
    if (memo && el && memo.key === listScrollKey) el.scrollTop = memo.top;
  }, [modalTaskStack.length, listScrollKey]);
  const [newSubtaskTitle, setNewSubtaskTitle] = useState('');
  // Starts collapsed to a discreet text link on both mobile and desktop now (an expert design
  // review flagged the desktop input's permanently-visible dark box + bright blue "Add" button as
  // competing for attention with the task's own content) — matches the main Task list's own
  // "+ Add Task" pattern.
  const [subtaskAddOpen, setSubtaskAddOpen] = useState(false);

  const [visibleColumns, setVisibleColumns] = useState<string[]>(DEFAULT_VISIBLE_COLUMNS);
  const [columnWidths, setColumnWidths] = useState<Record<string, number>>(DEFAULT_COLUMN_WIDTHS);

  // The one List currently on screen, if there is exactly one. Column visibility is stored on the
  // List (see prisma/schema.prisma), and an aggregate view — "All tasks", or several Lists at once —
  // has no single List the choice could belong to.
  const soleActiveList = useMemo(() => {
    if (activeListIds.size !== 1) return null;
    const [listId] = [...activeListIds];
    for (const ws of workspaces) {
      for (const space of ws.spaces) {
        const list = space.lists.find((l) => l.id === listId);
        if (list) return { list, spaceId: space.id };
      }
    }
    return null;
  }, [activeListIds, workspaces]);

  // Load the List's saved columns when you open it, and the defaults when it has none.
  //
  // Keyed on the id AND the stored value: the id alone would miss the first arrival of the data
  // (the tree loads before the saved JSON is read on a cold start), and the value alone would not
  // notice a move to a different List that happens to be configured identically.
  const soleActiveListId = soleActiveList?.list.id ?? null;
  const soleActiveListColumns = soleActiveList?.list.visibleColumnsJson ?? null;
  const soleActiveListWidths = soleActiveList?.list.columnWidthsJson ?? null;
  const soleActiveListSort = soleActiveList?.list.sortJson ?? null;
  useEffect(() => {
    if (!soleActiveListId) return;
    setVisibleColumns(parseVisibleColumns(soleActiveListColumns));
    setColumnWidths(parseColumnWidths(soleActiveListWidths));
    const sort = parseListSort(soleActiveListSort);
    setSortBy(sort.by);
    setSortOrder(sort.order);
  }, [soleActiveListId, soleActiveListColumns, soleActiveListWidths, soleActiveListSort]);

  // Widths are written on a trailing delay, unlike the column set.
  //
  // Toggling a column is one decision and one request. Dragging a column edge produces a stream of
  // them — one per pointer move — and firing a PATCH for each would be a request per pixel. The
  // delay collapses a drag into the single write it actually is. The JSON comparison then keeps the
  // effect from writing back what it just loaded, which would otherwise make opening a List a write.
  useEffect(() => {
    if (!soleActiveList) return;
    const next = JSON.stringify(columnWidths);
    if (next === JSON.stringify(parseColumnWidths(soleActiveListWidths))) return;
    const timer = window.setTimeout(() => {
      void setListColumnWidths(soleActiveList.spaceId, soleActiveList.list.id, columnWidths);
    }, 600);
    return () => window.clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [columnWidths, soleActiveListId, soleActiveListWidths]);
  const [showActivityPanel, setShowActivityPanel] = useState(true);

  const [createTaskDefaultDate, setCreateTaskDefaultDate] = useState<string | null>(null);
  // The other end of a range drawn by holding and dragging across the calendar. Null for every
  // other entry point, where a single day means a single-day event.
  const [createTaskDefaultEndDate, setCreateTaskDefaultEndDate] = useState<string | null>(null);
  const [eventDetailId, setEventDetailId] = useState<string | null>(null);
  // The day of the occurrence it was opened from, when the event repeats.
  const [eventOccurrenceKey, setEventOccurrenceKey] = useState<string | null>(null);

  const [calendarVisibleListIds, setCalendarVisibleListIds] = useState<Set<string>>(new Set());
  const calendarFilterInitRef = useRef(false);
  // Every List the Planner filter has seen, so only a List that is genuinely new joins the visible set
  // (see the effect that seeds calendarVisibleListIds).
  const calendarKnownListIdsRef = useRef<Set<string>>(new Set());
  // Workspaces hidden in the Planner that have no Lists to hide — their visibility can't be read off
  // calendarVisibleListIds, and their events still need hiding (calendarWorkspaceVisible).
  const [calendarHiddenWorkspaceIds, setCalendarHiddenWorkspaceIds] = useState<Set<string>>(new Set());
  // The Planner's filter in the sidebar is folded away until opened: it is the same tree as Spaces,
  // and clicking a List there — believing you were in Spaces — quietly hid it from the Planner ("ved
  // et uhell trykka der flere ganger, trodd at vi er i spaces", 2026-11-10). Remembered per browser.
  const [plannerFilterOpen, setPlannerFilterOpen] = useState(false);
  // Read after mounting, not in the initializer: the server render has no localStorage, and the first
  // client render must match it.
  useEffect(() => {
    let open = false;
    try {
      open = localStorage.getItem('siqt.plannerFilterOpen') === '1';
    } catch {}
    if (open) queueMicrotask(() => setPlannerFilterOpen(true));
  }, []);
  // Which workspaces in the Planner filter's tree are folded the other way from their default (the
  // current one open, the rest closed). For this visit only.
  const [plannerFilterOpenWs, setPlannerFilterOpenWs] = useState<Set<string>>(() => new Set());
  const togglePlannerFilterWs = (id: string) =>
    setPlannerFilterOpenWs((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  const togglePlannerFilter = () =>
    setPlannerFilterOpen((open) => {
      try {
        localStorage.setItem('siqt.plannerFilterOpen', open ? '0' : '1');
      } catch {}
      return !open;
    });
  const [columnMenuOpen, setColumnMenuOpen] = useState(false);
  const [clearOverdueConfirmOpen, setClearOverdueConfirmOpen] = useState(false);
  const [newFieldOpen, setNewFieldOpen] = useState(false);
  const [newFieldName, setNewFieldName] = useState('');
  const [newFieldType, setNewFieldType] = useState<CustomFieldDef['type']>('text');

  const [statusMenuOpen, setStatusMenuOpen] = useState(false);
  // The "···" beside the list header's "Name".
  const [listOptionsOpen, setListOptionsOpen] = useState(false);
  // Which Space's statuses the Manage statuses window edits: the one in view by default, or the one a
  // task belongs to when opened from that task's circle (a task in My Tasks may be from anywhere).
  const [statusMenuSpaceId, setStatusMenuSpaceId] = useState<string | null>(null);
  // Opened from "New status" in a group's "···" menu: the name field takes the focus.
  const [statusMenuFocusNew, setStatusMenuFocusNew] = useState(false);
  // The List it edits, when opened from one (then the window edits that List — its own statuses, or
  // whether it inherits its Space's). Null: the Space's.
  const [statusMenuListId, setStatusMenuListId] = useState<string | null>(null);
  // Set when the window edits one task's own statuses for its subtasks (the "Statuses" button by a
  // task's Subtasks heading).
  const [statusMenuTaskId, setStatusMenuTaskId] = useState<string | null>(null);
  const openStatusEditor = (spaceId: string | null, focusNew = false, listId: string | null = null, taskId: string | null = null) => {
    setStatusMenuSpaceId(spaceId);
    setStatusMenuFocusNew(focusNew);
    setStatusMenuListId(listId);
    setStatusMenuTaskId(taskId);
    setStatusMenuOpen(true);
  };

  // Status/assignee popovers in the modal (TaskRow has its own local versions)
  const [modalStatusOpen, setModalStatusOpen] = useState(false);
  const [modalAssigneeOpen, setModalAssigneeOpen] = useState(false);

  const [memberToRemove, setMemberToRemove] = useState<AppUser | null>(null);
  const [userMenuOpen, setUserMenuOpen] = useState(false);
  // Shared by Space/Folder/List/Task's own "Manage access" trigger — see AccessControlPanel.
  const [accessControlTarget, setAccessControlTarget] = useState<{
    kind: 'space' | 'folder' | 'list' | 'task';
    id: string;
    // updateFolder/updateList are keyed by (spaceId, id) — spaceId is required for those two
    // kinds specifically (it's how the store finds which Space's folders/lists array to patch
    // locally, not just part of the URL), unused for 'space'/'task'.
    spaceId?: string;
    label: string;
    isPrivate: boolean;
    accessJson: string;
  } | null>(null);

  const [newCommentBody, setNewCommentBody] = useState('');

  const [taskMenu, setTaskMenu] = useState<{ x: number; y: number; task: Task } | null>(null);
  const [spaceMenu, setSpaceMenu] = useState<{ x: number; y: number; space: HierarchySpace } | null>(null);
  const [spaceEditTarget, setSpaceEditTarget] = useState<HierarchySpace | null>(null);
  const [editSpaceName, setEditSpaceName] = useState('');
  const [editSpaceColor, setEditSpaceColor] = useState(FIELD_COLOR_CHOICES[0]);
  const [editSpaceTextColor, setEditSpaceTextColor] = useState<string | null>(null);
  const [editSpaceIcon, setEditSpaceIcon] = useState<string | null>(null);
  const [editSpaceCoverUrl, setEditSpaceCoverUrl] = useState('');
  // "Edit Space" → Planner: whether the Space's tasks show in the Planner by default (lib/taskDates.ts).
  const [editSpacePlannerDefault, setEditSpacePlannerDefault] = useState(true);
  const [spaceToDelete, setSpaceToDelete] = useState<HierarchySpace | null>(null);
  const [creatingSpace, setCreatingSpace] = useState(false);
  const [trashOpen, setTrashOpen] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [settingsInitialTab, setSettingsInitialTab] = useState<'general' | 'roles' | 'invite' | 'import' | 'account'>('general');
  const [hiddenNavTabs, setHiddenNavTabs] = useState<Set<NavTabId>>(() => new Set());
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  // Whichever grid tile (AppLauncherGrid.tsx) the user last picked — remembered across reloads so
  // the bottom nav's dynamic 4th slot (MobileBottomNav.tsx) can shortcut straight back to it,
  // ClickUp-style, instead of always opening the grid. localStorage read is guarded for SSR.
  const [pinnedMenuTileId, setPinnedMenuTileIdState] = useState<string | null>(() => {
    if (typeof window === 'undefined') return null;
    return window.localStorage.getItem('siqt:pinnedMobileMenuTile');
  });
  const pinMobileMenuTile = useCallback((id: string) => {
    setPinnedMenuTileIdState(id);
    if (typeof window !== 'undefined') window.localStorage.setItem('siqt:pinnedMobileMenuTile', id);
  }, []);
  const [mobileSpacesOpen, setMobileSpacesOpen] = useState(false);
  // "My Tasks"'s own tree browser (mirrors MobileSpacesSheet exactly, just fed the personal
  // workspace's data instead of the real one) — a separate open-state from mobileSpacesOpen so
  // browsing it never lights up the bottom nav's "Spaces" tab (that tab's own `spacesOpen` prop
  // only ever reads mobileSpacesOpen).
  const [mobilePersonalSpacesOpen, setMobilePersonalSpacesOpen] = useState(false);
  const [mobileCalendarFilterOpen, setMobileCalendarFilterOpen] = useState(false);
  const [mobileDocPagesOpen, setMobileDocPagesOpen] = useState(false);
  // The real bug behind "tapping a different nav button does nothing": none of these mobile-only
  // overlay screens had any reason to close themselves when the user tapped a *different* nav
  // destination instead of picking something from inside them — Spaces (or the Menu grid, or the
  // Chat/Planner filter sheets) just stayed visually on top forever after being opened once,
  // silently masking every subsequent tap even though `activeView` (and the URL) really was
  // switching correctly underneath the whole time.
  // Set synchronously (never via state) by openMobileSpaces()/the My Tasks tile's onClick right
  // before they call setActiveView('board') to open their own sheet — those two calls landing in
  // the same batched render change activeView's value, which used to make the backstop effect
  // below fire and immediately undo the very setMobileSpacesOpen(true)/setMobilePersonalSpacesOpen
  // (true) call from that same tap. Reported live as "Spaces dumps me straight into a random
  // Space/List instead of showing the tree" and "My Tasks shows the SpaceHome card instead of the
  // list" — both were really this same close-right-after-open race, not a targeting bug.
  //
  // Consumed by closeMobileOverlays() itself (below) rather than only by the activeView-watching
  // effect that follows it — Spaces and My Tasks both use activeView === 'board', so bouncing
  // directly between the two (a real, common path) never actually changes activeView's *value* at
  // all, meaning that effect's dependency never fires and the flag was never getting reset. It sat
  // stuck `true` until some later, unrelated nav tap happened to change activeView for real — at
  // which point *that* tap's own closeMobileOverlays() call got silently (and wrongly) skipped too.
  // Reported live as "My Tasks ender fortsatt opp på 'Kort sida' om jeg går frem og tilbake 2
  // ganger" — the second round tripped over a flag left behind by the first. Consuming it inside
  // closeMobileOverlays() itself means *any* call — direct (onNavigate, at the top of every real
  // nav tap) or via the effect — clears it, so it can never survive past the very next close.
  const suppressOverlayCloseRef = useRef(false);
  const closeMobileOverlays = useCallback(() => {
    // A task modal renders globally (outside any activeView branch — see its own "TASK / SUBTASK
    // MODAL" block further down), so a stale modalTaskStack entry (opened from Chat, search,
    // anywhere) doesn't just sit invisible on some other tab — it reappears, complete with its
    // row-into-modal "magic move" entrance animation, the instant *any* destination renders board
    // content again. Reported live happening leaving Chat specifically, toward several different
    // destinations (Spaces, My Tasks, even Planner) — not something specific to one nav handler,
    // so it belongs here, in the one place already called at the start of every real nav tap,
    // rather than duplicated into each individual handler. Deliberately unconditional (before the
    // suppress check below) — even while an overlay-close is being suppressed because a sheet is
    // about to open in this same tap, the destination is still genuinely new and a stale modal
    // should still go.
    setModalTaskStack([]);
    if (suppressOverlayCloseRef.current) {
      suppressOverlayCloseRef.current = false;
      return;
    }
    setMobileSpacesOpen(false);
    setMobilePersonalSpacesOpen(false);
    setMobileMenuOpen(false);
    setMobileCalendarFilterOpen(false);
  }, []);
  // Backstop for activeView changes that don't go through one of the nav's own tap handlers below
  // (e.g. a deep link, or opening a task from search) — MobileBottomNav/AppLauncherGrid also call
  // closeMobileOverlays() directly at the moment of every nav tap, which is the actual fix: this
  // effect alone isn't enough on its own, since it only fires when activeView's *value* changes —
  // re-tapping a destination you were already on before opening Spaces (activeView never changes)
  // silently skipped it, leaving Spaces stuck open exactly when the tap should have closed it.
  useEffect(() => {
    closeMobileOverlays();
  }, [activeView, closeMobileOverlays]);
  // Selection mode is about the list you are looking at, so navigating anywhere else ends it.
  // Otherwise you return to a board days later still in selection mode, with checkboxes on every
  // row and no memory of why.
  useEffect(() => {
    setSelectionMode(false);
    // Same trigger, same reason: a different list is showing, so start its window from the top.
    setVisibleTaskCount(TASK_PAGE_SIZE);
  }, [activeView, activeSpaceId, activeListIds, showArchived]);

  // Archive mode ends when you leave the board. It is the only screen that renders archived tasks
  // or the banner announcing them, so anywhere else it is a mode that is switched on, invisible,
  // and waiting to confuse you when you come back — which is exactly what happened. Deliberately
  // NOT tied to changing Space or List: browsing several lists' archives in a row is a real thing
  // to want, and the banner is on screen throughout.
  //
  // Office too, since archived Spaces joined the archive: on a phone, Office is where the Space list
  // is, and switching there to look at the archived ones turned the archive off on arrival — "den i
  // popup menyen avsluttes i det jeg bytter tilbake til Office".
  useEffect(() => {
    if (activeView !== 'board' && activeView !== 'office') setShowArchived(false);
  }, [activeView, setShowArchived]);
  const [hideWeekNumbers, setHideWeekNumbers] = useState(false);
  useEffect(() => {
    setHiddenNavTabs(readHiddenNavTabs());
    setHideWeekNumbers(readHideWeekNumbers());
  }, []);
  const [newSpaceDraft, setNewSpaceDraft] = useState('');
  const [workspaceSwitcherOpen, setWorkspaceSwitcherOpen] = useState(false);
  const taskFileInputRef = useRef<HTMLInputElement>(null);
  const [taskDragActive, setTaskDragActive] = useState(false);
  // Which attachment the preview is showing. Held at page level rather than inside the task modal
  // because a file mention in a chat message opens it too, and that is nowhere near the modal.
  const [previewFile, setPreviewFile] = useState<PreviewFile | null>(null);

  // Templates. The save dialog carries the task it was opened from rather than an id, so the name it
  // suggests and the snapshot it takes come from the same object — an id would have to be looked up
  // again and could have changed in between.
  const [templateSaveTarget, setTemplateSaveTarget] = useState<Task | null>(null);
  const [templateName, setTemplateName] = useState('');
  const [taskModalMenuOpen, setTaskModalMenuOpen] = useState(false);
  const [templatesSubmenuOpen, setTemplatesSubmenuOpen] = useState(false);
  // Either "make a new task from this" or "add this template's subtasks to the task I am in". One
  // picker for both, because the list it shows and the rows it draws are identical — only what the
  // tap does differs, and that is a property of how it was opened.
  // Applying a template to a task: add its subtasks to the ones there, or replace them all.
  const [templateApplyMode, setTemplateApplyMode] = useState<'add' | 'replace'>('add');
  // The task template open in TaskTemplateEditor (the pencil in the template picker).
  const [editingTaskTemplate, setEditingTaskTemplate] = useState<AppTemplate | null>(null);
  // The task "Create next…" was chosen on (TaskSeriesDialog).
  const [seriesTask, setSeriesTask] = useState<Task | null>(null);
  const [templatePicker, setTemplatePicker] = useState<
    { mode: 'create' } | { mode: 'apply'; taskId: string } | { mode: 'update'; taskId: string } | null
  >(null);
  useEffect(() => {
    if (activeWorkspaceId) void fetchTemplates(activeWorkspaceId);
  }, [activeWorkspaceId, fetchTemplates]);

  const handleSaveTemplate = async () => {
    if (!templateSaveTarget || !activeWorkspaceId) return;
    const name = templateName.trim() || templateSaveTarget.title;
    // The snapshot is taken here, from what is on screen, and never re-read later — that is what
    // makes it a template rather than a live reference to the task it came from.
    const subtasks = tasks
      .filter((t) => t.parentId === templateSaveTarget.id && !t.archived)
      .sort((a, b) => a.order - b.order)
      .map((t) => t.title);
    try {
      await saveTemplate(activeWorkspaceId, name, 'task', {
        title: templateSaveTarget.title,
        description: templateSaveTarget.description ?? null,
        status: templateSaveTarget.status ?? null,
        subtasks,
      });
      setTemplateSaveTarget(null);
      showToast(`Saved template "${name}"`);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Could not save the template');
    }
  };
  // Counts enter/leave rather than trusting a single leave event: dragging across a child element
  // fires leave on the parent, so a bare boolean flickers off every time the cursor crosses a
  // border. Same counter ChatPanel uses, for the same reason.
  const taskDragCounterRef = useRef(0);
  const handleTaskDragEnterFile = (e: React.DragEvent) => {
    if (!e.dataTransfer.types.includes('Files')) return;
    e.preventDefault();
    taskDragCounterRef.current += 1;
    setTaskDragActive(true);
  };
  const handleTaskDragLeaveFile = (e: React.DragEvent) => {
    if (!e.dataTransfer.types.includes('Files')) return;
    e.preventDefault();
    taskDragCounterRef.current = Math.max(0, taskDragCounterRef.current - 1);
    if (taskDragCounterRef.current === 0) setTaskDragActive(false);
  };
  const handleTaskDragOverFile = (e: React.DragEvent) => {
    // preventDefault on dragover is what makes an element a drop target at all — without it the
    // browser opens the file in the tab instead, which is a spectacular way to lose your place.
    if (e.dataTransfer.types.includes('Files')) e.preventDefault();
  };
  const handleTaskDropFile = (e: React.DragEvent, taskId: string) => {
    if (!e.dataTransfer.types.includes('Files')) return;
    e.preventDefault();
    taskDragCounterRef.current = 0;
    setTaskDragActive(false);
    // One file. The upload route takes one, the attachment row is one, and a loop here would need
    // its own partial-failure story — worth having, but as a decision rather than as a side effect.
    const file = e.dataTransfer.files?.[0];
    if (file) void handleAttachFile(taskId, file);
  };
  const [attachmentBusy, setAttachmentBusy] = useState(false);
  const [attachmentError, setAttachmentError] = useState<string | null>(null);
  const handleAttachFile = async (taskId: string, file: File) => {
    setAttachmentError(null);
    setAttachmentBusy(true);
    try {
      await addTaskAttachment(taskId, file);
    } catch (err) {
      // Surfaced in the panel rather than as a toast: the toast would be gone by the time someone
      // looked back at the section that failed, and the size and type limits are the usual reason.
      setAttachmentError(err instanceof Error ? err.message : 'Could not attach the file');
    } finally {
      setAttachmentBusy(false);
    }
  };

  const [creatingWorkspace, setCreatingWorkspace] = useState(false);
  const [newWorkspaceDraft, setNewWorkspaceDraft] = useState('');
  // A more "official" workspace-creation step (backlog #2) — org type + an optional work email,
  // alongside the plain name this already had. Neither is verified (no email-sending
  // infrastructure exists in this app yet — that's a separate, larger feature); this is purely
  // metadata captured up front rather than a bare name field, and shown back in Workspace Settings.
  const [newWorkspaceType, setNewWorkspaceType] = useState<'company' | 'personal_project'>('company');
  const [newWorkspaceEmail, setNewWorkspaceEmail] = useState('');
  // Shared by the desktop workspace-switcher dropdown's own form AND the mobile app-launcher
  // grid's "New workspace" modal (see the `md:hidden` block near the other mobile sheets below) —
  // there was previously no mobile entry point into workspace creation at all (the whole switcher
  // dropdown lives inside `hidden md:flex` chrome), so a brand-new mobile-only user had no way to
  // get past the personal-workspace-only state. One handler, two triggers.
  const handleCreateWorkspace = async () => {
    const trimmed = newWorkspaceDraft.trim();
    if (!trimmed) return;
    if (!currentUserId) {
      showToast('Signed-out session — try reloading the page.');
      return;
    }
    const result = await createWorkspace(trimmed, currentUserId, {
      orgType: newWorkspaceType,
      workEmail: newWorkspaceEmail.trim() || null,
    });
    if (!result.ok) {
      showToast(`Could not create workspace: ${result.error}`);
      return;
    }
    setNewWorkspaceDraft('');
    setNewWorkspaceEmail('');
    setNewWorkspaceType('company');
    setCreatingWorkspace(false);
  };
  const [collapsedSpaceIds, setCollapsedSpaceIds] = useState<Set<string>>(() => readCollapsedSpaces());
  const toggleSpaceCollapsed = (spaceId: string) => {
    setCollapsedSpaceIds((prev) => {
      const next = new Set(prev);
      const collapsed = !next.has(spaceId);
      if (collapsed) next.add(spaceId);
      else next.delete(spaceId);
      setSpaceCollapsed(spaceId, collapsed);
      return next;
    });
  };
  // Clicking anywhere on the row body (name included, not just the dedicated icon/chevron slot)
  // should force the Space open — same as ClickUp — not toggle it shut again on a second click of
  // the name. Only the icon slot's own handler (which stops propagation before this ever runs)
  // is a real toggle.
  const expandSpace = (spaceId: string) => {
    setCollapsedSpaceIds((prev) => {
      if (!prev.has(spaceId)) return prev;
      const next = new Set(prev);
      next.delete(spaceId);
      setSpaceCollapsed(spaceId, false);
      return next;
    });
  };

  const [folderMenu, setFolderMenu] = useState<{ x: number; y: number; folder: HierarchyFolder } | null>(null);
  const [folderEditTarget, setFolderEditTarget] = useState<HierarchyFolder | null>(null);
  const [editFolderName, setEditFolderName] = useState('');
  const [editFolderColor, setEditFolderColor] = useState<string | null>(null);
  const [editFolderTextColor, setEditFolderTextColor] = useState<string | null>(null);
  const [editFolderIcon, setEditFolderIcon] = useState<string | null>(null);
  const [renameFolderId, setRenameFolderId] = useState<string | null>(null);

  const [listMenu, setListMenu] = useState<{ x: number; y: number; list: HierarchyList; spaceId: string } | null>(null);
  const [listEditTarget, setListEditTarget] = useState<{ list: HierarchyList; spaceId: string } | null>(null);
  const [editListName, setEditListName] = useState('');
  const [editListColor, setEditListColor] = useState<string | null>(null);
  const [editListTextColor, setEditListTextColor] = useState<string | null>(null);
  const [editListIcon, setEditListIcon] = useState<string | null>(null);
  // "Edit List" → Planner: the List's own default, or null for the Space's.
  const [editListPlannerDefault, setEditListPlannerDefault] = useState<boolean | null>(null);
  const [renameListId, setRenameListId] = useState<string | null>(null);
  const [listToDelete, setListToDelete] = useState<{ list: HierarchyList; spaceId: string } | null>(null);

  const [docMenu, setDocMenu] = useState<{ x: number; y: number; doc: TaskDoc; spaceId: string } | null>(null);
  const [docEditTarget, setDocEditTarget] = useState<{ doc: TaskDoc; spaceId: string } | null>(null);
  const [editDocColor, setEditDocColor] = useState<string | null>(null);
  const [editDocTextColor, setEditDocTextColor] = useState<string | null>(null);
  const [renameDocId, setRenameDocId] = useState<string | null>(null);
  const [docOwnerPickerOpen, setDocOwnerPickerOpen] = useState(false);
  const [docContributorsPickerOpen, setDocContributorsPickerOpen] = useState(false);

  const [columnMenu, setColumnMenu] = useState<{ x: number; y: number; col: ColumnDef } | null>(null);
  const [taskListPicker, setTaskListPicker] = useState<{ x: number; y: number; taskId: string; options: { id: string; label: string; name?: string; path?: string }[] } | null>(null);
  const [fieldEditTarget, setFieldEditTarget] = useState<CustomFieldDef | null>(null);
  const [fieldToDelete, setFieldToDelete] = useState<{ id: string; name: string } | null>(null);
  const [fieldConflictPrompt, setFieldConflictPrompt] = useState<{
    taskId: string;
    targetListId: string;
    spaceId: string;
    conflictingFields: CustomFieldDef[];
  } | null>(null);

  // Moving a task to a different List needs to check whether it's carrying a value for a
  // List-scoped custom field that only exists on its *current* List — silently moving would either
  // drop the field from view (if the destination has no matching column) or, worse, misattribute
  // the value to an unrelated same-named field there. Only single-task moves go through this
  // wrapper (drag onto a List, the folder/space auto-pick, the multi-list picker) — bulk multi-
  // select move (bulkArchive's sibling) still calls optimisticSetList directly, since prompting
  // per-task there would need a real batched UI this wasn't asked to build.
  const moveTaskToList = (taskId: string, targetListId: string) => {
    const task = tasks.find((t) => t.id === taskId);
    const space = workspaces.flatMap((w) => w.spaces).find((s) => s.lists.some((l) => l.id === targetListId));
    if (!task || !space) {
      optimisticSetList(taskId, targetListId);
      return;
    }
    const values = JSON.parse(task.customFieldValues || '{}');
    const conflicting = space.customFields.filter(
      (f) => f.listId !== null && f.listId !== targetListId && values[f.id] !== undefined && values[f.id] !== ''
    );
    if (conflicting.length > 0) {
      setFieldConflictPrompt({ taskId, targetListId, spaceId: space.id, conflictingFields: conflicting });
    } else {
      optimisticSetList(taskId, targetListId);
    }
  };

  // "Move to..." (task context menu) — unlike moveTaskToList's other callers (drag-and-drop onto
  // a List/Folder/Space), this one can target a task that's currently a subtask. Explicitly
  // choosing a destination list means the user is treating it as an independent item from here
  // on, not still nested under its old parent — so this also clears parentId first (only when the
  // task actually has one; a no-op for an already-top-level task). Both changes are wrapped in one
  // transaction() so Ctrl+Z undoes them together, not one at a time. (If moveTaskToList hits a
  // custom-field conflict and defers to a user prompt instead of moving synchronously, the two
  // changes land as separate undo steps instead — a rare edge case, not worth more complexity to
  // avoid.)
  const moveTaskToListAndUnparent = (taskId: string, targetListId: string) => {
    const task = tasks.find((t) => t.id === taskId);
    useHistoryStore.getState().transaction('Move task', () => {
      if (task?.parentId) optimisticSetParent(taskId, null);
      moveTaskToList(taskId, targetListId);
    });
  };

  const resolveFieldConflictByCreating = async () => {
    if (!fieldConflictPrompt) return;
    const { taskId, targetListId, spaceId, conflictingFields } = fieldConflictPrompt;
    for (const f of conflictingFields) {
      await createCustomField(spaceId, f.name, f.type, f.options, undefined, targetListId);
    }
    optimisticSetList(taskId, targetListId);
    setFieldConflictPrompt(null);
  };
  const [fieldNameDraft, setFieldNameDraft] = useState('');
  const [fieldOptionsDraft, setFieldOptionsDraft] = useState<{ id: string; label: string; color: string }[]>([]);
  const [fieldDateKindDraft, setFieldDateKindDraft] = useState<'deadline' | 'event'>('deadline');
  // Date fields: shown in the Planner / counted in My Assigned Tasks (lib/taskDates.ts).
  const [fieldInPlannerDraft, setFieldInPlannerDraft] = useState(false);
  const [fieldInMyTasksDraft, setFieldInMyTasksDraft] = useState(false);

  useEffect(() => {
    if (fieldEditTarget) {
      setFieldNameDraft(fieldEditTarget.name);
      setFieldDateKindDraft(fieldEditTarget.dateKind ?? 'deadline');
      setFieldInPlannerDraft(!!fieldEditTarget.showInPlanner);
      setFieldInMyTasksDraft(!!fieldEditTarget.showInMyTasks);
      setFieldOptionsDraft(
        (fieldEditTarget.options ?? []).map((o) => ({ id: o.id || crypto.randomUUID(), label: o.label, color: o.color }))
      );
    }
  }, [fieldEditTarget]);

  const fieldOptionSensors = useSensors(useSensor(PointerSensor, { activationConstraint: { distance: 5 } }));
  const handleFieldOptionDragEnd = (event: DragEndEvent) => {
    const { active, over } = event;
    if (!over || active.id === over.id) return;
    setFieldOptionsDraft((opts) => {
      const oldIndex = opts.findIndex((o) => o.id === active.id);
      const newIndex = opts.findIndex((o) => o.id === over.id);
      if (oldIndex === -1 || newIndex === -1) return opts;
      return arrayMove(opts, oldIndex, newIndex);
    });
  };

  const addFieldOption = () => {
    setFieldOptionsDraft((opts) => [
      ...opts,
      { id: crypto.randomUUID(), label: `Option ${opts.length + 1}`, color: FIELD_COLOR_CHOICES[opts.length % FIELD_COLOR_CHOICES.length] },
    ]);
  };

  const handleSaveField = () => {
    if (!fieldEditTarget || !currentSpace) return;
    updateCustomField(currentSpace.id, fieldEditTarget.id, {
      name: fieldNameDraft.trim() || fieldEditTarget.name,
      options: fieldEditTarget.type === 'dropdown' ? fieldOptionsDraft : undefined,
      // Only sent when it changed, so saving a rename does not also push a no-op dateKind write.
      dateKind:
        fieldEditTarget.type === 'date' && fieldDateKindDraft !== (fieldEditTarget.dateKind ?? 'deadline')
          ? fieldDateKindDraft
          : undefined,
      showInPlanner: fieldEditTarget.type === 'date' && fieldInPlannerDraft !== !!fieldEditTarget.showInPlanner ? fieldInPlannerDraft : undefined,
      showInMyTasks: fieldEditTarget.type === 'date' && fieldInMyTasksDraft !== !!fieldEditTarget.showInMyTasks ? fieldInMyTasksDraft : undefined,
    });
    setFieldEditTarget(null);
  };

  // A task finished by hand offers the same for its unfinished subtasks (lib/completeSubtasks.ts).
  const [subtaskOffer, setSubtaskOffer] = useState<{ taskId: string; statusName: string | null; close: boolean; ids: string[] } | null>(null);
  useEffect(() => {
    const onOffer = (e: Event) => {
      const d = (e as CustomEvent<{ taskId: string; statusName: string | null; close: boolean }>).detail;
      const { tasks: all, workspaces: wss } = useTaskStore.getState();
      const parent = all.find((t) => t.id === d.taskId);
      if (!parent) return;
      // Each subtask's own set: a task above it may have given its subtasks their own statuses.
      const ownOf = (t: Task) => statusesOfTask(wss, all, t) ?? DEFAULT_STATUSES;
      const ids: string[] = [];
      const walk = (parentId: string, depth: number) => {
        if (depth > 12) return;
        for (const t of all) {
          if (t.parentId !== parentId || t.deletedAt) continue;
          if (!t.archived && !isDoneStatus(t.status, ownOf(t))) ids.push(t.id);
          walk(t.id, depth + 1);
        }
      };
      walk(d.taskId, 0);
      if (ids.length) setSubtaskOffer({ ...d, ids });
    };
    window.addEventListener('siqt-complete-subtasks', onOffer);
    return () => window.removeEventListener('siqt-complete-subtasks', onOffer);
  }, []);

  // "Edit statuses" / "New status" from a status group's "···" menu in a doc's List block
  // (components/collab/TaskListEmbedBlock.tsx), for that List's Space. ("Hvor kan vi edite status nå?"
  // — the window had only been reachable by right-clicking the Status column header.)
  useEffect(() => {
    const onEdit = (e: Event) => {
      const d = (e as CustomEvent<{ spaceId?: string; listId?: string | null; focusNew?: boolean }>).detail;
      setStatusMenuSpaceId(d?.spaceId ?? null);
      setStatusMenuFocusNew(!!d?.focusNew);
      setStatusMenuListId(d?.listId ?? null);
      setStatusMenuTaskId(null);
      setStatusMenuOpen(true);
    };
    window.addEventListener('siqt-edit-statuses', onEdit);
    return () => window.removeEventListener('siqt-edit-statuses', onEdit);
  }, []);

  // Bulk selection
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());
  const [bulkMoveOpen, setBulkMoveOpen] = useState(false);
  const [bulkStatusOpen, setBulkStatusOpen] = useState(false);

  // Docs (sub-tab in the modal) — content itself now lives in each doc's own Yjs document,
  // synced live via components/collab/CollabDocEditor.tsx; only which doc is selected is local state.
  const [activeDocId, setActiveDocId] = useState<string | null>(null);
  const [docToDelete, setDocToDelete] = useState<{ id: string; title: string } | null>(null);
  const [linkDocOpen, setLinkDocOpen] = useState(false);
  // Reverse direction of "Link existing" above — links an existing Task onto a standalone
  // (Docs-tab) doc, from the Docs tab side. Same setDocTaskLink action, just initiated from here.
  const [linkTaskOpen, setLinkTaskOpen] = useState(false);
  // Captured on this editor instance's own focus, compared on its own blur — logs one "document
  // edited" activity entry per edit session (not per keystroke) for whichever field(s) actually
  // changed during that session. Scoped to this browser tab's own connection, not a shared field.
  const docEditBaselineRef = useRef<{ docId: string; title: string; content: string } | null>(null);

  const [spaceDocToDelete, setSpaceDocToDelete] = useState<TaskDoc | null>(null);
  const [roomToDelete, setRoomToDelete] = useState<HierarchyRoom | null>(null);

  const [editingModalTitle, setEditingModalTitle] = useState(false);
  const [modalTitleDraft, setModalTitleDraft] = useState('');
  const [renamingTaskId, setRenamingTaskId] = useState<string | null>(null);

  // Re-fetches whenever the "You are: ..." identity changes, not just on mount — workspace-scoped
  // endpoints (workspaces/tasks/task-docs) filter by whoever's currently asserted, so switching
  // identity needs to pull that person's own workspaces rather than keep showing the previous
  // person's data (or nothing, if the app started with no identity selected).
  useEffect(() => {
    fetchInitialData();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [fetchInitialData, currentUserId]);

  // ---- Browser back/forward: nav state <-> URL query string ----
  // Two effects, each a no-op when the URL and the app's nav state already agree — that mutual
  // "already equal" check (rather than a manual reentrancy flag like isRestoringSnapshot) is what
  // stops these two effects from fighting each other over a URL the other one just set.
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  // Guards effect 1 from pushing any URL before effect 2 has had a chance to read a possibly
  // deep-linked one — otherwise the app's own default state would stomp it before it's ever seen.
  const hasHydratedFromUrlRef = useRef(false);
  // Every query string effect 1 has pushed but not yet seen come back through `searchParams`.
  // The URL update is asynchronous: the new value only reaches this component a render or more
  // later, and two quick taps can therefore have two pushes in flight at once. Without this,
  // effect 2 treats the *first* push landing as an external navigation and dutifully rewrites
  // state back to it — reported live as "trykker for fort på en ny knapp i menyen, så går den til
  // den nye, men så umiddelbart tilbake til den første". It reads like the animation re-firing a
  // tap; it is actually the URL sync undoing the second tap with the first tap's own URL.
  const pendingPushesRef = useRef<string[]>([]);
  const urlModalStackKey = modalTaskStack.join(',');
  const urlListIdsKey = [...activeListIds].sort().join(',');
  const urlFocusDateKey = dateKey(calendarFocusDate);
  const urlDocFolderIdKey = activeDocFolderId ?? '';
  const urlDocIdKey = activeStandaloneDocId ?? '';
  const urlOfficeUserIdKey = activeOfficeUserId ?? '';
  const urlOfficeRoomIdKey = activeOfficeRoomId ?? '';

  // Effect 1: nav state -> URL. Always pushes (never replaces) once hydrated — every one of these
  // changes is a real, distinct navigation the user just made (click a Space, open a task, drill a
  // day), so it deserves its own back-button step. (An earlier version special-cased the very
  // first push after hydration as a `replace`, meant only to silently normalize a stale/partial
  // incoming URL — but since this effect only runs when something actually changes, that "first
  // push" was, in practice, almost always the user's first real click, which then silently
  // replaced the page's own history entry instead of adding a new one. Removed.)
  useEffect(() => {
    if (!hasHydratedFromUrlRef.current) return;
    const qs = buildNavQueryString({
      view: activeView,
      workspaceId: activeWorkspaceId,
      spaceId: activeSpaceId,
      listIds: [...activeListIds],
      modalStack: modalTaskStack,
      eventId: eventDetailId,
      granularity: calendarGranularity,
      focusDate: calendarFocusDate,
      docFolderId: activeDocFolderId,
      docId: activeStandaloneDocId,
      officeUserId: activeOfficeUserId,
      officeRoomId: activeOfficeRoomId,
      // Only meaningful inside the chat view — a channel id left in the URL after navigating
      // elsewhere would restore a conversation nobody asked to reopen.
      chatChannelId: activeView === 'chat' ? activeChatChannelId : null,
      sheet: mobileSpacesOpen ? 'spaces' : mobilePersonalSpacesOpen ? 'mytasks' : null,
      wikiPageId: activeView === 'wiki' ? activeWikiPageId : null,
    });
    if (qs === searchParams.toString()) return;
    pendingPushesRef.current.push(qs);
    // window.history, not router.push. startTransition lowered the priority of the navigation but
    // did not remove it — an App Router push is still a real navigation with a server round trip
    // behind it, and deferring work does not make it stop happening. This page is a single
    // client-rendered route: nothing on the server depends on these parameters, and they exist only
    // to record where the user already is. Next supports history.pushState directly and keeps
    // useSearchParams in step with it, so the URL still updates, back/forward still work, and no
    // request is made at all. That is what the tap was waiting on.
    window.history.pushState(null, '', qs ? `${pathname}?${qs}` : pathname);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [
    activeView,
    activeWorkspaceId,
    activeSpaceId,
    urlListIdsKey,
    urlModalStackKey,
    eventDetailId,
    calendarGranularity,
    urlFocusDateKey,
    urlDocFolderIdKey,
    urlDocIdKey,
    urlOfficeUserIdKey,
    urlOfficeRoomIdKey,
    activeChatChannelId,
    mobileSpacesOpen,
    mobilePersonalSpacesOpen,
    activeWikiPageId,
  ]);

  // Effect 2: URL -> nav state. Runs once real data has loaded (so a deep-linked Space/List/task
  // can be validated) and again on every back/forward navigation. Content-compares before calling
  // any setter so it never fights effect 1 above.
  useEffect(() => {
    if (workspaces.length === 0) return;
    // A back that the app's own Back already handled (see the popstate bridge below): the screen
    // has been taken back by that — with its animation — and restoring from the URL on top of it
    // is what put people back into the list they had just left.
    if (swallowUrlRestoreRef.current) {
      swallowUrlRestoreRef.current = false;
      return;
    }

    // Is this our own push echoing back, rather than a real back/forward navigation? Matching by
    // value, not by counting, because pushes can land out of order or be coalesced. Anything at or
    // before the match is now accounted for and dropped. Either way we return without touching
    // state: the URL we ourselves produced was, by construction, encoded *from* state, so state is
    // already at that value or has since moved past it — and moving it "back" to an older push is
    // exactly the bug this guards against.
    const incoming = searchParams.toString();
    const pendingIdx = pendingPushesRef.current.indexOf(incoming);
    if (pendingIdx !== -1) {
      pendingPushesRef.current.splice(0, pendingIdx + 1);
      hasHydratedFromUrlRef.current = true;
      return;
    }
    // A URL we never pushed means a genuine external navigation (back/forward, a deep link, a
    // pasted URL). Any pushes still queued are irrelevant now and must not linger to swallow a
    // later, unrelated navigation that happens to encode the same query string.
    pendingPushesRef.current = [];

    const parsed = parseNavUrl(searchParams);

    // Restoring a sheet from the URL collides with the "close every mobile overlay when activeView
    // changes" backstop above: that effect is declared earlier, so on the pass where this one sets
    // the view it fires first and shuts the sheet, and — because it depends on activeView while
    // this effect depends on searchParams — nothing re-runs to open it again. Same collision the
    // nav taps already solve, so it uses the same one-shot flag rather than a second mechanism.
    if (parsed.sheet && parsed.view !== activeView) {
      suppressOverlayCloseRef.current = true;
    }
    if (parsed.view !== activeView) setActiveView(parsed.view);

    // Same "URL says nothing -> leave it" rule as spaceId below, just simpler since workspace has
    // no distinct "explicit default" value the way Space has 'everything' — a stale/deleted
    // workspace id (e.g. this identity is no longer a member) silently falls back to whichever
    // workspace fetchInitialData already picked, rather than erroring.
    const switchedWorkspace =
      !!parsed.workspaceId && parsed.workspaceId !== activeWorkspaceId && workspaces.some((w) => w.id === parsed.workspaceId);
    if (switchedWorkspace) {
      setActiveWorkspaceId(parsed.workspaceId!);
    }

    // A bare URL (no `space=`) means two different things depending on when we see it: on the very
    // first hydration pass it means "no opinion" and leaves whatever fetchInitialData's own
    // auto-select-first-space default already put in place. On every later pass — a real
    // back/forward navigation landing on a URL from before the user ever picked a Space — it must
    // actually resolve to 'everything', or backing past that first click would silently do nothing
    // (the "no opinion" reading would just leave the current Space selected).
    // A URL carrying any nav parameters at all was produced by buildNavQueryString, and that
    // encoder omits `space` for exactly one reason: it was 'everything'. So on such a URL a missing
    // space is not "no opinion", it is a positive statement of the default — even on the first
    // hydration pass. Only a genuinely empty query string (a fresh visit to `/`) still means "no
    // opinion", leaving fetchInitialData's own auto-select alone.
    //
    // Without this, reloading anywhere that had no explicit Space landed on the first Space in the
    // workspace, highlighted as though it had been chosen: setActiveWorkspaceId (called just above,
    // and by every other restore path) falls back to `spaces[0]` when it has no remembered position
    // — which is always the case right after a reload, since that memory lives only in memory — and
    // the old "no opinion" reading then declined to correct it. Reported with screenshots as
    // landing in a different view after refresh, with the top Space lit up unselected.
    const urlCarriesNavState = searchParams.toString().length > 0;
    const explicitSpaceId =
      parsed.spaceId ?? (hasHydratedFromUrlRef.current || urlCarriesNavState ? 'everything' : null);
    let docsSpace: HierarchySpace | undefined;
    if (explicitSpaceId !== null) {
      const allSpaces = workspaces.flatMap((w) => w.spaces);
      const spaceExists = explicitSpaceId === 'everything' || allSpaces.some((s) => s.id === explicitSpaceId);
      const resolvedSpaceId = spaceExists ? explicitSpaceId : 'everything';
      const space = allSpaces.find((s) => s.id === resolvedSpaceId);
      docsSpace = space;
      const validListIds = (parsed.listIds ?? []).filter((id) => space?.lists.some((l) => l.id === id));
      // `switchedWorkspace` forces the write: setActiveWorkspaceId has already moved the store's
      // activeSpaceId to that workspace's first Space, but `activeSpaceId` in this closure is still
      // the pre-switch render's value, so the comparison below would see "nothing to do" and leave
      // the store holding a Space the URL never asked for. Comparing against a value the same tick
      // has already invalidated is the whole trap here.
      if (switchedWorkspace || resolvedSpaceId !== activeSpaceId || validListIds.sort().join(',') !== urlListIdsKey) {
        setNavigation(resolvedSpaceId, validListIds);
      }
    }

    const validDocFolderId =
      parsed.docFolderId && docsSpace?.docFolders.some((f) => f.id === parsed.docFolderId) ? parsed.docFolderId : null;
    const validDocId = parsed.docId && docsSpace?.spaceDocs.some((d) => d.id === parsed.docId) ? parsed.docId : null;
    if (validDocFolderId !== activeDocFolderId || validDocId !== activeStandaloneDocId) {
      setDocsNavigation(validDocFolderId, validDocId);
    }

    const validModalStack = parsed.modalStack.filter((id) => tasks.some((t) => t.id === id));
    if (validModalStack.join(',') !== urlModalStackKey) setModalTaskStack(validModalStack);

    // Same validate-against-real-data shape as the modal stack above: an event id in the URL
    // that no longer resolves (deleted, or not visible to this identity) resolves to null rather
    // than leaving a modal trying to render nothing.
    const validEventId = parsed.eventId && events.some((e) => e.id === parsed.eventId) ? parsed.eventId : null;
    if (validEventId !== eventDetailId) setEventDetailId(validEventId);

    if (parsed.granularity !== calendarGranularity) setCalendarGranularity(parsed.granularity);
    if (dateKey(parsed.focusDate) !== urlFocusDateKey) setCalendarFocusDate(parsed.focusDate);

    const validOfficeUserId = parsed.officeUserId && users.some((u) => u.id === parsed.officeUserId) ? parsed.officeUserId : null;
    if (validOfficeUserId !== activeOfficeUserId) setActiveOfficeUserId(validOfficeUserId);

    const validOfficeRoomId =
      parsed.officeRoomId && workspaces.some((w) => w.rooms.some((r) => r.id === parsed.officeRoomId)) ? parsed.officeRoomId : null;
    if (validOfficeRoomId !== activeOfficeRoomId) setActiveOfficeRoomId(validOfficeRoomId);

    // Chat channel/DM. Deliberately NOT validated against the loaded channel list the way the modal
    // stack and event id are: channels and DMs are fetched by their own store, on their own
    // schedule, so on a cold load they are routinely still empty here — validating would discard a
    // perfectly good id for being early. ChatPanel already renders its own "pick a channel" state
    // for an id that resolves to nothing, so a stale one degrades to that rather than breaking.
    if (parsed.chatChannelId !== activeChatChannelId) setActiveChatChannelId(parsed.chatChannelId);
    // Not validated against the loaded wiki for the same reason: the wiki is fetched when it opens,
    // after this runs. An id that matches no page shows the cover.
    if (parsed.wikiPageId !== activeWikiPageId) setActiveWikiPageId(parsed.wikiPageId);

    // Which mobile tree sheet is open. Restoring these is the whole point of encoding them — a
    // reload while browsing the Spaces or My Tasks tree previously dropped the user onto whatever
    // board was underneath, which is what "havner i nytt view" described.
    const wantSpacesSheet = parsed.sheet === 'spaces';
    const wantPersonalSheet = parsed.sheet === 'mytasks';
    if (wantSpacesSheet !== mobileSpacesOpen) setMobileSpacesOpen(wantSpacesSheet);
    if (wantPersonalSheet !== mobilePersonalSpacesOpen) setMobilePersonalSpacesOpen(wantPersonalSheet);

    // A cold start on mobile opens the Spaces overview instead of dropping straight onto a board.
    // Requested after using the Android app: launching landed inside All Tasks — 244 rows with no
    // indication of which Space they came from — when the useful first screen is the list of Spaces
    // to choose from. The board is one tap away; the overview was not reachable without first
    // realising you were already past it.
    //
    // The condition is "the URL carries no state whatsoever", and that is what makes this safe
    // rather than a return of the old "havner i nytt view" bug. Effect 1 above writes the full nav
    // state into the URL, so the moment anything has been chosen — a workspace, a view, a list —
    // there are parameters, and a reload restores exactly that. Only a genuine cold launch
    // (Capacitor always opens https://siqt.no bare) and a fresh visit to the naked domain are
    // empty. Deliberately NOT keyed on "no sheet in the URL", which would have re-opened the sheet
    // on every reload of a board the user had chosen on purpose.
    //
    // hasHydratedFromUrlRef is still false here (it is set immediately below), so this runs on the
    // first pass only — this effect re-runs whenever searchParams or the workspace list changes,
    // and without that guard the sheet would spring open again mid-session.
    if (!hasHydratedFromUrlRef.current && isMobile && searchParams.toString() === '') {
      // No storage read here any more: the old version had to reach past `layoutPref`, because that
      // state is filled in by a mount effect whose setState had not landed yet on this first pass.
      // `isMobile` is known synchronously, so the trap it was working around is gone with it.
      if (isMobile) coldLaunchHomeRef.current = true;
      else setMobileSpacesOpen(true);
    } else if (!hasHydratedFromUrlRef.current && !isMobile && searchParams.toString() === '') {
      // Desktop's cold start goes to the Start page setting too (lib/startPage.ts). "Tasks" ('me')
      // leaves it on the board, as before.
      const start = readStartPage();
      if (start === 'mytasks') setActiveView('mytasks');
      else if (start === 'planner') setActiveView('calendar');
      else if (start === 'office') setActiveView('office');
    }

    hasHydratedFromUrlRef.current = true;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [searchParams, workspaces.length]);

  // Restore persisted UI layout prefs once on mount (localStorage isn't available during SSR)
  useEffect(() => {
    try {
      // Column widths used to be restored here, from one global localStorage entry shared by every
      // List. They now live on the List itself, server-side, alongside which columns it shows — see
      // the schema. A layout has to be the same thing after a refresh, after a reinstall and for
      // everyone on every device, and localStorage answers only the first of those.
      const storedPanel = localStorage.getItem(ACTIVITY_PANEL_STORAGE_KEY);
      if (storedPanel !== null) setShowActivityPanel(storedPanel === 'true');
    } catch {}
  }, []);

  useEffect(() => {
    localStorage.setItem(ACTIVITY_PANEL_STORAGE_KEY, String(showActivityPanel));
  }, [showActivityPanel]);

  // Opening a task on mobile shows the TASK.
  //
  // showActivityPanel defaults to on, which is right on desktop where the panel sits beside the task
  // — and wrong on a phone, where there is no room for two panes so the panel *replaces* it. Every
  // task therefore opened on its comments. Reported as exactly that.
  //
  // Reset per task rather than defaulted once: on a phone this is not a layout preference, it is
  // where you are inside the task, and each task you open starts at the beginning of itself.
  const openedModalTaskId = modalTaskStack[modalTaskStack.length - 1] ?? null;
  useEffect(() => {
    if (isMobile && openedModalTaskId) setShowActivityPanel(false);
  }, [isMobile, openedModalTaskId]);

  // The Planner filter: everything visible, less what was hidden last time (remembered on this device,
  // PLANNER_HIDDEN_STORAGE_KEY); a List created later joins the visible set.
  //
  // "Created later" is judged against every List this has seen. It used to be "any List not in the
  // visible set", which put every hidden List back on screen the next time anything in `workspaces`
  // changed — the filter quietly undid itself.
  useEffect(() => {
    const allListIds = workspaces.flatMap((w) => w.spaces.flatMap((s) => s.lists.map((l) => l.id)));
    if (allListIds.length === 0) return;
    const known = calendarKnownListIdsRef.current;
    if (!calendarFilterInitRef.current) {
      calendarFilterInitRef.current = true;
      let hidden: { lists?: string[]; workspaces?: string[] } = {};
      try {
        hidden = JSON.parse(localStorage.getItem(PLANNER_HIDDEN_STORAGE_KEY) ?? '{}') ?? {};
      } catch {}
      const hiddenLists = new Set(hidden.lists ?? []);
      allListIds.forEach((id) => known.add(id));
      setCalendarVisibleListIds(new Set(allListIds.filter((id) => !hiddenLists.has(id))));
      setCalendarHiddenWorkspaceIds(new Set(hidden.workspaces ?? []));
      return;
    }
    const fresh = allListIds.filter((id) => !known.has(id));
    if (fresh.length === 0) return;
    fresh.forEach((id) => known.add(id));
    setCalendarVisibleListIds((prev) => new Set([...prev, ...fresh]));
  }, [workspaces]);
  useEffect(() => {
    if (!calendarFilterInitRef.current) return;
    const hiddenLists = [...calendarKnownListIdsRef.current].filter((id) => !calendarVisibleListIds.has(id));
    try {
      localStorage.setItem(PLANNER_HIDDEN_STORAGE_KEY, JSON.stringify({ lists: hiddenLists, workspaces: [...calendarHiddenWorkspaceIds] }));
    } catch {}
  }, [calendarVisibleListIds, calendarHiddenWorkspaceIds]);

  const activeModalTaskId = modalTaskStack.length > 0 ? modalTaskStack[modalTaskStack.length - 1] : null;
  useEffect(() => {
    if (activeModalTaskId) {
      fetchComments(activeModalTaskId);
      fetchDocs(activeModalTaskId);
      setActiveDocId(null);
      setEditingModalTitle(false);
    }
  }, [activeModalTaskId, fetchComments, fetchDocs]);

  // Track subtasks added while a task is already open (vs. ones already there when it was opened),
  // so only genuinely new rows play their entrance animation — opening a task shouldn't "pop in" its existing subtasks.
  const [justAddedSubtaskIds, setJustAddedSubtaskIds] = useState<Set<string>>(new Set());
  const prevSubtaskStateRef = useRef<{ parentId: string | null; ids: Set<string> }>({ parentId: null, ids: new Set() });
  useEffect(() => {
    const currentIds = new Set(tasks.filter((t) => t.parentId === activeModalTaskId).map((t) => t._localId || t.id));
    const prev = prevSubtaskStateRef.current;
    if (prev.parentId === activeModalTaskId) {
      const added = [...currentIds].filter((id) => !prev.ids.has(id));
      if (added.length > 0) {
        setJustAddedSubtaskIds(new Set(added));
        prevSubtaskStateRef.current = { parentId: activeModalTaskId, ids: currentIds };
        const timer = setTimeout(() => setJustAddedSubtaskIds(new Set()), 500);
        return () => clearTimeout(timer);
      }
    }
    prevSubtaskStateRef.current = { parentId: activeModalTaskId, ids: currentIds };
  }, [tasks, activeModalTaskId]);

  // The document shown in the open task: the one picked, or else the first. Derived rather than set by
  // an effect — the effect version missed a task reopened with its documents already loaded (its
  // trigger, the number of documents, had not changed), so a task with a document said "No documents
  // yet" until you clicked it.
  const activeTaskDocs = activeModalTaskId ? docs[activeModalTaskId] || [] : [];
  // A task whose document was closed ("Må kunne også 'lukke den', docen altså. Så den ikke alltid er
  // oppe") opens with it closed next time too — remembered per task on this device.
  const [closedDocTaskIds, setClosedDocTaskIds] = useState<Set<string>>(() => {
    if (typeof window === 'undefined') return new Set();
    try {
      return new Set(JSON.parse(localStorage.getItem(CLOSED_TASK_DOCS_STORAGE_KEY) ?? '[]'));
    } catch {
      return new Set();
    }
  });
  const setTaskDocClosed = (taskId: string, closed: boolean) => {
    setClosedDocTaskIds((prev) => {
      if (prev.has(taskId) === closed) return prev;
      const next = new Set(prev);
      if (closed) next.add(taskId);
      else next.delete(taskId);
      try {
        // The most recent few hundred are plenty; the list must not grow for ever.
        localStorage.setItem(CLOSED_TASK_DOCS_STORAGE_KEY, JSON.stringify([...next].slice(-300)));
      } catch {}
      return next;
    });
  };
  const shownDocId =
    activeModalTaskId && closedDocTaskIds.has(activeModalTaskId)
      ? null
      : activeDocId && activeTaskDocs.some((d) => d.id === activeDocId)
        ? activeDocId
        : activeTaskDocs[0]?.id ?? null;

  const closeAllMenus = () => {
    setColumnMenuOpen(false);
    setStatusMenuOpen(false);
    setTaskMenu(null);
    setSpaceMenu(null);
    setFolderMenu(null);
    setBulkMoveOpen(false);
    setBulkStatusOpen(false);
  };

  // Falls back to the first non-personal workspace only while activeWorkspaceId hasn't resolved
  // yet (e.g. the very first render before fetchInitialData's own selection lands) — every other
  // "which workspace" call site in this file should read this instead of workspaces[0] directly.
  // A personal workspace (the hidden one behind "My tasks") is never "the current workspace."
  const currentWorkspace = useMemo(
    () =>
      workspaces.find((w) => w.id === activeWorkspaceId) ??
      workspaces.find((w) => !w.isPersonal) ??
      // Falls back to the personal workspace rather than undefined — an account with no *real*
      // workspace (every brand-new one) otherwise left this undefined, which gated off Settings
      // and every other surface guarded by `currentWorkspace &&`. Reported live: "Settings fantes
      // ikke før workspace." Still last in the chain, so a real workspace always wins.
      workspaces.find((w) => w.isPersonal),
    [workspaces, activeWorkspaceId]
  );
  // Mobile-only header title (replaces the generic "S" logo — see the header's own comment) — same
  // per-view labels the breadcrumb already uses, except "board" splits on whether the personal
  // workspace is active, since "Spaces" and "My Tasks" are genuinely different destinations that
  // happen to share one activeView value.
  const mobileHeaderTitle = activeView === 'board' && currentWorkspace?.isPersonal ? 'My Tasks' : breadcrumbViewLabel;

  // Which of the two contexts the new layout considers you to be in. Home is the personal
  // workspace; everything else that is not Planner or a launcher screen is Office. Derived rather
  // than stored, because storing it would be a second source of truth for something activeView and
  // the workspace already answer between them — and those two can change from a dozen places.
  //
  // DEEP_LAUNCHER_VIEWS is excluded, which the comment above has claimed since it was written while
  // the code did not do it. Your own Profile is yours no matter which workspace happens to be
  // active, so opening it from a team workspace was showing the workspace's name and its mark above
  // a screen titled "My Profile". Reported with a screenshot of exactly that.
  const inOfficeContext =
    !currentWorkspace?.isPersonal && activeView !== 'calendar' && !DEEP_LAUNCHER_VIEWS.includes(activeView);
  // Gates the Tasks/Planner/Docs/Office nav tabs — before creating/joining a real workspace,
  // those tabs have nothing to show (every Space/List lives under a real workspace, never the
  // personal one), so showing them just to render empty is more confusing than hiding them until
  // there's something behind them. My tasks/Network/Chat aren't gated by this — they're
  // cross-workspace by design.
  const hasRealWorkspace = useMemo(() => workspaces.some((w) => !w.isPersonal), [workspaces]);

  // The two counts Home shows above your lists, and the only thing on that screen that is NOT
  // scoped to the personal workspace. "What have I let slip" is not a question about one workspace,
  // so answering it inside one would make the number quietly wrong in the only direction that
  // matters — too low.
  const [myOverdueCount, myTodayCount] = useMemo(() => {
    if (!currentUserId) return [0, 0];
    const startOfToday = new Date();
    startOfToday.setHours(0, 0, 0, 0);
    const startOfTomorrow = new Date(startOfToday);
    startOfTomorrow.setDate(startOfTomorrow.getDate() + 1);

    let overdue = 0;
    let today = 0;
    for (const task of tasks) {
      if (task.archived || !task.dueDate) continue;
      if (!task.assignees.some((a) => a.id === currentUserId)) continue;
      const due = new Date(task.dueDate);
      if (due < startOfToday) overdue += 1;
      else if (due < startOfTomorrow) today += 1;
    }
    return [overdue, today];
  }, [tasks, currentUserId]);
  // MobilePersonalSpacesSheet's own data source — a plain find (not useMemo) since `workspaces`
  // already changes identity on every relevant update and this isn't hot-path.
  const personalWorkspace = workspaces.find((w) => w.isPersonal);
  // The real "Spaces" sheet's own data source — deliberately NOT currentWorkspace, which
  // legitimately *is* the personal workspace while My Tasks is active. That sheet component is
  // never unmounted (see MobileSpacesSheet.tsx's own file-level comment), so feeding it
  // currentWorkspace would carry the personal workspace's own Spaces into its internal
  // expand-state tracking while hidden, purely because of which workspace happened to be active
  // at that moment — this always resolves to a *real* workspace, same fallback openMobileSpaces()
  // itself already uses.
  const realSheetWorkspace =
    currentWorkspace && !currentWorkspace.isPersonal
      ? currentWorkspace
      : (workspaces.find((w) => w.id === lastRealWorkspaceId) ?? workspaces.find((w) => !w.isPersonal));

  // Shared with the mobile bottom nav / app-launcher grid (components/mobile/*) so both surfaces
  // drive the exact same setters as the desktop icon rail — see handleTasksNavClick below and the
  // "board" nav tab. Kept as a plain function (not useCallback) since currentWorkspace/workspaces
  // already change identity on every relevant update and this isn't hot-path.
  const handleTasksNavClick = () => {
    // Clicking Tasks while inside "My tasks" (the personal workspace) previously did nothing
    // visible — activeView was already 'board', so this was a no-op, and nothing ever switched
    // activeWorkspaceId back to a real team workspace. Prefer lastRealWorkspaceId (the workspace
    // actually last selected) over just grabbing the first non-personal workspace in fetch
    // order — for anyone in more than one real workspace, that used to silently land on whichever
    // one happened to fetch first, not the one they were actually on (reported live: New Game
    // Media -> My Tasks -> Spaces landed on CRRM Media instead of back on New Game Media).
    // setActiveWorkspaceId itself now restores that workspace's own last-visited Space/List
    // (store-level lastPositionByWorkspaceId) — no separate manual setNavigation call needed here
    // any more (that used to rely on a React-local `lastRealNav` that could drift out of sync with
    // this exact same information already tracked in the store, reported live as the memory
    // "sometimes working, sometimes not").
    if (currentWorkspace?.isPersonal && realSheetWorkspace) {
      setActiveWorkspaceId(realSheetWorkspace.id);
    }
    setActiveView('board');
  };

  // Opens the mobile Spaces sheet, switching off the personal workspace first if that's still
  // active (e.g. arrived here via "My Tasks") — same fallback logic as handleTasksNavClick just
  // above, extracted into one function so every entry point to the sheet applies it identically.
  // Originally duplicated inline at each call site; one of them (the board view's own in-header
  // "Spaces" button) was missed when the fallback was first added, which is exactly how "Spaces
  // shows Personal, and the nav pill lights up too" resurfaced from a second, forgotten call site
  // rather than a real regression in the already-fixed one.
  const openMobileSpaces = () => {
    // setActiveWorkspaceId now restores this workspace's own last position automatically — see
    // its own comment in store/useTaskStore.ts.
    if (currentWorkspace?.isPersonal && realSheetWorkspace) {
      setActiveWorkspaceId(realSheetWorkspace.id);
    }
    // Opening the sheet with nothing picked yet left activeView pointed at whatever view was
    // active before (Chat, Planner, ...) — the nav-tab highlight glitches this caused (another
    // tab reading as "active," with no sliding pill, since two tabs can't share the same
    // layoutId cleanly) were only the visible symptom; the same stale activeView is also what the
    // popup menu's dimmed backdrop was showing through as "the wrong window's background."
    // Setting it explicitly here is the actual fix, not just the nav highlight's own !mobileSheetOpen
    // guard below (kept anyway, as defense-in-depth against the state update not having landed yet).
    // suppressOverlayCloseRef: without this, changing activeView here in the same tap as
    // setMobileSpacesOpen(true) triggered the backstop effect above, which immediately closed the
    // sheet that was just opened. Only set when activeView is actually about to change — Spaces and
    // My Tasks both use 'board', so this call is a no-op between the two, and the backstop effect's
    // own dependency (activeView) never changes either — meaning it would never fire to *consume*
    // the flag, leaving it stuck true and wrongly suppressing some later, unrelated tap's own
    // legitimate close. Reported live as "fra Spaces til My Tasks... kan jeg ikke gå tilbake til
    // Spaces igjen, stuck" — bouncing between the two 'board' screens is exactly the pairing where
    // the flag could never get consumed and cleared normally.
    if (useTaskStore.getState().activeView !== 'board') {
      suppressOverlayCloseRef.current = true;
    }
    setActiveView('board');
    // If there's already a specific List to land on — either because we never actually left the
    // real workspace, or setActiveWorkspaceId just restored one above — skip the picker sheet and
    // go straight to its board content, same "skip the pointless middle screen" check meNavItems'
    // own My Tasks handler below uses. Reported live as
    // "går jeg inn på en liste i Spaces, så til planner og tilbake, så havner jeg i oversikten" —
    // this used to unconditionally reopen the tree even when there was a specific List to return
    // to directly. Read fresh from the store (not a closed-over value) since setActiveWorkspaceId
    // above may have just changed it synchronously in this same call.
    if (useTaskStore.getState().activeListIds.size === 0) {
      setMobileSpacesOpen(true);
    }
  };

  const handleOfficeNavClick = () => {
    // Always resets to the team grid, even if Office was already the active tab — same
    // "click the rail icon to go home" expectation as clicking a nav icon in most apps, not just
    // a tab switch. Without this, clicking Office while already viewing a person's page did
    // nothing (setActiveView('office') is a no-op when already there).
    setActiveView('office');
    setActiveOfficeUserId(null);
    setActiveOfficeRoomId(null);
  };

  // The contexts layout's Office tab. handleOfficeNavClick alone is not enough here: in the old
  // layout Office was a view *within* whatever workspace was already active, but in the new one
  // Office IS the team half, so arriving from Home (the personal workspace) has to switch workspace
  // first — otherwise the Office screen lists the personal workspace's own Spaces, which is both
  // wrong and indistinguishable from Home.
  // Back, in the contexts layout. The old handler opened the Spaces sheet, which is a different
  // navigation system entirely — reported from three separate places ("trykker meg tilbake, da
  // kommer jeg på den gamle spaces-seksjonen"). The way out of a Space is the context it was
  // picked from.
  const backToContext = () => {
    // Came here from Settings, so that is where Back belongs. Checked before anything else, because
    // every other answer here is about contexts and this one is not.
    if (returnToSettingsRef.current) {
      returnToSettingsRef.current = false;
      setSettingsInitialTab('account');
      setSettingsOpen(true);
      setActiveView('board');
      return;
    }
    const toOffice = !currentWorkspace?.isPersonal;
    // A launcher screen is entered with no animation at all — the tile just switches the view — so
    // leaving it with a full push is the two halves of one journey disagreeing. Reported on
    // Connections: "vi ikke har en slide out effekt, men ikke slide inn". The user's call is that a
    // plain cut is right for these, which is the cheaper of the two ways to make them agree.
    const cutBack = DEEP_LAUNCHER_VIEWS.includes(activeView);
    if (!cutBack) {
      setReturningToContext(true);
      startContextPush('back', toOffice ? 'office' : 'home');
    }
    // Deferred for the length of the push, and this is the part the first version got wrong.
    //
    // Going back, <main> is the screen being LEFT: it slides out to the right while the layer
    // behind settles into place. Changing the view in the same batch as starting the push swapped
    // main's contents before it had moved an inch, so what slid away was the destination, and at
    // the end main snapped back showing what the layer already showed — two copies of the same
    // screen, one of them cutting. Reported exactly: "vinduet som var yang meldingsvindu klipper og
    // endrer seg til meldingsseksjonen som allerede ligger bak (en duplikat)".
    //
    // pushBackToSpaces has always done this with its own afterPush; the contexts path skipped it.
    const applyBack = () => {
      setReturningToContext(false);
      if (toOffice) {
        setActiveOfficeUserId(null);
        setActiveOfficeRoomId(null);
        setActiveView('office');
      } else {
        // 'everything' is what Home means — see showingHomeContext.
        setNavigation('everything');
        setActiveView('board');
      }
    };
    if (cutBack) applyBack();
    else window.setTimeout(applyBack, CHAT_PUSH_MS);
  };

  // Opening a conversation from Home or Office.
  //
  // Two wrong versions preceded this one, and the difference is worth keeping. Setting the view and
  // the channel in one commit mounts the conversation already open, so it has nothing to slide over
  // and simply appears — "den klipper bare rett inn". Setting the view a frame earlier fixed the
  // slide but introduced a worse thing: for that one frame the Chat screen paints its own DM list,
  // so the background visibly cut from Home to a different screen behind the incoming panel —
  // "animasjonen er feil på bakgrunnsbildet... det klipper i hvert fall".
  //
  // The conversation is not arriving over the Chat list; it is arriving over the context you were
  // just looking at. So it uses the same forward push a Space does, with both values set in one
  // commit — the whole main area slides, and nothing ever paints an intermediate screen.
  const openConversationFromContext = (channelId: string, origin: 'home' | 'office') => {
    chatOriginRef.current = origin;
    // setChatFromContext is the half the previous attempt was missing, and it is why the screen
    // "blir bare blank" mid-flight: the conversation pane animates itself in from x:100% on mount
    // (see its AnimatePresence below) AND the main area was being pushed at the same time. Two
    // slides over the same 520ms, one of them over an area the other had already moved off screen.
    // Opened from a context there should be exactly one: the same forward push a Space uses.
    setChatFromContext(true);
    setChatContextOrigin(origin);
    startContextPush('forward', origin);
    setActiveChatChannelId(channelId);
    setActiveView('chat');
  };

  // A notification's URL (the in-app banner, or a tapped system notification — InAppBanner's
  // openAppUrl) opened the way the app itself would open that place. On a phone a conversation is
  // reached by the forward push from Home (DMs) or Office (channels); only setting the address skipped
  // it and left the screen half-changed — "du bare havner et random sted". A task opens its modal.
  // Anything else falls back to the plain URL change.
  const openAppUrlRef = useRef<(url: string) => boolean>(() => false);
  useEffect(() => {
    openAppUrlRef.current = (url: string) => {
      const params = new URL(url, window.location.origin).searchParams;
      const chat = params.get('chat');
      if (chat) {
        if (isMobile) {
          openConversationFromContext(chat, useChatStore.getState().dms.some((d) => d.id === chat) ? 'home' : 'office');
        } else {
          setActiveChatChannelId(chat);
          setActiveView('chat');
        }
        return true;
      }
      const modal = params.get('modal');
      if (modal && tasks.some((t) => t.id === modal)) {
        setModalTaskStack([modal]);
        return true;
      }
      return false;
    };
  });
  useEffect(() => {
    const onOpen = (e: Event) => {
      const url = (e as CustomEvent<string>).detail;
      if (typeof url === 'string' && openAppUrlRef.current(url)) e.preventDefault();
    };
    window.addEventListener('siqt-open-app-url', onOpen);
    return () => window.removeEventListener('siqt-open-app-url', onOpen);
  }, []);

  const openOfficeContext = () => {
    if (currentWorkspace?.isPersonal && realSheetWorkspace) {
      setActiveWorkspaceId(realSheetWorkspace.id);
    }
    handleOfficeNavClick();
  };

  // Single source of truth for which view-switching tabs are visible right now — read by both the
  // desktop icon rail and the mobile bottom nav / app-launcher grid, so hiddenNavTabs/
  // hasRealWorkspace are never re-derived (and never drift) between the two surfaces.
  // Lifted out of the My Tasks launcher tile when the new layout was first wired to it. The Home
  // tab has since moved to openHome below — this one deliberately lands *past* Home (last list, or
  // the tree sheet), which is right for a "My Tasks" shortcut and wrong for a context's front
  // door. The launcher tile still uses this.
  const openMyTasks = useCallback(async () => {
        if (!currentUserId) {
          showToast('Signed-out session — try reloading the page.');
          return;
        }
        try {
          // ensurePersonalWorkspace makes a real POST round-trip every time — harmless (the
          // route is an idempotent upsert) but a real, noticeable delay on every tap once the
          // workspace already exists. Skip it once `workspaces` already has one; only fall back
          // to the async ensure-and-create path the very first time (or a stale local list).
          const known = workspaces.find((w) => w.isPersonal)?.id;
          const workspaceId = known ?? (await ensurePersonalWorkspace(currentUserId)).workspaceId;
          // setActiveWorkspaceId itself now restores this workspace's own last-visited Space/List
          // (store-level lastPositionByWorkspaceId, kept current by setNavigation) — replaces the
          // separate React-local `lastPersonalNav` this used to read, which could drift out of
          // sync with the store's own idea of "where was I" and made this "sometimes work,
          // sometimes not" depending on exactly which of two near-duplicate mechanisms had the
          // current answer. Same unified mechanism openMobileSpaces now uses for "Spaces."
          setActiveWorkspaceId(workspaceId);
          // Same fix as openMobileSpaces just above: opening the tree with nothing picked yet
          // used to leave activeView pointed at whatever was active before (Chat, Planner, ...),
          // which is what caused both the nav-tab highlight glitches (another tab reading as
          // active underneath this one) and the popup menu's dimmed backdrop showing the wrong
          // view's content through it. suppressOverlayCloseRef: same race as openMobileSpaces —
          // only set when activeView is actually about to change (see that function's own
          // comment for why bouncing between two 'board' screens — Spaces and My Tasks — must
          // never set this, or the flag gets stuck and wrongly suppresses a later, unrelated tap).
          if (useTaskStore.getState().activeView !== 'board') {
            suppressOverlayCloseRef.current = true;
          }
          setActiveView('board');
          // Only open the tree picker when there's genuinely nothing more specific to land on —
          // same "skip the pointless middle screen" check openMobileSpaces uses for "Spaces."
          if (useTaskStore.getState().activeListIds.size === 0) {
            setMobilePersonalSpacesOpen(true);
          }
        } catch (err) {
          // A failed ensurePersonalWorkspace() previously left this tap looking like it did
          // absolutely nothing — the whole async body just stopped at the rejected await, with
          // nothing surfacing it. Now it's at least visible instead of a silent dead tap.
          showToast(`Couldn't open My Tasks: ${err instanceof Error ? err.message : 'unknown error'}`);
        }
    // eslint-disable-next-line react-hooks/exhaustive-deps
    // showToast is deliberately out of the dependency list: it is declared further down this
    // component, so naming it here is a use-before-declaration at module evaluation even though the
    // callback only runs long afterwards. The reference inside the body is fine for exactly that
    // reason.
  }, [currentUserId, workspaces, ensurePersonalWorkspace, setActiveWorkspaceId, setActiveView]);

  // Home's own entry point, and deliberately NOT openMyTasks.
  //
  // openMyTasks is built to skip the middle screen: it restores the last list you were in, and when
  // there is none it opens the Personal Spaces tree sheet. Both of those land somewhere *past*
  // Home, and HomeContext only renders when neither has happened — so wiring the Home tab to
  // openMyTasks meant the tab could never show the screen it exists for. It looked exactly like the
  // switch doing nothing.
  //
  // setNavigation('everything') is what clears the restored list; it has to run after
  // setActiveWorkspaceId, which restores one as part of switching workspace.
  const openHome = useCallback(async () => {
    if (!currentUserId) {
      showToast('Signed-out session — try reloading the page.');
      return;
    }
    try {
      const known = workspaces.find((w) => w.isPersonal)?.id;
      const workspaceId = known ?? (await ensurePersonalWorkspace(currentUserId)).workspaceId;
      setActiveWorkspaceId(workspaceId);
      setNavigation('everything');
      setMobilePersonalSpacesOpen(false);
      setActiveView('board');
    } catch (err) {
      showToast(`Couldn't open Home: ${err instanceof Error ? err.message : 'unknown error'}`);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
    // showToast: declared below this point — see openMyTasks' own note.
  }, [currentUserId, workspaces, ensurePersonalWorkspace, setActiveWorkspaceId, setNavigation, setActiveView]);

  useEffect(() => {
    if (!coldLaunchHomeRef.current || !useContexts || !isMobile) return;
    if (!currentUserId || workspaces.length === 0) return;
    coldLaunchHomeRef.current = false;
    // Where a cold launch lands, per the Start page setting. Read here rather than at the moment the
    // flag was set, because this is the point where the workspaces it may need actually exist.
    const start = readStartPage();
    if (start === 'planner') {
      setActiveView('calendar');
      return;
    }
    if (start === 'mytasks') {
      setActiveView('mytasks');
      return;
    }
    if (start === 'office' && hasRealWorkspace) {
      openOfficeContext();
      return;
    }
    void openHome();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [useContexts, isMobile, currentUserId, workspaces.length]);

  const visibleNavTabs: NavTab[] = useMemo(() => {
    const tabs: NavTab[] = [];

    // THE NEW LAYOUT, behind the setting. Three named places plus the launcher, instead of five
    // things at one level that do not explain each other.
    //
    // Home and Office deliberately sit next to each other: they are the same shape with different
    // data, and seeing them adjacent is what teaches that. Planner goes last because it is honestly
    // a different kind of thing — a view across both, not a place. The launcher keeps its slot for
    // everything that must exist without deserving a tab (Trash, archive, Docs, settings).
    //
    // Reuses the existing tab ids rather than inventing new ones, so the bottom nav, the launcher
    // grid and the hidden-tabs setting all keep working untouched. 'board' is Home because that is
    // already what My Tasks is: the board over the personal workspace.
    // Mobile only. Desktop keeps the layout it always had — one tree with the workspace switcher
    // above it, which is what the user found clear and what a persistent sidebar makes possible in a
    // way a bottom nav does not. The two surfaces share every destination and differ only in how you
    // reach it; see the `office` filter below for the one thing desktop drops.
    if (useContexts && isMobile) {
      const sheetOpen = mobileSpacesOpen || mobilePersonalSpacesOpen;
      tabs.push({
        id: 'board',
        // "Me", not "Home". Home says "the front page of the app", which is not what this is — it is
        // your own half of it, sitting opposite the company's. The user's call, and it makes the
        // pair read as a pair.
        label: 'Me',
        icon: UserCircle,
        onClick: () => void openHome(),
        active:
          (!!currentWorkspace?.isPersonal && (activeView === 'board' || mobilePersonalSpacesOpen)) ||
          // A DM opened from here is still here — see chatContextOrigin.
          (activeView === 'chat' && chatContextOrigin === 'home'),
        // DMs are yours, so they belong to Home no matter which workspace is active.
        badge: dmUnreadCount,
      });
      if (hasRealWorkspace) {
        tabs.push({
          id: 'office',
          label: 'Office',
          icon: Building2,
          onClick: openOfficeContext,
          active:
            ((activeView === 'office' || (activeView === 'board' && !currentWorkspace?.isPersonal)) && !sheetOpen) ||
            (activeView === 'chat' && chatContextOrigin === 'office'),
          // Channels only. Rooms carry presence, not messages — there is nothing unread about them.
          badge: channelUnreadCount,
        });
        tabs.push({
          id: 'calendar',
          label: 'Planner',
          icon: CalendarIcon,
          onClick: () => setActiveView('calendar'),
          active: activeView === 'calendar' && !sheetOpen,
        });
        // Not bottom-nav tabs — CONTEXT_NAV_TAB_IDS pins only board/office/calendar, so these two
        // fall through to the launcher grid, which is exactly where the user asked for them to
        // stay ("Vi burde fortsatt beholde den menyløsningen vi har som en 4"). Without them the
        // contexts layout has a launcher containing nothing but the Me tiles, and Docs becomes
        // unreachable on mobile altogether.
        tabs.push({
          id: 'docs',
          label: 'Docs',
          icon: FileText,
          onClick: () => setActiveView('docs'),
          active: activeView === 'docs' && !sheetOpen,
        });
      }
      // Beside Docs in the launcher — the other place the company's written knowledge lives. It is
      // also on Office, which is the company's half of the mobile app (see OfficeContext).
      if (!hiddenNavTabs.has('wiki') && hasRealWorkspace && currentWorkspace?.wikiEnabled) {
        tabs.push({
          id: 'wiki',
          label: 'Wiki',
          icon: BookOpen,
          onClick: () => setActiveView('wiki'),
          active: activeView === 'wiki' && !sheetOpen,
        });
      }
      // No Chat tile. Conversations are not a place of their own in this layout — they live inside
      // the context they belong to: your DMs under Home's Messages, the team's channels and rooms
      // under Office's Rooms. A launcher entry called "Chat" is a third door to the same two rooms,
      // and it was the one that had no context attached to it.
      return tabs;
    }

    if (!hiddenNavTabs.has('board') && hasRealWorkspace) {
      tabs.push({
        id: 'board',
        // "Spaces," not "Tasks" — a Space also holds Docs/Folders/Lists, not just tasks (mobile's
        // bottom nav already independently relabels this same tab "Spaces" for the same reason;
        // this brings desktop in line with it, per explicit user feedback: "Docs er ikke tasks").
        label: 'Spaces',
        icon: ListIcon,
        onClick: handleTasksNavClick,
        active: activeView === 'board' && !currentWorkspace?.isPersonal,
      });
    }
    // Opening either mobile tree sheet (Spaces, My Tasks' own Personal Spaces) never changes
    // activeView by itself — only actually picking a Space/List/Doc inside one does (same fact
    // `board`'s own active check already accounts for via !currentWorkspace?.isPersonal, and My
    // Tasks' own via `|| mobilePersonalSpacesOpen`). Every *other* tab here was still just a bare
    // `activeView === X` with no equivalent exclusion, so whichever tab was active before opening
    // one of these sheets kept reading as active underneath it — reported live as Chat or Planner
    // staying/turning blue (with no sliding pill, since two tabs simultaneously claiming the same
    // shared `layoutId="mobileNavPill"` is undefined behavior) while genuinely looking at Spaces or
    // My Tasks. Same fix applied uniformly: nothing else can read as active while either sheet is
    // covering the screen.
    const mobileSheetOpen = mobileSpacesOpen || mobilePersonalSpacesOpen;
    if (!hiddenNavTabs.has('calendar') && hasRealWorkspace) {
      tabs.push({
        id: 'calendar',
        label: 'Planner',
        icon: CalendarIcon,
        onClick: () => setActiveView('calendar'),
        active: activeView === 'calendar' && !mobileSheetOpen,
      });
    }
    if (!hiddenNavTabs.has('docs') && hasRealWorkspace) {
      tabs.push({
        id: 'docs',
        label: 'Docs',
        icon: FileText,
        onClick: () => setActiveView('docs'),
        active: activeView === 'docs' && !mobileSheetOpen,
      });
    }
    // The workspace's Wiki, its own rail entry right under Docs: somewhere everyone in the company
    // knows to look, not a page buried inside a Space. The user's request.
    if (!hiddenNavTabs.has('wiki') && hasRealWorkspace && currentWorkspace?.wikiEnabled) {
      tabs.push({
        id: 'wiki',
        label: 'Wiki',
        icon: BookOpen,
        onClick: () => setActiveView('wiki'),
        active: activeView === 'wiki' && !mobileSheetOpen,
      });
    }
    // No Office entry. Desktop dropped it by decision — the workspace switcher covers changing
    // workspace, the invite button beside it covers adding people, Rooms live in the Chat sidebar
    // and members live in workspace settings. Mobile has its own Office tab, built above. The VIEW
    // still exists and is still reached by picking a Room.
    if (!hiddenNavTabs.has('chat')) {
      tabs.push({
        id: 'chat',
        label: 'Chat',
        icon: MessageSquare,
        onClick: () => setActiveView('chat'),
        active: activeView === 'chat' && !mobileSheetOpen,
        badge: chatUnreadCount,
      });
    }
    return tabs;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [hiddenNavTabs, hasRealWorkspace, activeView, currentWorkspace, workspaces, chatUnreadCount, dmUnreadCount, channelUnreadCount, mobileSpacesOpen, mobilePersonalSpacesOpen, useContexts, openHome, isMobile, chatContextOrigin]);

  // The desktop sidebar's "Me zone" (My tasks/My assigned tasks/Network/Profile) has no mobile
  // equivalent — it's inside the same hidden-below-md <aside> as the Spaces/Lists tree, and unlike
  // that tree it isn't reachable through any other mobile surface either. Surfaced as its own
  // small tile group in the mobile app-launcher grid instead — same MenuTile shape as
  // visibleNavTabs, just not gated by hiddenNavTabs (none of these are hideable rail tabs).
  const meNavItems: MenuTile[] = useMemo(
    () => [
      {
        id: 'my-tasks',
        label: 'My Tasks',
        icon: ListChecks,
        onClick: openMyTasks,
        // Deliberately 'board' only, not 'docs' too — 'docs' can't be attributed to My Tasks
        // specifically, since the standalone Docs tab shares that same activeView value regardless
        // of which workspace happens to be active.
        // `|| mobilePersonalSpacesOpen`: opening the tree itself doesn't set activeView to 'board'
        // (only actually picking something in it does — same reason the primary Spaces tab's own
        // `active` needed `|| spacesOpen`), so without this the pinned button read as "not active"
        // — no blue highlight, and the very next tap tried to navigate again instead of opening the
        // switcher grid — the whole time you were legitimately looking at My Tasks's own screen.
        active: !!currentWorkspace?.isPersonal && (activeView === 'board' || mobilePersonalSpacesOpen),
      },
      {
        id: 'mytasks',
        label: 'Assigned',
        icon: ClipboardCheck,
        onClick: () => setActiveView('mytasks'),
        active: activeView === 'mytasks',
      },
      {
        // Chat (the bottom-nav tab) already covers channels and DMs — this entry point's only
        // real job is Connections (find people, connect link, requests).
        id: 'directMessages',
        label: 'Connections',
        icon: Users,
        onClick: () => setActiveView('directMessages'),
        active: activeView === 'directMessages',
        // Pending incoming connection requests — same badge convention as the Chat unread count
        // and the workspace-invite badge on the switcher. Without this, the only way to discover
        // someone had requested you was to open this page on a hunch.
        badge: connectionRequestsIncoming.length,
      },
      {
        id: 'profile',
        label: 'Profile',
        icon: UserCircle,
        onClick: () => setActiveView('profile'),
        active: activeView === 'profile',
      },
    ]
      // In the contexts layout Home IS this tile — same workspace, same view, and its `active`
      // condition is word for word the Home tab's. Keeping both meant Home and My Tasks lit up
      // together every time, which is what was reported. Home wins: it is the one with a slot in
      // the bar. My Tasks stays in the classic layout untouched.
      // Profile goes too, for the same reason: your avatar in the header opens Settings on You, and
      // Edit profile is right there. A tile that is a slower way to the same screen is clutter in a
      // menu whose whole job is to be short.
      .filter((tile) => !(useContexts && (tile.id === 'my-tasks' || tile.id === 'profile'))),
    [currentUserId, currentWorkspace, activeView, workspaces, mobilePersonalSpacesOpen, connectionRequestsIncoming, ensurePersonalWorkspace, setActiveWorkspaceId, setActiveView, useContexts]
  );

  // Everything not already pinned to the bottom nav's 3 fixed slots — shared between
  // MobileBottomNav (to resolve the dynamic 4th slot's icon/label/onClick) and AppLauncherGrid (to
  // render + highlight it), so both surfaces read the exact same "what's pinnable" list.
  const mobileGridTabs = useMemo(
    () => {
      const pinned = CONTEXT_NAV_TAB_IDS;
      return visibleNavTabs.filter((tab) => !pinned.includes(tab.id));
    },
    [visibleNavTabs]
  );
  const pinnableMobileTiles: MenuTile[] = useMemo(() => [...mobileGridTabs, ...meNavItems], [mobileGridTabs, meNavItems]);
  // No `?? pinnableMobileTiles[0]` fallback any more — that silently pinned whatever happened to
  // be first in this array-order-dependent list (meNavItems' own first entry is "My Tasks")
  // before the user had ever actually picked anything. MobileBottomNav.tsx's handlePinnedTap
  // treats a *real* pinned tile as a navigate-there shortcut whenever you're not already on it —
  // meaning the very first tap on the dynamic 4th slot, before any deliberate pin exists, could
  // silently jump straight to My Tasks instead of opening the picker grid the user actually
  // expected, landing on its own empty SpaceHome card if nothing was remembered there yet.
  // Reported live as "jeg trykker på popup-menyen, og får 'My task'-kortet i bakgrunnen" — it
  // wasn't the menu showing the wrong thing behind it, the tap never opened the menu at all.
  // `pinnedTile` already renders correctly as `null` (MobileBottomNav's own `PinnedIcon = pinnedTile
  // ?.icon ?? MenuIcon`, a generic hamburger) and behaves correctly as `null` (handlePinnedTap's
  // `pinnedTile && ...` check falls through to opening the menu), so there's no need for an
  // implicit default here at all — only an explicit pick (persisted via pinnedMenuTileId) should
  // ever turn the 4th slot into a shortcut.
  const pinnedMobileTile: MenuTile | null = pinnableMobileTiles.find((t) => t.id === pinnedMenuTileId) ?? null;

  // Owner or Admin of the current workspace — gates role management, member role changes, and
  // the "make private" control on Space/Folder/List/Task (server re-checks this independently on
  // every mutating route, this is only for what the UI offers to click).
  const canManageCurrentWorkspace = useMemo(() => {
    const myRole = currentWorkspace?.members.find((m) => m.id === currentUserId)?.workspaceRole;
    return myRole === 'owner' || myRole === 'admin';
  }, [currentWorkspace, currentUserId]);

  // Which workspace the Settings panel's Workspace half configures.
  //
  // NOT currentWorkspace: opening Settings from Home means the personal workspace is active, and the
  // Workspace half then said "this is your personal workspace, there is nothing to manage here" —
  // correct about the workspace it was handed, and useless as an answer to "show me my workspace
  // settings". Reported as the toggle working from Office and not from Home. Same fallback to the
  // last real workspace that Spaces and Office already use, so all three agree on what "the
  // workspace" means when you are standing somewhere personal.
  const settingsWorkspace = realSheetWorkspace ?? currentWorkspace;
  const canManageSettingsWorkspace = useMemo(() => {
    const myRole = settingsWorkspace?.members.find((m) => m.id === currentUserId)?.workspaceRole;
    return myRole === 'owner' || myRole === 'admin';
  }, [settingsWorkspace, currentUserId]);

  useEffect(() => {
    setMentionJumpHandler(jumpToMention);
    return () => setMentionJumpHandler(null);
    // eslint-disable-next-line react-hooks/exhaustive-deps
    // Re-registered every render on purpose, same reasoning as the native Back handler: the closure
    // reads a dozen pieces of state and a stale one would navigate to the wrong place.
  });

  const currentSpace = useMemo(() => {
    if (activeSpaceId === 'everything') return null;
    for (const ws of workspaces) {
      const found = ws.spaces.find((s) => s.id === activeSpaceId);
      if (found) return found;
    }
    return null;
  }, [workspaces, activeSpaceId]);

  // Archive mode always wants the flat task table (to browse every archived task in the Space),
  // even with no List selected — SpaceHome has no concept of "archived", so it must yield to the
  // table here or the Archive toggle silently does nothing while on a Space's home page.
  const showingSpaceHome = activeView === 'board' && !!currentSpace && activeListIds.size === 0 && !showArchived;

  // Is the contexts layout's Home screen the thing currently on screen?
  //
  // Keyed on activeSpaceId, NOT on activeListIds. The first version used
  // `activeListIds.size === 0`, and picking a Space from Home sets a Space but no lists — so the
  // condition stayed true and Home re-rendered itself. Reported as "trykker på Personal, får samme
  // vindu som slider inn, kommer meg ikke videre". 'everything' is the store's own word for "no
  // Space chosen", which is exactly what Home means.
  //
  // Derived once rather than repeated inline, because two copies of this condition that drift apart
  // is how the board toolbar ends up rendering over a screen that has no board.
  const showingHomeContext =
    useContexts &&
    isMobile &&
    activeView === 'board' &&
    !!currentWorkspace?.isPersonal &&
    activeSpaceId === 'everything' &&
    !mobilePersonalSpacesOpen;

  // The conversations on Home's Messages tab get their messages fetched while the tab is open (a peek:
  // unread counts are left alone), so the first one opened slides in with its messages already there.
  // Measured on the phone, the first open was the one that stuttered: its messages arrived in the
  // middle of the slide — the one fetch the slide cannot wait for, since they are what it brings in —
  // and the whole history was laid out for the first time as it moved (2026-10-19).
  const prefetchedDmIdsRef = useRef<Set<string>>(new Set());
  useEffect(() => {
    if (!showingHomeContext || homeTab !== 'messages') return;
    const timer = window.setTimeout(() => {
      const { fetchMessages, loadedChannelIds, dms } = useChatStore.getState();
      for (const d of dms.slice(0, 8)) {
        if (prefetchedDmIdsRef.current.has(d.id) || loadedChannelIds.includes(d.id)) continue;
        prefetchedDmIdsRef.current.add(d.id);
        void fetchMessages(d.id, { peek: true });
      }
    }, 350);
    return () => window.clearTimeout(timer);
  }, [showingHomeContext, homeTab]);

  // The open List's own statuses when exactly one List is open and it has its own, else the Space's.
  const openListOwnStatuses =
    activeListIds.size === 1 ? currentSpace?.lists.find((l) => activeListIds.has(l.id))?.statuses : undefined;
  const statuses: StatusDef[] = openListOwnStatuses?.length
    ? openListOwnStatuses
    : currentSpace?.statuses?.length
      ? currentSpace.statuses
      : DEFAULT_STATUSES;
  // The Space the Edit statuses window edits (see statusMenuSpaceId).
  const statusSpace =
    (statusMenuSpaceId ? workspaces.flatMap((w) => w.spaces).find((sp) => sp.id === statusMenuSpaceId) : undefined) ?? currentSpace;
  // Space-wide fields (listId: null — every field created before per-List scoping existed) always
  // show; a List-scoped field only shows on the List(s) it was actually created on.
  const customFields: CustomFieldDef[] = (currentSpace?.customFields || []).filter(
    (f) => f.listId === null || activeListIds.has(f.listId)
  );

  const availableColumns: ColumnDef[] = useMemo(
    () => [
      { key: 'status', label: 'Status', kind: 'status' },
      { key: 'assignee', label: 'Assignee', kind: 'assignee' },
      { key: 'startDate', label: 'Start date', kind: 'startDate' },
      { key: 'dueDate', label: 'Due date', kind: 'dueDate' },
      ...customFields.map((f) => ({ key: f.id, label: f.name, kind: 'custom' as const, field: f })),
    ],
    [customFields]
  );

  const activeColumns = visibleColumns
    .map((key) => availableColumns.find((c) => c.key === key))
    .filter((c): c is ColumnDef => !!c);

  const resizeColumn = (key: string, deltaPx: number) => {
    setColumnWidths((widths) => {
      const isName = key === 'name';
      const { min, max } = isName ? NAME_WIDTH_RANGE : COLUMN_WIDTH_RANGE;
      const current = widths[key] ?? (isName ? DEFAULT_COLUMN_WIDTHS.name : 110);
      const next = Math.min(max, Math.max(min, current + deltaPx));
      if (next === current) return widths;
      return { ...widths, [key]: next };
    });
  };

  const resetColumnWidth = (key: string) => {
    setColumnWidths((widths) => {
      const next = { ...widths };
      if (key === 'name') next.name = DEFAULT_COLUMN_WIDTHS.name;
      else delete next[key];
      return next;
    });
  };

  // Select box, then the name column — which now also holds the expand arrow and the done circle (they
  // move with a subtask's indent; TaskRow). The circle had a 28px column of its own before; the name
  // column takes it over, so the table is exactly as wide as it was.
  const rowGridTemplate = `20px ${(columnWidths.name ?? DEFAULT_COLUMN_WIDTHS.name) + 28}px ${activeColumns
    .map((c) => `${columnWidths[c.key] ?? 110}px`)
    .join(' ')} 32px`;

  const tableMinWidth =
    20 +
    28 +
    (columnWidths.name ?? DEFAULT_COLUMN_WIDTHS.name) +
    activeColumns.reduce((sum, c) => sum + (columnWidths[c.key] ?? 110), 0) +
    32;

  const statusColor = (name: string) => statuses.find((s) => s.name === name)?.color || '#94a3b8';

  // Every List id reachable in the active workspace, used to scope the "All Tasks" view below.
  const currentWorkspaceListIds = useMemo(() => {
    const ids = new Set<string>();
    for (const space of currentWorkspace?.spaces ?? []) {
      for (const id of collectListIdsUnder(space, null)) ids.add(id);
    }
    return ids;
  }, [currentWorkspace]);

  // Everything in an archived Space counts as archived, whatever its own flag says. There is one
  // archive in the app (the "Archive" toggle), not one for tasks and another for Spaces: in archive
  // mode an archived Space's work shows like any other archived work, and outside it none of it does
  // (outside it the server does not send archived Spaces at all — lib/archivedSpaces.ts).
  const archivedSpaceListIds = useMemo(
    () => new Set(workspaces.flatMap((w) => w.spaces.filter((sp) => sp.archived).flatMap((sp) => sp.lists.map((l) => l.id)))),
    [workspaces]
  );
  const isArchivedTask = (task: { archived?: boolean | null; listId: string }) => !!task.archived || archivedSpaceListIds.has(task.listId);

  const filteredTasks = useMemo(() => {
    let result = tasks.filter((task) => {
      if (modalTaskStack.length > 0) return false;
      if (task.parentId !== null) return false;
      if (isArchivedTask(task) !== showArchived) return false;

      // Scoped to the current workspace, not literally every task in the store. `tasks` holds
      // everything visible to this person across EVERY workspace they belong to (GET /api/tasks is
      // membership-wide by design, so the Planner and My Tasks can read across workspaces), so an
      // unscoped `return true` here showed one workspace's tasks while sitting in another — under a
      // heading that explicitly reads "All Tasks – <workspace name>".
      //
      // Found via a colleague who saw an empty Spaces tree but a full task list: she owns a second,
      // empty workspace that happens to share the first one's name, landed in it, and "All Tasks"
      // cheerfully showed the other workspace's contents. The identical names made it look like one
      // workspace behaving inconsistently rather than two workspaces being confused for each other.
      if (activeSpaceId === 'everything') return currentWorkspaceListIds.has(task.listId);
      if (activeListIds.size > 0) return activeListIds.has(task.listId);
      // Space selected but no List active: normally SpaceHome renders instead of a flat table,
      // so this table is never seen — except in Archive mode, which has no SpaceHome equivalent
      // and needs to show every archived task across the whole Space, not just one List's worth.
      if (showArchived && currentSpace) return collectListIdsUnder(currentSpace, null).includes(task.listId);
      return false;
    });

    // Manual order is the default view; picking a sort overrides it until it is set back to
    // "none" — the behaviour the user chose when this was raised, and the one ClickUp/Notion use.
    // createdAt stays the tie-breaker, so a List nobody has ever dragged in looks exactly as it
    // did before this feature existed (every task's order is 0 until something is actually moved).
    if (sortBy === 'none') {
      // createdAt ASCENDING as the tie-break, so the oldest sits at the top and anything new lands
      // at the bottom — which is where you were looking when you typed it. It used to be
      // descending (newest first), which is why a task typed into the row at the bottom appeared
      // at the top instead. Tasks created from now on also carry a real `order` putting them last;
      // this makes the same true for everything created before that existed, which is all tied at 0.
      // `?? 0`, not a bare subtraction. A missing `order` makes this comparator return NaN, and a
      // NaN comparator does not put one row in the wrong place — it makes the sort's whole result
      // unspecified. Every task now carries an order from the moment it is created (see
      // optimisticCreateTask), so this should never fire; it is here because the failure mode is
      // "the entire list is in a random order" and the cost of preventing it is four characters.
      result = [...result].sort(
        (a, b) => (a.order ?? 0) - (b.order ?? 0) || new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime()
      );
    }
    if (sortBy !== 'none') {
      result.sort((a: any, b: any) => {
        const key = sortBy === 'dueDate' ? 'dueDate' : sortBy === 'startDate' ? 'startDate' : 'title';
        let valA = a[key];
        let valB = b[key];
        if (!valA) return 1;
        if (!valB) return -1;
        if (valA < valB) return sortOrder === 'asc' ? -1 : 1;
        if (valA > valB) return sortOrder === 'asc' ? 1 : -1;
        return 0;
      });
    }

    return result;
    // eslint-disable-next-line react-hooks/exhaustive-deps -- isArchivedTask reads archivedSpaceListIds, listed
  }, [tasks, activeSpaceId, activeListIds, modalTaskStack, sortBy, sortOrder, showArchived, currentWorkspaceListIds, currentSpace, archivedSpaceListIds]);

  // The List view's rows: the page of top-level tasks, each followed by its subtasks when folded out
  // — recursively, so a subtask's own subtasks fold out under it. Subtasks in the same archive state
  // as the view, in their own order, as the task modal lists them.
  const subtasksByParent = useMemo(() => {
    const map = new Map<string, Task[]>();
    for (const t of tasks) {
      if (!t.parentId || isArchivedTask(t) !== showArchived) continue;
      const arr = map.get(t.parentId);
      if (arr) arr.push(t);
      else map.set(t.parentId, [t]);
    }
    for (const arr of map.values()) {
      arr.sort((a, b) => (a.order ?? 0) - (b.order ?? 0) || new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime());
    }
    return map;
    // eslint-disable-next-line react-hooks/exhaustive-deps -- isArchivedTask reads archivedSpaceListIds, listed
  }, [tasks, showArchived, archivedSpaceListIds]);
  const listRows = useMemo(() => {
    const rows: { task: Task; depth: number; subtaskCount: number }[] = [];
    const add = (task: Task, depth: number) => {
      const children = subtasksByParent.get(task.id) ?? [];
      rows.push({ task, depth, subtaskCount: children.length });
      // Depth-capped as a guard against a parent cycle in bad data, not as a product limit.
      if (!isMobile && depth < 12 && expandedTaskIds.has(task.id)) for (const c of children) add(c, depth + 1);
    };
    // While a List is sliding in on a phone, only the cards that fit on the screen are built; the rest
    // follow once it has arrived. Building all of a page of cards in the slide's first frames is what
    // made the first List after launch hitch — measured on the device as two frames of 60ms and 50ms
    // a tenth of a second in, with no single script to blame, just a lot of first-time rendering.
    const limit = isMobile && boardPushing ? Math.min(visibleTaskCount, 8) : visibleTaskCount;
    for (const t of filteredTasks.slice(0, limit)) add(t, 0);
    return rows;
  }, [filteredTasks, visibleTaskCount, subtasksByParent, expandedTaskIds, isMobile, boardPushing]);


  // One row of the List view.
  const renderListRow = (task: Task, depth: number, subtaskCount: number, animateEntrance: boolean) => (
    <TaskRow
      key={task._localId || task.id}
      task={task}
      materialize={materializeTaskId === task.id}
      depth={depth}
      subtaskCount={subtaskCount}
      expanded={expandedTaskIds.has(task.id)}
      onToggleExpand={isMobile ? undefined : () => toggleTaskExpanded(task.id)}
      navScope={navScope}
      dropIndicator={taskDropIndicator?.targetId === task.id ? taskDropIndicator.position : null}
      nestTarget={taskNestTargetId === task.id}
      landingFrom={landingTask?.id === task.id ? landingTask.from : null}
      dropping={!!landingTask}
      onOpen={() => setModalTaskStack([task.id])}
      columns={activeColumns}
      gridTemplate={rowGridTemplate}
      statuses={statuses}
      selectable={!isMobile || selectionMode}
      isSelected={selectedIds.has(task.id)}
      onToggleSelect={(e) => toggleSelect(task.id, e.shiftKey)}
      onContextMenu={openTaskMenu}
      autoFocusRename={renamingTaskId === task.id}
      onRenameHandled={() => setRenamingTaskId(null)}
      animateEntrance={animateEntrance}
    />
  );

  // A task's subtasks, folded out: the box rolls down and uncovers them as it goes, and rolls back up
  // when folded — "kan den heller rulle ned og reveale etter hvert som den ruller ned". They used to
  // come in as separate rows each fading and sliding, and leave shrinking and blurring. The slot itself
  // stays while its task is in the list (an empty div when folded), so it is the box inside that comes
  // and goes, in its own AnimatePresence, in the normal flow — the rows below follow it smoothly.
  // Nested subtasks fold out the same way, one slot inside another.
  const renderSubtaskSlot = (parent: Task, depth: number): React.ReactNode => {
    const children = subtasksByParent.get(parent.id) ?? [];
    const open = !isMobile && depth < 12 && expandedTaskIds.has(parent.id) && children.length > 0;
    return (
      // border-0: the list's divide-y would give this slot a line of its own even when folded.
      <div key={`subs-${parent._localId || parent.id}`} className="border-0">
        <AnimatePresence initial={false}>
          {open && (
            <motion.div
              key="reveal"
              initial={{ height: 0 }}
              animate={{ height: 'auto' }}
              exit={{ height: 0 }}
              transition={{ duration: Math.min(0.42, 0.18 + children.length * 0.03), ease: [0.22, 0.8, 0.3, 1] }}
              style={{ overflow: 'hidden' }}
              // Lines between the subtasks; under the last one for a top-level task (its own row
              // already has the line above), above them for nested ones (their row has none).
              className={`divide-y divide-neutral-800/50 ${depth === 1 ? 'border-b' : 'border-t'} border-neutral-800/50`}
            >
              {children.map((c) => {
                const grandchildren = subtasksByParent.get(c.id)?.length ?? 0;
                return (
                  <div key={c._localId || c.id}>
                    {renderListRow(c, depth, grandchildren, false)}
                    {grandchildren > 0 && renderSubtaskSlot(c, depth + 1)}
                  </div>
                );
              })}
            </motion.div>
          )}
        </AnimatePresence>
      </div>
    );
  };

  // Scoped to whatever's currently visible/filtered in the board (filteredTasks), not the whole
  // workspace — the "Clear overdue" toolbar button below only ever touches what's on screen, so
  // its effect is predictable. `dueDateColor` (same util driving the date badges' red state) is
  // the single source of truth for "overdue," so this and the visible badges never disagree.
  const overdueTasksInView = useMemo(
    () => filteredTasks.filter((t) => dueDateColor(t.dueDate) === 'red'),
    [filteredTasks]
  );

  // Calendar has its own independent multi-select filter (which Spaces/Lists are visible),
  // separate from the Tasks tab's single-selection navigation.
  // Whether each List's tasks show in the Planner when they have not said (lib/taskDates.ts).
  const plannerDefaultByList = useMemo(() => plannerDefaults(workspaces), [workspaces]);
  const plannerDateFieldsByList = useMemo(() => dateFieldsByList(workspaces, 'showInPlanner'), [workspaces]);
  const calendarFilteredTasks = useMemo(
    () =>
      tasks
        .filter(
          (task) =>
            isArchivedTask(task) === showArchived &&
            calendarVisibleListIds.has(task.listId) &&
            // Kept out by its own Planner switch, or by its List's or Space's default. A subtask
            // only when switched on for itself (isTaskInPlanner).
            isTaskInPlanner(task, plannerDefaultByList)
        )
        // A subtask's bar says what it belongs to — "Innspilling" alone says nothing in a month view.
        .map((task) => {
          if (!task.parentId) return task;
          const parent = tasks.find((t) => t.id === task.parentId);
          return parent ? { ...task, title: `${task.title} · ${parent.title}` } : task;
        }),
    // eslint-disable-next-line react-hooks/exhaustive-deps -- isArchivedTask reads archivedSpaceListIds, listed
    [tasks, calendarVisibleListIds, showArchived, archivedSpaceListIds, plannerDefaultByList]
  );
  // Plus a one-day item for each custom date shown in the Planner ("Edit field" → Show in Planner),
  // named "Task · Field"; CalendarView moves the field's value when one is dragged.
  const calendarTasksWithDates = useMemo(
    () => [...calendarFilteredTasks, ...plannerMarkers(calendarFilteredTasks, plannerDateFieldsByList)],
    [calendarFilteredTasks, plannerDateFieldsByList]
  );

  // The Planner reads across every workspace you are in (tasks and events are membership-wide), so
  // its filter has to as well: "når jeg bytter mellom 2 workspaces, ser jeg akkurat det samme … burde
  // jeg også ha muligheten til å filtrere mellom de ulike workspacene". A workspace shows while any of
  // its Lists does; one without Lists by its own switch.
  const workspaceListIds = (ws: HierarchyWorkspace) => ws.spaces.flatMap((sp) => sp.lists.map((l) => l.id));
  const calendarWorkspaceVisible = (ws: HierarchyWorkspace) => {
    const ids = workspaceListIds(ws);
    return ids.length ? ids.some((id) => calendarVisibleListIds.has(id)) : !calendarHiddenWorkspaceIds.has(ws.id);
  };
  const toggleCalendarWorkspace = (ws: HierarchyWorkspace) => {
    const ids = workspaceListIds(ws);
    const on = calendarWorkspaceVisible(ws);
    setCalendarVisibleListIds((prev) => {
      const next = new Set(prev);
      ids.forEach((id) => (on ? next.delete(id) : next.add(id)));
      return next;
    });
    setCalendarHiddenWorkspaceIds((prev) => {
      const next = new Set(prev);
      if (on) next.add(ws.id);
      else next.delete(ws.id);
      return next;
    });
  };
  // Events follow the same filter: hidden with their workspace, and with their Space when every List
  // in it is hidden. An event with no Space belongs to the workspace as a whole.
  const calendarFilteredEvents = events.filter((e) => {
    const ws = workspaces.find((w) => w.id === e.workspaceId);
    if (!ws) return true;
    if (!calendarWorkspaceVisible(ws)) return false;
    const space = e.spaceId ? ws.spaces.find((sp) => sp.id === e.spaceId) : undefined;
    if (!space || space.lists.length === 0) return true;
    return space.lists.some((l) => calendarVisibleListIds.has(l.id));
  });

  // Repeating events laid out as their occurrences (lib/recurrence.ts) for a window around the day the
  // Planner is on — wide enough for a month grid either side of it, so moving a little does not
  // leave occurrences missing until the next render.
  const plannerFocus = useTaskStore((s) => s.calendarFocusDate);
  const calendarEventsWithRepeats = (() => {
    const focus = new Date(plannerFocus);
    return expandOccurrences(
      calendarFilteredEvents,
      new Date(focus.getFullYear(), focus.getMonth(), focus.getDate() - 50),
      new Date(focus.getFullYear(), focus.getMonth(), focus.getDate() + 80)
    );
  })();

  const toggleCalendarList = (listId: string) => {
    setCalendarVisibleListIds((prev) => {
      const next = new Set(prev);
      if (next.has(listId)) next.delete(listId);
      else next.add(listId);
      return next;
    });
  };

  const toggleCalendarSpace = (space: HierarchySpace) => {
    const ids = collectListIdsUnder(space, null);
    const allOn = ids.length > 0 && ids.every((id) => calendarVisibleListIds.has(id));
    setCalendarVisibleListIds((prev) => {
      const next = new Set(prev);
      ids.forEach((id) => (allOn ? next.delete(id) : next.add(id)));
      return next;
    });
  };

  const toggleCalendarFolder = (space: HierarchySpace, folderId: string) => {
    const ids = collectListIdsUnder(space, folderId);
    const allOn = ids.length > 0 && ids.every((id) => calendarVisibleListIds.has(id));
    setCalendarVisibleListIds((prev) => {
      const next = new Set(prev);
      ids.forEach((id) => (allOn ? next.delete(id) : next.add(id)));
      return next;
    });
  };

  // Clicking a header cycles ascending -> descending -> manual, rather than toggling between two
  // directions forever. Without the third step there is no way back to the order you arranged by
  // hand except by knowing that dragging returns you to it, and a sort you cannot leave is a trap.
  const applySort = (by: 'none' | 'dueDate' | 'startDate' | 'name', order: 'asc' | 'desc') => {
    setSortBy(by);
    setSortOrder(order);
    // Saved on the List, like the columns and their widths — a chosen sort is part of the layout,
    // and it was the one piece still living in nothing but component state, so it reset on every
    // load. Reported as exactly that: "nå sorterer jeg basert på navn, men rekkefølgen huskes ikke
    // om jeg refresher".
    if (soleActiveList) void setListSort(soleActiveList.spaceId, soleActiveList.list.id, by, order);
  };

  const toggleSort = (field: 'dueDate' | 'startDate' | 'name') => {
    if (sortBy !== field) applySort(field, 'asc');
    else if (sortOrder === 'asc') applySort(field, 'desc');
    else applySort('none', 'asc');
  };

  const SortIcon = ({ field }: { field: 'dueDate' | 'startDate' | 'name' }) =>
    sortBy === field ? (
      <span className="text-blue-400 inline-flex" title={sortOrder === 'asc' ? 'Ascending — click for descending' : 'Descending — click for manual order'}>
        {sortOrder === 'asc' ? <ChevronUp className="w-3 h-3" /> : <ChevronDown className="w-3 h-3" />}
      </span>
    ) : null;

  // Every write to the visible column set goes through here, so there is exactly one place that
  // knows the choice is saved. It was previously plain component state with no persistence at all —
  // not even localStorage — so it reset to the default four on every load, and the custom fields
  // switched on for a List were gone again the next time it was opened. Reported after an app
  // reinstall, which is when it is most obvious, but it was true of every refresh.
  //
  // Saved only when exactly ONE List is on screen, because that is the only case with a List to
  // save it against. "All tasks" and a multi-List selection are aggregates: the columns shown there
  // stay for the session and are not written anywhere, rather than being written to whichever List
  // happened to be first.
  const applyVisibleColumns = (update: (cols: string[]) => string[]) => {
    setVisibleColumns((cols) => {
      const next = update(cols);
      if (next !== cols && soleActiveList) {
        void setListVisibleColumns(soleActiveList.spaceId, soleActiveList.list.id, next);
      }
      return next;
    });
  };

  const toggleColumn = (key: string) => {
    applyVisibleColumns((cols) => (cols.includes(key) ? cols.filter((c) => c !== key) : [...cols, key]));
  };

  const reorderColumn = (fromKey: string, toKey: string) => {
    applyVisibleColumns((cols) => {
      const from = cols.indexOf(fromKey);
      const to = cols.indexOf(toKey);
      if (from === -1 || to === -1 || from === to) return cols;
      const next = [...cols];
      next.splice(from, 1);
      next.splice(to, 0, fromKey);
      return next;
    });
  };

  const columnSensors = useSensors(useSensor(PointerSensor, { activationConstraint: { distance: 5 } }));
  const handleColumnDragEnd = (event: DragEndEvent) => {
    const { active, over } = event;
    if (!over || active.id === over.id) return;
    reorderColumn(active.id as string, over.id as string);
  };

  const handleAddField = () => {
    if (!newFieldName.trim() || !currentSpace) return;
    // Scoped to the single active List; with multi-select or no List selected (Everything/Space
    // home), there's no one List to own it, so it lands Space-wide — same as every field created
    // before per-List scoping existed.
    const listId = activeListIds.size === 1 ? [...activeListIds][0] : null;
    createCustomField(
      currentSpace.id,
      newFieldName,
      newFieldType,
      newFieldType === 'dropdown' ? [{ label: 'Option 1', color: FIELD_COLOR_CHOICES[0] }] : [],
      undefined,
      listId
    );
    setNewFieldName('');
    setNewFieldOpen(false);
  };

  const handleDeleteField = (fieldId: string, fieldName: string) => {
    setFieldToDelete({ id: fieldId, name: fieldName });
  };

  // The List a task added from the list's own "+ Add Task" row goes into: the List on screen, or the
  // first one there is.
  const quickAddTarget = (): { listId: string; spaceId: string } | null => {
    let targetListId: string | null = [...activeListIds][0] ?? null;
    let targetSpaceId = activeSpaceId === 'everything' ? '' : activeSpaceId;
    if (!targetListId && currentSpace && currentSpace.lists.length > 0) {
      targetListId = currentSpace.lists[0].id;
    } else if (!targetListId && currentWorkspace?.spaces[0]?.lists[0]) {
      targetListId = currentWorkspace.spaces[0].lists[0].id;
      targetSpaceId = currentWorkspace.spaces[0].id;
    }
    return targetListId ? { listId: targetListId, spaceId: targetSpaceId } : null;
  };

  // Creates a task in that List and returns its id — chosen here, so the new card can be found and
  // given its entrance the moment it renders. Dates go with the create; assignees follow once the
  // server has the task, as on the phone (createTaskFromSheet below).
  const quickAddTask = (title: string, extras?: QuickAddExtras): string | null => {
    const target = quickAddTarget();
    if (!target) {
      alert('Select a list in the sidebar first.');
      return null;
    }
    const id = crypto.randomUUID();
    setSortBy('none');
    void optimisticCreateTask(title, target.listId, target.spaceId, null, extras?.startDate ?? null, extras?.dueDate ?? null, id).then(() => {
      if (extras?.assigneeIds.length) optimisticSetAssignees(id, extras.assigneeIds);
      if (extras && extras.showInPlanner !== null) useTaskStore.getState().optimisticSetShowInPlanner(id, extras.showInPlanner);
    });
    setMaterializeTaskId(id);
    // New tasks go to the end; make sure the end is on the page, or the card would arrive unseen.
    setVisibleTaskCount((n) => Math.max(n, filteredTasks.length + 1));
    return id;
  };

  // The phone's "Add Task" card. The task appears at once (optimistic, with its id chosen here so it
  // can materialise), then assignees and a description follow as soon as the server has the task —
  // they are separate writes, and a write to a task the server has not created yet would miss.
  const createTaskFromSheet = async (t: NewTaskInput) => {
    const id = crypto.randomUUID();
    setSortBy('none');
    setMaterializeTaskId(id);
    setVisibleTaskCount((n) => Math.max(n, filteredTasks.length + 1));
    await optimisticCreateTask(t.title, t.listId, t.spaceId, null, t.startDate, t.dueDate, id, t.status);
    if (t.assigneeIds.length) optimisticSetAssignees(id, t.assigneeIds);
    if (t.description) optimisticSetDescription(id, t.description);
    if (t.showInPlanner !== null) useTaskStore.getState().optimisticSetShowInPlanner(id, t.showInPlanner);
  };

  // Multi-select for Lists in the Tasks-tab sidebar — plain click selects just one; Ctrl/Cmd
  // toggles a List in/out of the current selection; Shift selects the contiguous range between
  // the last click ("anchor") and this one, in the same depth-first order the tree renders in
  // (see getOrderedListIds). Scoped to one Space at a time — clicking into a different Space
  // always starts a fresh single-selection there, since a merged view can only sensibly show one
  // Space's Statuses/CustomFields/columns at once.
  const multiSelectAnchorRef = useRef<{ spaceId: string; listId: string } | null>(null);
  const handleListClick = (e: React.MouseEvent, space: HierarchySpace, listId: string) => {
    const sameSpace = activeSpaceId === space.id;
    if (e.shiftKey && sameSpace && multiSelectAnchorRef.current?.spaceId === space.id) {
      const order = getOrderedListIds(space);
      const anchorIdx = order.indexOf(multiSelectAnchorRef.current.listId);
      const targetIdx = order.indexOf(listId);
      if (anchorIdx !== -1 && targetIdx !== -1) {
        const [start, end] = anchorIdx < targetIdx ? [anchorIdx, targetIdx] : [targetIdx, anchorIdx];
        setNavigation(space.id, order.slice(start, end + 1));
        return;
      }
    }
    if ((e.ctrlKey || e.metaKey) && sameSpace) {
      const next = new Set(activeListIds);
      if (next.has(listId)) next.delete(listId);
      else next.add(listId);
      setNavigation(space.id, [...next]);
      multiSelectAnchorRef.current = { spaceId: space.id, listId };
      return;
    }
    setNavigation(space.id, [listId]);
    multiSelectAnchorRef.current = { spaceId: space.id, listId };
  };

  // The "+ Add subtask" row, kept in view as new subtasks push it down: "når vi når enden med subtasks
  // og lager ny … Må scrolle ned manuelt" (desktop, 2026-10-23). Once on the next frame, and again
  // once the new row has finished opening.
  const subtaskAddRowRef = useRef<HTMLDivElement | null>(null);
  const keepSubtaskAddInView = () => {
    const reveal = () => subtaskAddRowRef.current?.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
    requestAnimationFrame(reveal);
    window.setTimeout(reveal, 320);
  };
  const handleAddSubtask = (parent: any) => {
    if (!newSubtaskTitle.trim()) return;
    keepSubtaskAddInView();
    optimisticCreateTask(newSubtaskTitle, parent.listId, activeSpaceId, parent.id);
    setNewSubtaskTitle('');
  };

  const toggleAssignee = (task: Task, userId: string) => {
    const current = task.assignees.map((a) => a.id);
    const next = current.includes(userId) ? current.filter((id) => id !== userId) : [...current, userId];
    optimisticSetAssignees(task.id, next);
  };

  const handleArchiveClick = (task: Task) => {
    const done = !task.archived;
    optimisticArchiveTask(task.id, done);
    // Ticking a task off is one click and it makes the task leave the list you were looking at —
    // which is exactly the shape of an action that needs a way back. Moving, nesting and bulk
    // actions have all offered one for a while; this, the most common of the lot, did not.
    showUndoableToast(done ? `Done: ${task.title}` : `Reopened: ${task.title}`);
  };

  const handleDeleteTask = (task: Task) => {
    if (window.confirm(`Delete "${task.title}"? This cannot be undone.`)) {
      optimisticDeleteTask(task.id);
    }
    setTaskMenu(null);
  };

  // A raw click/long-press coordinate alone can place a fixed-position menu partway or fully off
  // the viewport edge — especially on a narrow phone screen, where a tap near an edge (e.g. the
  // task card's own top-right "more" button) is common, not a rare case. Clamped to stay fully
  // on-screen with an 8px margin; height is an estimate since actual menu height depends on which
  // items render (a task with no archive option is shorter, etc.) — better to slightly
  // over-reserve space than let the menu clip.
  const clampMenuPosition = (x: number, y: number, width: number, height: number) => ({
    x: Math.max(8, Math.min(x, window.innerWidth - width - 8)),
    y: Math.max(8, Math.min(y, window.innerHeight - height - 8)),
  });

  const openTaskMenu = (e: React.MouseEvent, task: Task) => {
    e.preventDefault();
    e.stopPropagation();
    // The click itself: the menu places itself from there once its real size is known (fitMenuElement).
    setTaskMenu({ x: e.clientX, y: e.clientY, task });
  };

  const openSpaceMenu = (e: React.MouseEvent, space: HierarchySpace) => {
    e.preventDefault();
    e.stopPropagation();
    setSpaceMenu({ x: e.clientX, y: e.clientY, space });
  };

  const startEditSpace = (space: HierarchySpace) => {
    setSpaceEditTarget(space);
    setEditSpaceName(space.name);
    setEditSpaceColor(space.color);
    setEditSpaceTextColor(space.textColor);
    setEditSpaceIcon(space.icon);
    setEditSpaceCoverUrl(space.coverImageUrl ?? '');
    setEditSpacePlannerDefault(space.plannerDefault ?? true);
    setSpaceMenu(null);
  };

  const saveSpaceEdit = () => {
    if (!spaceEditTarget) return;
    updateSpace(spaceEditTarget.id, {
      name: editSpaceName.trim() || spaceEditTarget.name,
      color: editSpaceColor,
      textColor: editSpaceTextColor,
      icon: editSpaceIcon,
      coverImageUrl: editSpaceCoverUrl.trim() || null,
      ...(editSpacePlannerDefault !== (spaceEditTarget.plannerDefault ?? true) ? { plannerDefault: editSpacePlannerDefault } : {}),
    });
    setSpaceEditTarget(null);
  };

  const commitNewSpace = () => {
    const trimmed = newSpaceDraft.trim();
    if (trimmed && currentWorkspace) createSpace(currentWorkspace.id, trimmed);
    setNewSpaceDraft('');
    setCreatingSpace(false);
  };

  const openFolderMenu = (e: React.MouseEvent, folder: HierarchyFolder) => {
    setFolderMenu({ x: e.clientX, y: e.clientY, folder });
  };

  const openListMenu = (e: React.MouseEvent, list: HierarchyList, spaceId: string) => {
    setListMenu({ x: e.clientX, y: e.clientY, list, spaceId });
  };

  const startEditFolder = (folder: HierarchyFolder) => {
    setFolderEditTarget(folder);
    setEditFolderName(folder.name);
    setEditFolderColor(folder.color);
    setEditFolderTextColor(folder.textColor);
    setEditFolderIcon(folder.icon);
    setFolderMenu(null);
  };

  const saveFolderEdit = () => {
    if (!folderEditTarget) return;
    updateFolder(folderEditTarget.spaceId, folderEditTarget.id, {
      name: editFolderName.trim() || folderEditTarget.name,
      color: editFolderColor,
      textColor: editFolderTextColor,
      icon: editFolderIcon,
    });
    setFolderEditTarget(null);
  };

  const startEditList = (list: HierarchyList, spaceId: string) => {
    setListEditTarget({ list, spaceId });
    setEditListName(list.name);
    setEditListColor(list.color);
    setEditListTextColor(list.textColor);
    setEditListIcon(list.icon);
    setEditListPlannerDefault(list.plannerDefault ?? null);
    setListMenu(null);
  };

  const saveListEdit = () => {
    if (!listEditTarget) return;
    updateList(listEditTarget.spaceId, listEditTarget.list.id, {
      name: editListName.trim() || listEditTarget.list.name,
      color: editListColor,
      textColor: editListTextColor,
      icon: editListIcon,
      ...(editListPlannerDefault !== (listEditTarget.list.plannerDefault ?? null) ? { plannerDefault: editListPlannerDefault } : {}),
    });
    setListEditTarget(null);
  };

  const openDocMenu = (e: React.MouseEvent, doc: TaskDoc, spaceId: string) => {
    e.preventDefault();
    e.stopPropagation();
    setDocMenu({ x: e.clientX, y: e.clientY, doc, spaceId });
  };

  const startEditDoc = (doc: TaskDoc, spaceId: string) => {
    setDocEditTarget({ doc, spaceId });
    setEditDocColor(doc.color);
    setEditDocTextColor(doc.textColor);
    setDocMenu(null);
  };

  const saveDocEdit = () => {
    if (!docEditTarget) return;
    updateSpaceDoc(docEditTarget.doc.id, docEditTarget.spaceId, { color: editDocColor, textColor: editDocTextColor });
    setDocEditTarget(null);
  };

  // ---- Bulk-valg ----
  // Shift-click selects every row between the last box ticked and this one, both included, in the order
  // the rows are on screen — subtasks folded out under their task included ("om jeg holder shift, så
  // selecter jeg alle tasks mellom og inkludert den første og siste jeg trykker").
  const lastSelectedIdRef = useRef<string | null>(null);
  const toggleSelect = (taskId: string, shift = false) => {
    const order = listRows.map((r) => r.task.id);
    const anchor = lastSelectedIdRef.current;
    if (shift && anchor && anchor !== taskId && order.includes(anchor) && order.includes(taskId)) {
      const [from, to] = [order.indexOf(anchor), order.indexOf(taskId)].sort((a, b) => a - b);
      const range = order.slice(from, to + 1);
      setSelectedIds((prev) => new Set([...prev, ...range]));
    } else {
      setSelectedIds((prev) => {
        const next = new Set(prev);
        if (next.has(taskId)) next.delete(taskId);
        else next.add(taskId);
        return next;
      });
    }
    lastSelectedIdRef.current = taskId;
  };
  const clearSelection = () => {
    lastSelectedIdRef.current = null;
    setSelectedIds(new Set());
  };
  // The header's "Select all": every task in the list, or none.
  const selectAllShown = (all: boolean) => {
    lastSelectedIdRef.current = null;
    setSelectedIds(all ? new Set(filteredTasks.map((t) => t.id)) : new Set());
  };

  const bulkArchive = (archived: boolean) => {
    const count = selectedIds.size;
    useHistoryStore.getState().transaction(archived ? 'Archive tasks' : 'Unarchive tasks', () => {
      selectedIds.forEach((id) => optimisticArchiveTask(id, archived));
    });
    clearSelection();
    // One toast for the whole batch, and one undo — the transaction above already groups them, so
    // the offer matches what pressing it actually does.
    showUndoableToast(`${count} ${count === 1 ? 'task' : 'tasks'} ${archived ? 'done' : 'reopened'}`);
  };
  // A status for every selected task at once — "hvis du har markert flere, så kan du endre alle
  // samtidig" (ClickUp's action bar). The choices are the statuses the selected tasks share: their
  // Space's own when they are all in one Space, else only names every one of their Spaces has, so no
  // task is given a status its Space does not know. A Closed status also closes (archives), as the
  // task circle does; any other reopens an archived task.
  const bulkStatusChoices = (): StatusDef[] => {
    // One entry per distinct status set — a List with its own counts as its own set.
    const sets = new Map<StatusDef[], StatusDef[]>();
    for (const id of selectedIds) {
      const t = tasks.find((x) => x.id === id);
      const own = t ? statusesOfTask(workspaces, tasks, t) : undefined;
      sets.set(own ?? DEFAULT_STATUSES, own ? [...own].sort((a, b) => a.order - b.order) : DEFAULT_STATUSES);
    }
    const [first, ...rest] = [...sets.values()];
    if (!first) return [];
    return first.filter((st) => rest.every((other) => other.some((o) => o.name === st.name)));
  };
  const bulkSetStatus = (st: StatusDef) => {
    const ids = [...selectedIds];
    useHistoryStore.getState().transaction(`Set status "${st.name}"`, () => {
      for (const id of ids) {
        const t = tasks.find((x) => x.id === id);
        if (!t) continue;
        if (t.status !== st.name) optimisticMoveTask(id, st.name);
        if (st.isClosed && !t.archived) optimisticArchiveTask(id, true);
        if (!st.isClosed && t.archived) optimisticArchiveTask(id, false);
      }
    });
    setBulkStatusOpen(false);
    showUndoableToast(`${ids.length} ${ids.length === 1 ? 'task' : 'tasks'} set to ${st.name}`);
  };
  const bulkDelete = () => {
    if (!window.confirm(`Delete ${selectedIds.size} tasks? This cannot be undone.`)) return;
    useHistoryStore.getState().transaction('Delete tasks', async () => {
      await Promise.all(Array.from(selectedIds).map((id) => optimisticDeleteTask(id)));
    });
    clearSelection();
  };
  const bulkMoveToList = (listId: string) => {
    useHistoryStore.getState().transaction('Move tasks', () => {
      selectedIds.forEach((id) => optimisticSetList(id, listId));
    });
    clearSelection();
    setBulkMoveOpen(false);
  };

  // ---- Drag & drop for tasks (row → another row / list / space) ----
  // A short hold before anything lifts, rather than 5px of movement. On a phone a scroll starts as
  // a small drag, so a distance-only constraint meant flicking through a list regularly picked a
  // task up by accident — reported after several such mishaps. 180ms is long enough that a scroll
  // never reaches it (the finger is already moving well before then) and short enough that a
  // deliberate press-and-drag still feels immediate. `tolerance: 8` cancels the hold if the finger
  // travels during it, so an unusually slow scroll still scrolls rather than lifting.
  //
  // Desktop keeps the distance constraint: a mouse has no scroll-by-dragging to confuse it, and
  // making every drag wait 180ms there would just feel sluggish.
  const isMobileForDrag = useIsMobile();
  const taskSensors = useSensors(
    useSensor(
      PointerSensor,
      isMobileForDrag
        ? { activationConstraint: { delay: 180, tolerance: 8 } }
        : { activationConstraint: { distance: 5 } }
    )
  );
  const [activeDragTask, setActiveDragTask] = useState<Task | null>(null);
  // The row a dragged task is over the middle of — dropping makes it a subtask of that one.
  const [taskNestTargetId, setTaskNestTargetId] = useState<string | null>(null);
  // The insertion line while dragging a task — drawn fixed over the list, in the seam (see the
  // drop-target effect); nothing in the list moves to show it.
  const [taskDropLine, setTaskDropLine] = useState<{ top: number; left: number; width: number } | null>(null);
  // The dragged card, so it can be drawn as the row it is (its width) and so the drop knows where it
  // was let go (the landing glide in TaskRow).
  const dragCardRef = useRef<HTMLDivElement | null>(null);
  const [dragCardWidth, setDragCardWidth] = useState<number | null>(null);
  // A task just dropped into a new place, and where its card was released.
  const [landingTask, setLandingTask] = useState<{ id: string; from: { left: number; top: number } } | null>(null);
  const [activeDragEntity, setActiveDragEntity] = useState<{
    kind: 'folder' | 'list' | 'space' | 'person' | 'room' | 'docfolder' | 'spacedoc';
    name: string;
    color?: string | null;
    initials?: string;
    icon?: string | null;
  } | null>(
    null
  );
  const [spaceDropIndicator, setSpaceDropIndicator] = useState<{ targetId: string; position: 'above' | 'below' } | null>(null);
  const spaceOverRef = useRef<
    { mode: 'header'; targetId: string; top: number; height: number } | { mode: 'nested'; targetId: string } | null
  >(null);

  // Same insertion-line pattern as Space reordering above, scoped to standalone-Doc rows
  // (`spacedoc-drag:`/`spacedoc:` — shared by both DocFolderTree.tsx's sidebar rows and
  // DocSubpagesPanel.tsx's subpage rows, since they use the identical id prefixes) — no "nested"
  // mode needed here, unlike Space, since a Doc row's own droppable already covers its full
  // clickable height with nothing else layered underneath it.
  const [docDropIndicator, setDocDropIndicator] = useState<{ targetId: string; position: 'above' | 'below' } | null>(null);
  const docOverRef = useRef<{ targetId: string; top: number; height: number } | null>(null);

  // Same pattern again, scoped to List rows (`list-drag:`/`list:`) — the `list:${id}` droppable
  // is dual-purpose (also a task-drop target), so this only engages while the *dragged* item is
  // itself a List, never for a plain task drag over the same target. Lets a List be dropped at an
  // exact position among a *different* Space's Lists, not just appended via that Space's header.
  // 'inside' only for a Folder target: the middle of its row drops into it, its edges next to it.
  const [listDropIndicator, setListDropIndicator] = useState<{ targetId: string; position: 'above' | 'below' | 'inside' } | null>(null);
  // Dragging one task over another now means two different things depending on WHERE in the row
  // the finger is: near an edge it reorders, in the middle it still nests as a subtask. Before
  // this, a task drag could only ever nest — there was no manual order to move into, which is a
  // large part of why nesting kept happening by accident ("de havner alltid inni en annen task").
  // Null while hovering the middle, which is what makes "no line showing" mean "this will nest."
  // `parentId` is set only when the line sits among a DIFFERENT parent's subtasks (folded out under
  // it) — dropping there moves the task in under that parent, at that place. null means up to the top.
  const [taskDropIndicator, setTaskDropIndicator] = useState<{
    targetId: string;
    position: 'above' | 'below';
    parentId?: string | null;
  } | null>(null);
  const taskOverRef = useRef<{ targetId: string; top: number; height: number } | null>(null);
  const listOverRef = useRef<{ targetId: string; top: number; height: number; folder?: boolean } | null>(null);

  // dnd-kit ships a built-in autoScroll, but it never actually kicks in for this sidebar (verified
  // directly — holding the pointer at the scrollable container's own edge for several seconds
  // produces zero scrollTop change, even though basic drag/hover detection works fine). Rather than
  // chase why inside dnd-kit's internals, a small manual autoscroll: while any sidebar-tree item is
  // being dragged, scroll the container itself when the pointer is near its top/bottom edge. Fixes
  // the reported "can't drag a Doc into [some Space]" — that Space simply wasn't scrolled into view
  // and nothing scrolled it there mid-drag, not a targeting bug in the drop logic itself.
  const sidebarScrollRef = useRef<HTMLDivElement | null>(null);
  useEffect(() => {
    const kind = activeDragEntity?.kind;
    if (kind !== 'space' && kind !== 'folder' && kind !== 'list' && kind !== 'docfolder' && kind !== 'spacedoc') return;
    const EDGE = 60; // px from the container's own top/bottom edge that triggers scrolling
    const MAX_SPEED = 14; // px per animation frame at the very edge
    let raf = 0;
    let pointerY = 0;
    const onPointerMove = (e: PointerEvent) => {
      pointerY = e.clientY;
    };
    const tick = () => {
      const el = sidebarScrollRef.current;
      if (el) {
        const rect = el.getBoundingClientRect();
        const distFromTop = pointerY - rect.top;
        const distFromBottom = rect.bottom - pointerY;
        if (pointerY >= rect.top && pointerY <= rect.bottom) {
          if (distFromTop < EDGE && el.scrollTop > 0) {
            el.scrollTop -= MAX_SPEED * (1 - distFromTop / EDGE);
          } else if (distFromBottom < EDGE && el.scrollTop < el.scrollHeight - el.clientHeight) {
            el.scrollTop += MAX_SPEED * (1 - distFromBottom / EDGE);
          }
        }
      }
      raf = requestAnimationFrame(tick);
    };
    window.addEventListener('pointermove', onPointerMove);
    raf = requestAnimationFrame(tick);
    return () => {
      window.removeEventListener('pointermove', onPointerMove);
      cancelAnimationFrame(raf);
    };
  }, [activeDragEntity?.kind]);

  // Where within the hovered row the finger actually is, recomputed on every real pointermove for
  // the same reason the Space/List indicators do it: `onDragOver` only fires when the *closest*
  // droppable changes, so it cannot tell "near the top edge" from "in the middle".
  //
  // The middle 40% is a deliberate dead zone that still nests. Reordering and nesting are both
  // useful and both reachable from the same gesture, so the row is split rather than one of them
  // being dropped: edges reorder, centre nests, and the visible line is what tells you which you
  // are about to get. Without a dead zone, nesting would become almost unhittable on a phone.
  // Where a dragged task will go, worked out on every pointer move. Rewritten 2026-10-15 after "Drag
  // and drop på desktop er veldig unøyaktig … jeg holder over den tasken under, også er det den over
  // som er markert":
  //
  //   - Nothing on the page moves while you aim. The insertion is shown by a line that glides into the
  //     seam (`taskDropLine`, drawn fixed over the list), not by a gap opened in the list — a gap
  //     pushes the rows under the pointer, and the next measurement then reads a world that has just
  //     moved, which is what kept picking the wrong row (and why every earlier version needed sticky
  //     anchors and probes).
  //   - Only real places are offered. The server reorders only among siblings — same List, same
  //     parent (app/api/tasks/reorder) — so the line only ever sits between siblings: above the first
  //     sibling whose middle is below the pointer, the rule every sortable list uses. Folded-out
  //     subtasks of a sibling belong to its block, so aiming at them means "after that task".
  //   - Nesting asks for intent: hold still over the middle of a task for a moment (NEST_DWELL_MS) and
  //     it lights up as the parent-to-be; until then the line shows where a plain drop would go. It
  //     used to nest the instant the pointer crossed a row's middle, which is how tasks kept landing
  //     inside each other.
  //   - The dragged card is centred on the pointer (centerCardOnPointer on the DndContext), so the card
  //     you see and the point being measured are the same place.
  useEffect(() => {
    if (!activeDragTask) return;
    const draggedId = activeDragTask.id;
    const NEST_DWELL_MS = 350;
    // The middle of a row, as a share of its height, where holding still nests.
    const NEST_BAND = [0.3, 0.7];

    const draggedRow = document.querySelector(`[data-task-row="${draggedId}"]`) as HTMLElement | null;
    // The rows of the list the task is being dragged within, in the order they are on screen: the
    // board's list or a task's subtask list (both carry data-task-list). Not the whole document — a
    // task window sits over the board, and both contain rows.
    const container = (draggedRow?.closest('[data-task-list]') as HTMLElement | null) ?? draggedRow?.parentElement?.parentElement ?? null;
    if (!container) return;

    const allTasks = useTaskStore.getState().tasks;
    const byId = new Map(allTasks.map((t) => [t.id, t]));
    const ownParent = activeDragTask.parentId ?? null;
    // Which level the line is offered among: the parent whose children it sits between. Normally the
    // dragged task's own, but pointing at a folded-out subtask of some other task means "in here" —
    // reported as not being able to drop a task into an expanded task's subtasks (2026-11-23); they
    // used to count as part of their parent's block, so the line always jumped to after it. Pointing
    // at a top-level row while dragging a subtask likewise means "out to here".
    let level: string | null = ownParent;
    const isSibling = (id: string, parent: string | null = level) => {
      const t = byId.get(id);
      return !!t && id !== draggedId && t.listId === activeDragTask.listId && (t.parentId ?? null) === parent;
    };
    // Whether `id` sits somewhere under `ancestorId` — a task cannot be nested into its own subtree.
    const isUnder = (id: string, ancestorId: string) => {
      let cur = byId.get(id);
      for (let guard = 0; cur?.parentId && guard < 30; guard++) {
        if (cur.parentId === ancestorId) return true;
        cur = byId.get(cur.parentId);
      }
      return false;
    };

    let nestTimer: ReturnType<typeof setTimeout> | null = null;
    let nestCandidate: string | null = null;
    const stopNest = () => {
      if (nestTimer) clearTimeout(nestTimer);
      nestTimer = null;
      nestCandidate = null;
    };
    const clearAll = () => {
      stopNest();
      setTaskDropIndicator(null);
      setTaskNestTargetId(null);
      setTaskDropLine(null);
    };

    let lastKey = '';
    const onPointerMove = (e: PointerEvent) => {
      const box = container.getBoundingClientRect();
      // Off the list (towards the sidebar, say): no place here — the drop goes to whatever is there.
      if (e.clientX < box.left - 24 || e.clientX > box.right + 24 || e.clientY < box.top - 40 || e.clientY > box.bottom + 40) {
        if (lastKey !== 'off') clearAll();
        lastKey = 'off';
        return;
      }
      const rows = Array.from(container.querySelectorAll('[data-task-row]')) as HTMLElement[];
      const y = e.clientY;

      // Nesting: holding still over the middle of a task (not itself, nor one of its own subtasks).
      const hovered = rows.find((r) => {
        const b = r.getBoundingClientRect();
        return y >= b.top && y < b.bottom;
      });
      const hoveredId = hovered?.dataset.taskRow ?? null;
      let inNestBand = false;
      if (hovered && hoveredId && hoveredId !== draggedId && !isUnder(hoveredId, draggedId)) {
        const b = hovered.getBoundingClientRect();
        const f = (y - b.top) / b.height;
        inNestBand = f > NEST_BAND[0] && f < NEST_BAND[1];
      }
      if (inNestBand && hoveredId) {
        if (nestCandidate !== hoveredId) {
          stopNest();
          nestCandidate = hoveredId;
          nestTimer = setTimeout(() => {
            setTaskNestTargetId(hoveredId);
            setTaskDropIndicator(null);
            setTaskDropLine(null);
            lastKey = `nest:${hoveredId}`;
          }, NEST_DWELL_MS);
        }
      } else if (nestCandidate) {
        stopNest();
        setTaskNestTargetId(null);
      }
      // Already nesting into this row: nothing else to work out until the pointer leaves its middle.
      if (lastKey === `nest:${hoveredId}` && inNestBand) return;

      // The level follows the row under the pointer, as long as that row is one the dragged task can
      // live beside: same List, and not inside the dragged task itself. In a gap between rows the
      // last level holds.
      if (hoveredId && hoveredId !== draggedId && !isUnder(hoveredId, draggedId)) {
        const h = byId.get(hoveredId);
        if (h && h.listId === activeDragTask.listId) level = h.parentId ?? null;
      } else if (hoveredId) {
        level = ownParent;
      }

      // Reordering: between siblings only, by their middles.
      const siblings = rows.filter((r) => isSibling(r.dataset.taskRow ?? ''));
      if (siblings.length === 0) {
        if (lastKey !== 'none') clearAll();
        lastKey = 'none';
        return;
      }
      const next = siblings.find((r) => {
        const b = r.getBoundingClientRect();
        return b.top + b.height / 2 > y;
      });
      let indicator: { targetId: string; position: 'above' | 'below'; parentId?: string | null };
      let lineY: number;
      let lineRow: HTMLElement;
      if (next) {
        indicator = { targetId: next.dataset.taskRow!, position: 'above' };
        lineY = next.getBoundingClientRect().top;
        lineRow = next;
      } else {
        const last = siblings[siblings.length - 1];
        const lastId = last.dataset.taskRow!;
        indicator = { targetId: lastId, position: 'below' };
        // Under its folded-out subtasks too: the end of its whole block.
        let end = last;
        for (let i = rows.indexOf(last) + 1; i < rows.length; i++) {
          const id = rows[i].dataset.taskRow ?? '';
          if (id === draggedId || !isUnder(id, lastId)) break;
          end = rows[i];
        }
        lineY = end.getBoundingClientRect().bottom;
        lineRow = last;
      }
      if (level !== ownParent) indicator.parentId = level;
      // Where it already is: dropping there changes nothing, so no line — the empty slot it left
      // is the answer. Only possible on its own level.
      const ownIndex = rows.indexOf(draggedRow!);
      const siblingBefore = [...siblings].reverse().find((r) => rows.indexOf(r) < ownIndex);
      const siblingAfter = siblings.find((r) => rows.indexOf(r) > ownIndex);
      const noop =
        level === ownParent &&
        ((indicator.position === 'above' && siblingAfter?.dataset.taskRow === indicator.targetId) ||
          (indicator.position === 'below' && !siblingAfter && siblingBefore?.dataset.taskRow === indicator.targetId));
      const key = noop ? 'noop' : `${indicator.position}:${indicator.targetId}:${level ?? ''}`;
      if (key === lastKey) return;
      lastKey = key;
      setTaskNestTargetId(null);
      if (noop) {
        setTaskDropIndicator(null);
        setTaskDropLine(null);
        return;
      }
      setTaskDropIndicator(indicator);
      const rb = lineRow.getBoundingClientRect();
      setTaskDropLine({ top: lineY, left: rb.left + 8, width: Math.max(80, box.right - rb.left - 16) });
    };

    window.addEventListener('pointermove', onPointerMove);
    return () => {
      window.removeEventListener('pointermove', onPointerMove);
      stopNest();
    };
  }, [activeDragTask]);

  const [toast, setToast] = useState<{ message: string; undoable?: boolean } | null>(null);
  const toastTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const showToast = (message: string) => {
    if (toastTimeoutRef.current) clearTimeout(toastTimeoutRef.current);
    setToast({ message });
    toastTimeoutRef.current = setTimeout(() => setToast(null), 3000);
  };
  // Messages from parts of the app without a line to this page (a Planner bar refusing a dropped
  // person says why — lib/personDrag.ts).
  const showToastRef = useRef(showToast);
  useEffect(() => {
    showToastRef.current = showToast;
  });
  useEffect(() => {
    const onToast = (e: Event) => {
      const message = (e as CustomEvent<string>).detail;
      if (typeof message === 'string' && message) showToastRef.current(message);
    };
    window.addEventListener('siqt-toast', onToast);
    return () => window.removeEventListener('siqt-toast', onToast);
  }, []);
  // A toast carrying an Undo button. Undo has always existed, but only as Ctrl+Z — which a phone
  // does not have, so on mobile every drag was final. Dragging a task is easy to do by accident
  // and easy to get wrong (dropping onto another task nests it as a subtask), and the only way
  // back was to find "Move to..." in the task's own menu and know that it also un-nests. Reported
  // live: "de havner alltid inni en annen task, og det er ikke mulig å ctrl z angre det."
  // Longer-lived than a plain toast: an undo you have to catch in three seconds is not one you can
  // rely on, and this is the only route back on a phone.
  const showUndoableToast = (message: string) => {
    if (toastTimeoutRef.current) clearTimeout(toastTimeoutRef.current);
    setToast({ message, undoable: true });
    toastTimeoutRef.current = setTimeout(() => setToast(null), 8000);
  };

  // The token lives only on the /api/users/[id] response (never the team-wide GET /api/users
  // list — it's a bearer secret for that person's .ics feed), so it's fetched fresh on click
  // rather than cached in the `users` list.
  const handleCopyCalendarLink = async () => {
    if (!currentUserId) return;
    const res = await fetch(`/api/users/${currentUserId}`);
    if (!res.ok) {
      showToast('Could not load your calendar link.');
      return;
    }
    const me = await res.json();
    const url = `${window.location.origin}/api/calendar/${me.calendarToken}`;
    const ok = await copyToClipboard(url);
    showToast(
      ok
        ? 'Calendar feed link copied — paste it into Google/Apple/Outlook calendar as a subscription.'
        : 'Could not copy automatically — copy this link manually: ' + url
    );
  };

  // One-shot signal from app/api/google/oauth/callback/route.ts's redirect — deliberately not
  // part of lib/navUrl.ts's persistent nav-state<->URL sync (it's a single toast trigger, not
  // app state), so it's handled here in its own effect and stripped from the URL immediately
  // after, rather than folded into the existing nav-sync effects.
  useEffect(() => {
    const googleConnect = searchParams.get('googleConnect');
    if (!googleConnect) return;
    showToast(
      googleConnect === 'success' ? 'Google account connected.' : 'Could not connect Google account — please try again.'
    );
    const next = new URLSearchParams(searchParams.toString());
    next.delete('googleConnect');
    router.replace(next.toString() ? `${pathname}?${next.toString()}` : pathname);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [searchParams]);

  // Global Ctrl+Z / Ctrl+Shift+Z undo/redo. Skipped while focus is inside an editable element so
  // the browser's own native text-undo keeps working there instead of being hijacked — same
  // `keydown` + cleanup shape as FloatingPopover.tsx's Escape handler, the only other global
  // keyboard listener in this app.
  useEffect(() => {
    const handler = (e: KeyboardEvent) => {
      if (!(e.ctrlKey || e.metaKey) || e.key.toLowerCase() !== 'z') return;
      const el = document.activeElement;
      // Most browsers don't blur the focused element just because the tab lost visibility —
      // switching away and back can leave `document.activeElement` pointing at a text field/doc
      // editor the user no longer thinks of as "in," silently tripping this guard and making
      // global undo look broken (reported as "Ctrl+Z stops working after switching tabs"). A
      // stale reference from an already-closed modal/unmounted editor is also possible. Only
      // treat it as "genuinely editable right now" if it's still connected AND actually laid out
      // (`offsetParent` is null for anything `display:none`/detached) — a real, currently-visible
      // field the user could still be typing into still correctly defers to native undo.
      const isEditable =
        el instanceof HTMLElement &&
        (el.tagName === 'INPUT' || el.tagName === 'TEXTAREA' || el.isContentEditable) &&
        el.isConnected &&
        el.offsetParent !== null;
      if (isEditable) return;
      e.preventDefault();
      if (e.shiftKey) {
        useHistoryStore.getState().redo().then((label) => label && showToast(`Redid: ${label}`));
      } else {
        useHistoryStore.getState().undo().then((label) => label && showToast(`Undid: ${label}`));
      }
    };
    window.addEventListener('keydown', handler);
    return () => window.removeEventListener('keydown', handler);
  }, []);

  // Escape closes the window on top: a task, a dialog, a menu (lib/backdrop.ts closeTopOverlay) — one
  // per press, so a task opened from another goes back to that one first. While
  // typing, the first press only leaves the field (a description, a title): Escape in an editor already
  // means "close this menu" or "cancel this edit", and losing a half-written thing to a reflex is worse
  // than pressing twice. Whatever handled the key itself (an open dropdown, a "/" menu) marks it, and
  // then nothing else happens.
  useEffect(() => {
    const handler = (e: KeyboardEvent) => {
      if (e.key !== 'Escape' || e.defaultPrevented || e.isComposing) return;
      const el = document.activeElement;
      if (el instanceof HTMLElement && el.isConnected && (el.tagName === 'INPUT' || el.tagName === 'TEXTAREA' || el.tagName === 'SELECT' || el.isContentEditable)) {
        el.blur();
        return;
      }
      // A task opened from another (a subtask, a mention) goes back to the one it was opened from.
      const top = topOverlay();
      if (top?.hasAttribute('data-task-window') && modalTaskStackRef.current.length > 1) {
        setModalTaskStack((stack) => stack.slice(0, -1));
        e.preventDefault();
        return;
      }
      if (closeTopOverlay()) e.preventDefault();
    };
    window.addEventListener('keydown', handler);
    return () => window.removeEventListener('keydown', handler);
  }, []);

  // Global Ctrl+K / Cmd+K command palette. Deliberately no "skip while focus is editable" guard
  // (unlike the undo/redo listener above) — a command palette needs to open from anywhere,
  // including mid-typing in another field, same as Linear/Notion/Slack's Cmd+K.
  const [commandPaletteOpen, setCommandPaletteOpen] = useState(false);
  useEffect(() => {
    const handler = (e: KeyboardEvent) => {
      if (!(e.ctrlKey || e.metaKey) || e.key.toLowerCase() !== 'k') return;
      e.preventDefault();
      setCommandPaletteOpen((v) => !v);
    };
    window.addEventListener('keydown', handler);
    return () => window.removeEventListener('keydown', handler);
  }, []);

  // Re-numbers one sibling group's `order` field after a drag-to-reorder, same pattern as
  // `handleStatusDragEnd` below: move the dragged item to the target's index via `arrayMove`,
  // then persist any index that actually changed.


  // Puts a List, Folder or Doc of the sidebar next to another item (above/below), or at the end of a
  // Folder (inside) — in any Space, at any depth. Folders, Lists and Docs at one level share one order
  // (lib/folderTree.ts sidebarSiblings), so a List can go between two Folders and a Folder between two
  // Lists: "det går ikke an å legge de mellom 2 folders, eller over folders" (2026-10-21). The whole
  // level is renumbered 0..n in its new order, writing only what changed, as one undo step.
  const placeSidebarItem = (
    sourceSpace: HierarchySpace,
    dragged: { type: SidebarItemType; id: string },
    targetSpace: HierarchySpace,
    target: { type: SidebarItemType; id: string },
    position: 'above' | 'below' | 'inside'
  ) => {
    const plan = planSidebarPlacement(sourceSpace, dragged, targetSpace, target, position);
    if (!plan) return;
    const { newParent, moving, next } = plan;
    const noun = dragged.type === 'folder' ? 'folder' : dragged.type === 'list' ? 'list' : 'document';
    useHistoryStore.getState().transaction(`${moving ? 'Move' : 'Reorder'} ${noun}`, async () => {
      if (moving) {
        if (dragged.type === 'list') await moveList(sourceSpace.id, dragged.id, newParent, targetSpace.id);
        else if (dragged.type === 'doc') await moveDocToBoardFolder(sourceSpace.id, dragged.id, newParent, targetSpace.id);
        else await moveFolder(sourceSpace.id, dragged.id, newParent, targetSpace.id);
      }
      await Promise.all(
        next.map((item, index) =>
          item.order === index
            ? null
            : item.type === 'list'
              ? reorderList(targetSpace.id, item.id, index)
              : item.type === 'doc'
                ? reorderSpaceDoc(targetSpace.id, item.id, index)
                : updateFolder(targetSpace.id, item.id, { order: index })
        )
      );
    });
  };

  // Sibling reorder for the Docs tab's DocFolder/Doc tree.
  const reorderDocFolderSiblings = (space: HierarchySpace, draggedId: string, targetId: string) => {
    const dragged = space.docFolders.find((f) => f.id === draggedId);
    if (!dragged) return;
    const siblings = space.docFolders.filter((f) => f.parentId === dragged.parentId).sort((a, b) => a.order - b.order);
    const oldIndex = siblings.findIndex((f) => f.id === draggedId);
    const newIndex = siblings.findIndex((f) => f.id === targetId);
    if (oldIndex === -1 || newIndex === -1) return;
    useHistoryStore.getState().transaction('Reorder doc folders', async () => {
      await Promise.all(
        arrayMove(siblings, oldIndex, newIndex).map((f, index) => (f.order !== index ? updateDocFolder(space.id, f.id, { order: index }) : null))
      );
    });
  };

  // Rooms are workspace-scoped, not nested under a Space, so this is flat siblings-among-all-
  // rooms — same arrayMove + transaction shape as every other reorder helper regardless.
  const reorderRoomSiblings = (workspace: HierarchyWorkspace, draggedId: string, targetId: string) => {
    const siblings = [...workspace.rooms].sort((a, b) => a.order - b.order);
    const oldIndex = siblings.findIndex((r) => r.id === draggedId);
    const newIndex = siblings.findIndex((r) => r.id === targetId);
    if (oldIndex === -1 || newIndex === -1) return;
    useHistoryStore.getState().transaction('Reorder rooms', async () => {
      await Promise.all(arrayMove(siblings, oldIndex, newIndex).map((r, index) => (r.order !== index ? updateRoom(r.id, { order: index }) : null)));
    });
  };

  // Explicit above/below position, mirroring reorderSpaceRelativeTo — driven by the insertion-line
  // indicator (docDropIndicator) rather than arrayMove's implicit "lands at the target's index"
  // behavior, so a drop always matches whichever side of the target row the indicator last showed.
  // `targetSpace` defaults to `sourceSpace` for the common same-Space case; passed explicitly for
  // a cross-Space drop (previously unsupported here — a Doc dropped onto another Doc in a
  // *different* Space silently did nothing, since this always looked up both the dragged doc and
  // the sibling group in the same single `space` param).
  const reorderSpaceDocRelativeTo = (
    sourceSpace: HierarchySpace,
    draggedId: string,
    targetId: string,
    position: 'above' | 'below',
    targetSpace: HierarchySpace = sourceSpace
  ) => {
    const dragged = sourceSpace.spaceDocs.find((d) => d.id === draggedId);
    const target = targetSpace.spaceDocs.find((d) => d.id === targetId);
    if (!dragged || !target) return;
    // Every subpage has folderId: null (same as every top-level, non-foldered doc — see
    // TaskDoc.parentId's own comment), so folderId alone isn't enough to tell true siblings
    // apart from two subpages that just happen to sit under different parents. Matching parentId
    // too is what actually scopes this to "docs shown together in the same row/panel" — without
    // it, dragging one subpage onto another would silently reorder against every null-folderId
    // doc in the whole Space, not just its real siblings.
    if (sourceSpace.id === targetSpace.id && dragged.folderId === target.folderId && dragged.parentId === target.parentId) {
      const siblings = sourceSpace.spaceDocs
        .filter((d) => d.folderId === dragged.folderId && d.parentId === dragged.parentId)
        .sort((a, b) => a.order - b.order);
      const withoutDragged = siblings.filter((d) => d.id !== draggedId);
      const targetIndex = withoutDragged.findIndex((d) => d.id === targetId);
      if (targetIndex === -1) return;
      const insertAt = position === 'below' ? targetIndex + 1 : targetIndex;
      const next = [...withoutDragged.slice(0, insertAt), dragged, ...withoutDragged.slice(insertAt)];
      useHistoryStore.getState().transaction('Reorder documents', async () => {
        await Promise.all(next.map((d, index) => (d.order !== index ? reorderSpaceDoc(sourceSpace.id, d.id, index) : null)));
      });
      return;
    }

    useHistoryStore.getState().transaction('Move document', async () => {
      await moveSpaceDoc(sourceSpace.id, draggedId, target.folderId, targetSpace.id);
      const siblings = targetSpace.spaceDocs
        .filter((d) => d.id !== draggedId && d.folderId === target.folderId && d.parentId === target.parentId)
        .sort((a, b) => a.order - b.order);
      const targetIndex = siblings.findIndex((d) => d.id === targetId);
      if (targetIndex === -1) return;
      const insertAt = position === 'below' ? targetIndex + 1 : targetIndex;
      const next = [...siblings.slice(0, insertAt), dragged, ...siblings.slice(insertAt)];
      await Promise.all(next.map((d, index) => reorderSpaceDoc(targetSpace.id, d.id, index)));
    });
  };

  // Spaces are always top-level (no nesting, no cross-Space case) — plain flat reorder among
  // every Space in the workspace. Takes an explicit above/below position (rather than relying on
  // arrayMove's implicit "lands at the target's index" behavior) so it always matches whatever the
  // drop indicator last showed, regardless of which direction the drag came from — see
  // handleTaskDragOver's "nested" case, where hovering deep in a tall Space's own Folder/List tree
  // always means "below this Space" even if the drag happened to approach from below it.
  const reorderSpaceRelativeTo = (draggedId: string, targetId: string, position: 'above' | 'below') => {
    const allSpaces = workspaces.flatMap((w) => w.spaces).sort((a, b) => a.order - b.order);
    const dragged = allSpaces.find((s) => s.id === draggedId);
    const withoutDragged = allSpaces.filter((s) => s.id !== draggedId);
    const targetIndex = withoutDragged.findIndex((s) => s.id === targetId);
    if (!dragged || targetIndex === -1) return;
    const insertAt = position === 'below' ? targetIndex + 1 : targetIndex;
    const next = [...withoutDragged.slice(0, insertAt), dragged, ...withoutDragged.slice(insertAt)];
    useHistoryStore.getState().transaction('Reorder spaces', async () => {
      await Promise.all(next.map((s, index) => (s.order !== index ? reorderSpace(s.id, index) : null)));
    });
  };

  // Renumbers the dragged task's whole sibling run inside one transaction, so a single Ctrl+Z (or
  // the mobile Undo toast) puts every affected task back — the same shape reorderSpaceRelativeTo
  // uses. Only top-level tasks in the same List are considered siblings: a subtask reorders among
  // its own parent's children, and dragging across Lists is still the "move" path, not this one.
  // Returns whether it actually reordered anything, and resolves only once the change is recorded.
  //
  // Both halves are why Undo did not work after moving a task. The caller showed an undoable toast
  // the instant this was called, but this is asynchronous: the history entry only exists once the
  // write has resolved. So the Undo button existed before there was anything on the stack — press
  // it quickly, or on a slow connection at all, and it either did nothing or undid whatever
  // happened to be there
  // from before. And several of the early returns below do nothing at all, while the toast still
  // said "Task moved" and offered to undo it.
  const reorderTaskRelativeTo = async (
    draggedId: string,
    targetId: string,
    position: 'above' | 'below'
  ): Promise<boolean> => {
    // Sends the GESTURE, not a computed result.
    //
    // This used to read the sibling set out of the store, sort it, work out the new sequence and
    // tell the server to write exactly that. Every one of those steps is a place for the client's
    // idea of the list to differ from what is really in it — a task private to someone else, one a
    // colleague added a second ago, one the staged startup fetch has not reached yet, or (until this
    // week) one still carrying no `order` at all, which made the sort itself return an unspecified
    // result. A reorder computed from a partial or unsortable list can look perfectly right on
    // screen and store something else entirely, which is precisely the shape of "rekkefølgen lagres
    // ikke": nothing visible fails.
    //
    // Now the server reads its own rows, works out the sequence and returns it, and the store
    // applies what came back. The client no longer has an opinion that can be wrong.
    //
    // ...with one exception, and it is the one thing the client knows that the server cannot. While
    // a column sort is active the list on screen is in an order that exists nowhere in the database,
    // so "above this task" means a position in a sequence the server has never seen. Dragging there
    // used to write a position into the stored order and then keep displaying the sorted one, so
    // nothing moved — reported as not being able to drag at all after sorting.
    //
    // A drag inside a sorted list means "make what I am looking at the new order, with this one
    // moved" — which is exactly what the user said it should mean: "da er det jo bare en ny custom
    // rekkefølge". So the visible sequence goes along as the baseline, and the sort is dropped
    // afterwards, because the manual order now IS the sorted order and continuing to sort over the
    // top of it would immediately undo the move you just watched.
    const sorted = sortBy !== 'none';
    const baseline = sorted ? filteredTasks.map((t) => t.id) : undefined;
    const moved = await reorderTaskByGesture(draggedId, targetId, position, baseline);
    if (moved && sorted) applySort('none', 'asc');
    return moved;
  };

  // A drop on the line among another parent's subtasks (or, for a subtask, among the top-level
  // tasks): change the parent, then place it. In that order and waited on, because the server only
  // positions a task among its own siblings and refuses one that is not yet among them. One Undo
  // step for both, and Undo also puts it back where it was among its old siblings — changing the
  // parent alone would return it with the position number it was given in the new place.
  const moveTaskIntoLevel = async (
    draggedId: string,
    parentId: string | null,
    targetId: string,
    position: 'above' | 'below'
  ) => {
    const all = useTaskStore.getState().tasks;
    const dragged = all.find((t) => t.id === draggedId);
    if (!dragged) return;
    const oldLevel = all
      .filter((t) => t.listId === dragged.listId && (t.parentId ?? null) === (dragged.parentId ?? null) && !t.deletedAt)
      .sort((a, b) => (a.order ?? 0) - (b.order ?? 0) || new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime())
      .map((t) => t.id);
    const parent = parentId ? all.find((t) => t.id === parentId) : null;
    const moved = await useHistoryStore.getState().transaction(parentId ? 'Make subtask' : 'Move out of task', async () => {
      // Pushed first so it is undone last, once the task is back under its old parent.
      useHistoryStore.getState().push({
        label: 'Restore order',
        undo: async () => {
          await useTaskStore.getState().reorderTaskSiblings(oldLevel);
        },
        redo: async () => {},
      });
      await optimisticSetParent(draggedId, parentId);
      return reorderTaskByGesture(draggedId, targetId, position);
    });
    if (parentId && !expandedTaskIds.has(parentId)) toggleTaskExpanded(parentId);
    if (moved) showUndoableToast(parent ? `Made a subtask of "${parent.title}"` : 'Moved out to the list');
    else showUndoableToast(parent ? `Made a subtask of "${parent.title}" (couldn\u2019t place it exactly)` : 'Moved out to the list');
  };

  // Stops the browser scrolling while a task is actually being dragged.
  //
  // The grip carries `touch-action: pan-y` so an accidental touch can still scroll the list — but
  // once a drag has genuinely started, a scroll underneath it would fight the drag. touch-action is
  // latched when the gesture begins and cannot be changed mid-gesture, so this does it the one way
  // that always works: a non-passive touchmove listener. Same mechanism as the Planner's
  // hold-and-drag, and released on every exit path, because a forgotten one silently disables
  // scrolling for the whole page.
  const dragScrollBlockRef = useRef<((e: TouchEvent) => void) | null>(null);
  const blockDragScroll = () => {
    if (dragScrollBlockRef.current) return;
    const handler = (e: TouchEvent) => e.preventDefault();
    dragScrollBlockRef.current = handler;
    window.addEventListener('touchmove', handler, { passive: false });
  };
  const releaseDragScroll = () => {
    if (!dragScrollBlockRef.current) return;
    window.removeEventListener('touchmove', dragScrollBlockRef.current);
    dragScrollBlockRef.current = null;
  };
  useEffect(() => releaseDragScroll, []);

  const handleTaskDragStart = (event: DragStartEvent) => {
    blockDragScroll();
    const draggedId = event.active.id as string;

    if (draggedId.startsWith('space-drag:')) {
      const spaceId = draggedId.slice('space-drag:'.length);
      const space = workspaces.flatMap((w) => w.spaces).find((s) => s.id === spaceId);
      if (space) setActiveDragEntity({ kind: 'space', name: space.name, color: space.color });
      return;
    }

    if (draggedId.startsWith('folder-drag:') || draggedId.startsWith('list-drag:')) {
      const isFolder = draggedId.startsWith('folder-drag:');
      const treeId = isFolder ? draggedId.slice('folder-drag:'.length) : draggedId.slice('list-drag:'.length);
      const allSpaces = workspaces.flatMap((w) => w.spaces);
      if (isFolder) {
        const folder = allSpaces.flatMap((s) => s.folders).find((f) => f.id === treeId);
        if (folder) setActiveDragEntity({ kind: 'folder', name: folder.name, color: folder.color });
      } else {
        const list = allSpaces.flatMap((s) => s.lists).find((l) => l.id === treeId);
        if (list) setActiveDragEntity({ kind: 'list', name: list.name });
      }
      return;
    }

    if (draggedId.startsWith('person-drag:')) {
      const userId = draggedId.slice('person-drag:'.length);
      const person = users.find((u) => u.id === userId);
      if (person) setActiveDragEntity({ kind: 'person', name: person.name, color: person.color, initials: person.initials });
      return;
    }

    if (draggedId.startsWith('room-drag:')) {
      const roomId = draggedId.slice('room-drag:'.length);
      const room = workspaces.flatMap((w) => w.rooms).find((r) => r.id === roomId);
      if (room) setActiveDragEntity({ kind: 'room', name: room.name, color: room.color, icon: room.icon });
      return;
    }

    if (draggedId.startsWith('docfolder-drag:') || draggedId.startsWith('spacedoc-drag:') || draggedId.startsWith('subpage-drag:')) {
      const isDocFolder = draggedId.startsWith('docfolder-drag:');
      // `subpage-drag:` (DocSubpagesPanel.tsx) is the identical concept as `spacedoc-drag:` (the
      // sidebar) under a different id prefix — the two panels can render the same doc's row at
      // once, so they can't share an id (see DocSubpagesPanel.tsx's own comment on this).
      const treeId = isDocFolder
        ? draggedId.slice('docfolder-drag:'.length)
        : draggedId.slice((draggedId.startsWith('subpage-drag:') ? 'subpage-drag:' : 'spacedoc-drag:').length);
      const allSpaces = workspaces.flatMap((w) => w.spaces);
      if (isDocFolder) {
        const folder = allSpaces.flatMap((s) => s.docFolders).find((f) => f.id === treeId);
        if (folder) setActiveDragEntity({ kind: 'docfolder', name: folder.name, color: folder.color });
      } else {
        const doc = allSpaces.flatMap((s) => s.spaceDocs).find((d) => d.id === treeId);
        if (doc) setActiveDragEntity({ kind: 'spacedoc', name: doc.title || 'Untitled' });
      }
      return;
    }

    const task = tasks.find((t) => t.id === draggedId) || null;
    // The card in your hand is the row itself — as wide as it was (within reason, so it does not cover
    // the sidebar it may be headed for).
    const rowRect = document.querySelector(`[data-task-row="${draggedId}"]`)?.getBoundingClientRect();
    setDragCardWidth(rowRect ? Math.min(rowRect.width, 640) : null);
    setActiveDragTask(task);
  };

  // Live "where will this land" feedback for Space reordering — the actual reorder-on-drop
  // (`reorderSpaceRelativeTo`) always matches whatever this last showed. Tracks WHICH row is
  // currently the closest drop target (dnd-kit only re-fires `onDragOver` when that target
  // changes, not on every pointer move, so the exact pointer position at that moment isn't
  // reliable — see the `pointermove` listener below for the actual above/below computation).
  //
  // A Space's own droppable (`space:${id}`) only covers its header row — a Space with an
  // expanded Folder/List tree underneath is visually "tall", but everywhere below the header is
  // covered by ITS OWN folders'/lists' droppables instead. So dragging a Space down past a tall
  // one spends most of the drag hovering `folder-drop:`/`list:` ids, not `space:` — treat any of
  // those as "still hovering this Space's block" (look up which Space the folder/list belongs
  // to), and since you only ever get there by dragging into/through the space's own content
  // (never by hovering its header), always resolve that as "below" this Space, with the
  // indicator landing after its last Folder/List — never "above", which would visually land
  // in the middle of its own tree instead of between two Spaces.
  const handleTaskDragOver = (event: DragOverEvent) => {
    const { active, over } = event;
    if (!active || !over) {
      spaceOverRef.current = null;
      setSpaceDropIndicator(null);
      docOverRef.current = null;
      setDocDropIndicator(null);
      listOverRef.current = null;
      setListDropIndicator(null);
      return;
    }
    const draggedId = active.id as string;
    const overId = over.id as string;

    // A bare id (no `kind:` prefix) is a task being dragged. Record the row it is over so the
    // pointermove loop below can work out *where* in that row the finger is — `onDragOver` alone
    // only reports which row is closest, never the position within it (a documented gotcha in this
    // file's own Known bugs).
    if (!draggedId.includes(':')) {
      if (overId.startsWith('task:') && over.rect) {
        const targetId = overId.slice('task:'.length);
        taskOverRef.current = targetId === draggedId ? null : { targetId, top: over.rect.top, height: over.rect.height };
      } else {
        taskOverRef.current = null;
        setTaskDropIndicator(null);
      }
      return;
    }
    taskOverRef.current = null;

    if (draggedId.startsWith('list-drag:') || draggedId.startsWith('folder-drag:')) {
      spaceOverRef.current = null;
      setSpaceDropIndicator(null);
      docOverRef.current = null;
      setDocDropIndicator(null);
      const draggedTreeId = draggedId.slice(draggedId.indexOf(':') + 1);
      // `list:${id}` is dual-purpose (also a task-drop target) — only meaningful as a reorder
      // target here since the dragged item is itself a List or Folder. Lists, Folders and top-level
      // Docs share one order in this sidebar (FolderTree.tsx), so any of their rows is a place to
      // drop next to; a Folder's row is also a place to drop into (the pointer loop below decides).
      const isFolderTarget = overId.startsWith('folder-drop:');
      if ((overId.startsWith('list:') || overId.startsWith('spacedoc:') || isFolderTarget) && over.rect) {
        const targetId = overId.slice(overId.indexOf(':') + 1);
        listOverRef.current =
          targetId === draggedTreeId ? null : { targetId, top: over.rect.top, height: over.rect.height, folder: isFolderTarget };
      } else {
        listOverRef.current = null;
      }
      return;
    }

    if (draggedId.startsWith('subpage-drag:')) {
      spaceOverRef.current = null;
      setSpaceDropIndicator(null);
      listOverRef.current = null;
      setListDropIndicator(null);
      // Subpages panel only ever reorders against its own `subpage:` rows — no Lists there.
      const draggedDocId = draggedId.slice('subpage-drag:'.length);
      if (overId.startsWith('subpage:') && over.rect) {
        const targetId = overId.slice('subpage:'.length);
        docOverRef.current = targetId === draggedDocId ? null : { targetId, top: over.rect.top, height: over.rect.height };
      } else {
        docOverRef.current = null;
      }
      return;
    }

    if (draggedId.startsWith('spacedoc-drag:')) {
      spaceOverRef.current = null;
      setSpaceDropIndicator(null);
      // A Doc dragged from the sidebar can be hovering either another Doc (`spacedoc:`, either
      // tab) or a List (`list:`, only possible in the Tasks tab, where Lists and top-level Docs
      // render interleaved) — feed both refs identically; whichever component is actually
      // mounted (DocFolderTree.tsx reads docDropIndicator, FolderTree.tsx reads
      // listDropIndicator) picks up the one relevant to it, the other is simply unused.
      const draggedDocId = draggedId.slice('spacedoc-drag:'.length);
      if ((overId.startsWith('spacedoc:') || overId.startsWith('list:')) && over.rect) {
        const targetId = overId.startsWith('spacedoc:') ? overId.slice('spacedoc:'.length) : overId.slice('list:'.length);
        const next = targetId === draggedDocId ? null : { targetId, top: over.rect.top, height: over.rect.height };
        docOverRef.current = next;
        listOverRef.current = next;
      } else if (overId.startsWith('folder-drop:') && over.rect) {
        // A Folder in the Tasks-tab sidebar: next to it or into it, as for a List.
        docOverRef.current = null;
        listOverRef.current = { targetId: overId.slice('folder-drop:'.length), top: over.rect.top, height: over.rect.height, folder: true };
      } else {
        docOverRef.current = null;
        listOverRef.current = null;
      }
      return;
    }

    if (!draggedId.startsWith('space-drag:')) {
      spaceOverRef.current = null;
      setSpaceDropIndicator(null);
      docOverRef.current = null;
      setDocDropIndicator(null);
      listOverRef.current = null;
      setListDropIndicator(null);
      return;
    }
    docOverRef.current = null;
    setDocDropIndicator(null);
    listOverRef.current = null;
    setListDropIndicator(null);
    const spaceId = draggedId.slice('space-drag:'.length);

    if (overId.startsWith('space:')) {
      const targetId = overId.slice('space:'.length);
      if (targetId === spaceId || !over.rect) {
        spaceOverRef.current = null;
        setSpaceDropIndicator(null);
        return;
      }
      spaceOverRef.current = { mode: 'header', targetId, top: over.rect.top, height: over.rect.height };
      return;
    }

    let nestedTargetId: string | null = null;
    const allSpaces = workspaces.flatMap((w) => w.spaces);
    if (overId.startsWith('folder-drop:')) {
      const folderId = overId.slice('folder-drop:'.length);
      nestedTargetId = allSpaces.find((s) => s.folders.some((f) => f.id === folderId))?.id ?? null;
    } else if (overId.startsWith('list:')) {
      const listId = overId.slice('list:'.length);
      nestedTargetId = allSpaces.find((s) => s.lists.some((l) => l.id === listId))?.id ?? null;
    }
    if (!nestedTargetId || nestedTargetId === spaceId) {
      spaceOverRef.current = null;
      setSpaceDropIndicator(null);
      return;
    }
    spaceOverRef.current = { mode: 'nested', targetId: nestedTargetId };
  };

  // Continuous pointer tracking while a Space is being dragged — `onDragOver` alone only tells us
  // *which* row is closest, not where within it, so the above/below split is recomputed on every
  // real pointermove against whatever `handleTaskDragOver` last recorded.
  useEffect(() => {
    if (activeDragEntity?.kind !== 'space') return;
    const onPointerMove = (e: PointerEvent) => {
      const over = spaceOverRef.current;
      if (!over) {
        setSpaceDropIndicator(null);
        return;
      }
      if (over.mode === 'nested') {
        setSpaceDropIndicator({ targetId: over.targetId, position: 'below' });
        return;
      }
      const overCenterY = over.top + over.height / 2;
      setSpaceDropIndicator({ targetId: over.targetId, position: e.clientY < overCenterY ? 'above' : 'below' });
    };
    window.addEventListener('pointermove', onPointerMove);
    return () => window.removeEventListener('pointermove', onPointerMove);
  }, [activeDragEntity?.kind]);

  // Same continuous pointer tracking, scoped to standalone-Doc drags.
  useEffect(() => {
    if (activeDragEntity?.kind !== 'spacedoc') return;
    const onPointerMove = (e: PointerEvent) => {
      const over = docOverRef.current;
      if (!over) {
        setDocDropIndicator(null);
        return;
      }
      const overCenterY = over.top + over.height / 2;
      setDocDropIndicator({ targetId: over.targetId, position: e.clientY < overCenterY ? 'above' : 'below' });
    };
    window.addEventListener('pointermove', onPointerMove);
    return () => window.removeEventListener('pointermove', onPointerMove);
  }, [activeDragEntity?.kind]);

  // Same continuous pointer tracking, scoped to List drags — also runs during a Doc drag
  // (`spacedoc`), since Lists and top-level Docs render interleaved in this sidebar and a Doc
  // drag needs this same indicator when hovering a List row (handleTaskDragOver feeds
  // listOverRef for both cases — see its spacedoc-drag branch).
  useEffect(() => {
    if (activeDragEntity?.kind !== 'list' && activeDragEntity?.kind !== 'spacedoc' && activeDragEntity?.kind !== 'folder') return;
    const onPointerMove = (e: PointerEvent) => {
      const over = listOverRef.current;
      if (!over) {
        setListDropIndicator(null);
        return;
      }
      if (over.folder) {
        // A Folder's row in three: the top and bottom edges put the item next to the Folder, the
        // middle into it. Below an open Folder is its first child, so there the bottom means into.
        const rel = (e.clientY - over.top) / over.height;
        let position: 'above' | 'below' | 'inside' = rel < 0.28 ? 'above' : rel > 0.72 ? 'below' : 'inside';
        if (position === 'below' && !readCollapsedFolders().has(over.targetId)) position = 'inside';
        setListDropIndicator({ targetId: over.targetId, position });
        return;
      }
      const overCenterY = over.top + over.height / 2;
      setListDropIndicator({ targetId: over.targetId, position: e.clientY < overCenterY ? 'above' : 'below' });
    };
    window.addEventListener('pointermove', onPointerMove);
    return () => window.removeEventListener('pointermove', onPointerMove);
  }, [activeDragEntity?.kind]);

  const handleTaskDragEnd = (event: DragEndEvent) => {
    releaseDragScroll();
    const droppedSpaceIndicator = spaceDropIndicator;
    const droppedDocIndicator = docDropIndicator;
    const droppedListIndicator = listDropIndicator;
    const droppedTaskIndicator = taskDropIndicator;
    const droppedNestTarget = taskNestTargetId;
    const releasedAt = dragCardRef.current?.getBoundingClientRect();
    setActiveDragTask(null);
    setTaskNestTargetId(null);
    setTaskDropLine(null);
    setActiveDragEntity(null);
    setSpaceDropIndicator(null);
    spaceOverRef.current = null;
    setDocDropIndicator(null);
    docOverRef.current = null;
    setListDropIndicator(null);
    listOverRef.current = null;
    setTaskDropIndicator(null);
    taskOverRef.current = null;
    const { active, over } = event;
    const draggedId = active.id as string;

    // The insertion line decides a task reorder, BEFORE anything looks at dnd-kit's `over`.
    //
    // These are two different opinions about the same gesture and they do not always agree. The
    // line is drawn by this file's own pointer hit test, which deliberately probes 14px above and
    // below the pointer so that the GAP between two cards is a valid target — the gap being the one
    // place someone aiming "between two tasks" actually points, and the fix for having to be
    // absurdly precise. dnd-kit knows nothing about that probe: in the gap there is often no
    // droppable under the pointer at all, so `over` is null, and `if (!over) return` threw the drop
    // away one line before the indicator was ever consulted. On a wide board it could instead land
    // on the list droppable behind the rows, which routed the drop to moveTaskToList — the same
    // list it was already in, so nothing moved, and it still announced "Task moved" with an Undo.
    //
    // That is the "det kommer en undo valg, uten at noe faktisk har skjedd" from two rounds ago,
    // and it is why the order never survived a refresh: the reorder was never requested. Every
    // previous round fixed something real downstream of a call that was not being made.
    //
    // A non-null taskDropIndicator is itself proof this was a task drag — the effect that sets it
    // only runs while one is in flight — so no separate check is needed.
    if (droppedTaskIndicator && droppedTaskIndicator.targetId !== draggedId) {
      // The row lands from where its card was let go (TaskRow's landing glide); the reorder below is
      // shown at once, so the row is already in its new place for the glide to finish in.
      if (releasedAt) {
        setLandingTask({ id: draggedId, from: { left: releasedAt.left, top: releasedAt.top } });
        setTimeout(() => setLandingTask((l) => (l?.id === draggedId ? null : l)), 320);
      }
      if (droppedTaskIndicator.parentId !== undefined) {
        void moveTaskIntoLevel(draggedId, droppedTaskIndicator.parentId, droppedTaskIndicator.targetId, droppedTaskIndicator.position);
        return;
      }
      void reorderTaskRelativeTo(draggedId, droppedTaskIndicator.targetId, droppedTaskIndicator.position).then(
        (moved) => {
          if (moved) showUndoableToast('Task moved');
          else showToast('Couldn\u2019t reorder — tasks can only be reordered within the same list.');
        }
      );
      return;
    }

    if (!over) return;
    const overId = over.id as string;

    if (draggedId.startsWith('space-drag:')) {
      const spaceId = draggedId.slice('space-drag:'.length);
      // Drop exactly where the indicator last showed (handleTaskDragOver), rather than
      // re-deriving from `over` here — `over` alone can't tell "above" from "below", and for the
      // nested case (dragged past a tall Space's own Folder/List tree) can't tell which Space's
      // block it even belongs to without the same lookup handleTaskDragOver already did.
      if (droppedSpaceIndicator && droppedSpaceIndicator.targetId !== spaceId) {
        reorderSpaceRelativeTo(spaceId, droppedSpaceIndicator.targetId, droppedSpaceIndicator.position);
      }
      return;
    }

    if (draggedId.startsWith('person-drag:')) {
      const userId = draggedId.slice('person-drag:'.length);
      if (overId.startsWith('room-drop:')) {
        const target = overId.slice('room-drop:'.length);
        assignUserToRoom(userId, target === 'unassigned' ? null : target);
      }
      return;
    }

    // Reuses the same `room-drop:` droppable people drag onto (disambiguated by the dragged id's
    // prefix, same trick as every other reorder-vs-drop-target reuse in this app) — dropping a
    // Room onto another Room reorders them; the Unassigned tray isn't a valid reorder target.
    if (draggedId.startsWith('room-drag:')) {
      const roomId = draggedId.slice('room-drag:'.length);
      if (overId.startsWith('room-drop:')) {
        const targetId = overId.slice('room-drop:'.length);
        if (targetId !== 'unassigned' && targetId !== roomId) {
          const workspace = workspaces.find((w) => w.rooms.some((r) => r.id === roomId));
          if (workspace) reorderRoomSiblings(workspace, roomId, targetId);
        }
      }
      return;
    }

    // Sidebar tree reparenting (List/Folder dragged onto a Folder or a Space header) is a
    // completely different kind of drag from moving a task — dispatch on the id prefix.
    // (Both share this one DndContext: dnd-kit resolves useDraggable/useDroppable by nearest
    // ancestor DndContext, so a second nested context here would silently steal the existing
    // `list:`/`space:` task-drop targets instead of coexisting with them.)
    if (draggedId.startsWith('list-drag:') || draggedId.startsWith('folder-drag:')) {
      const isFolder = draggedId.startsWith('folder-drag:');
      const treeId = isFolder ? draggedId.slice('folder-drag:'.length) : draggedId.slice('list-drag:'.length);
      const allSpaces = workspaces.flatMap((w) => w.spaces);
      const space = allSpaces.find((s) => (isFolder ? s.folders.some((f) => f.id === treeId) : s.lists.some((l) => l.id === treeId)));
      if (!space) return;

      const dragged = { type: isFolder ? ('folder' as const) : ('list' as const), id: treeId };
      if (overId.startsWith('folder-drop:')) {
        const targetFolderId = overId.slice('folder-drop:'.length);
        // The target folder can live in a *different* Space than the one being dragged from —
        // search all Spaces, not just the source one, otherwise cross-Space moves silently do
        // nothing (this used to only ever look inside `space`, the source).
        const targetSpace = allSpaces.find((s) => s.folders.some((f) => f.id === targetFolderId));
        if (!targetSpace) return;
        // Next to the Folder from its row's edges, into it from the middle — where the indicator last
        // showed. Into it goes to the end of what is already there.
        const position = droppedListIndicator?.targetId === targetFolderId ? droppedListIndicator.position : 'inside';
        placeSidebarItem(space, dragged, targetSpace, { type: 'folder', id: targetFolderId }, position);
      } else if (overId.startsWith('list:') || overId.startsWith('spacedoc:')) {
        // Next to a List or Doc row, in any Space. A List row has no inside, so this is always a
        // place in the order (`list:` is also a task-drop target, which means nothing for a tree drag).
        const isDocTarget = overId.startsWith('spacedoc:');
        const targetId = overId.slice(overId.indexOf(':') + 1);
        const targetSpace = allSpaces.find((s) => (isDocTarget ? s.spaceDocs.some((d) => d.id === targetId) : s.lists.some((l) => l.id === targetId)));
        if (targetSpace) {
          const indicated = droppedListIndicator?.targetId === targetId ? droppedListIndicator.position : 'below';
          placeSidebarItem(space, dragged, targetSpace, { type: isDocTarget ? 'doc' : 'list', id: targetId }, indicated === 'above' ? 'above' : 'below');
        }
      } else if (overId.startsWith('space:')) {
        const targetSpaceId = overId.slice('space:'.length);
        const targetSpace = allSpaces.find((s) => s.id === targetSpaceId);
        if (!targetSpace) return;
        if (isFolder) moveFolder(space.id, treeId, null, targetSpace.id);
        else moveList(space.id, treeId, null, targetSpace.id);
      }
      return;
    }

    // Same reorder concept from the DocSubpagesPanel side panel, under its own distinct id prefix
    // (see that component's own comment on why it can't share the sidebar's ids) — only supports
    // sibling reorder via `subpage:`, since that panel never renders a docfolder-drop/Space target.
    if (draggedId.startsWith('subpage-drag:')) {
      const treeId = draggedId.slice('subpage-drag:'.length);
      const space = workspaces.flatMap((w) => w.spaces).find((s) => s.spaceDocs.some((d) => d.id === treeId));
      if (!space || !overId.startsWith('subpage:')) return;
      const targetDocId = overId.slice('subpage:'.length);
      if (targetDocId !== treeId && space.spaceDocs.some((d) => d.id === targetDocId)) {
        const position = droppedDocIndicator?.targetId === targetDocId ? droppedDocIndicator.position : 'below';
        reorderSpaceDocRelativeTo(space, treeId, targetDocId, position);
      }
      return;
    }

    // Docs tab's DocFolder/Doc tree reparenting — structurally identical to the List/Folder
    // branch above, with its own distinct id prefixes (docfolder-drag:/docfolder-drop:/spacedoc:)
    // so the two trees' ids never collide, even though they never render at the same time.
    if (draggedId.startsWith('spacedoc-drag:') || draggedId.startsWith('docfolder-drag:')) {
      const isDocFolder = draggedId.startsWith('docfolder-drag:');
      const treeId = isDocFolder ? draggedId.slice('docfolder-drag:'.length) : draggedId.slice('spacedoc-drag:'.length);
      const allSpaces = workspaces.flatMap((w) => w.spaces);
      const space = allSpaces.find((s) => (isDocFolder ? s.docFolders.some((f) => f.id === treeId) : s.spaceDocs.some((d) => d.id === treeId)));
      if (!space) return;

      if (overId.startsWith('docfolder-drop:')) {
        const targetFolderId = overId.slice('docfolder-drop:'.length);
        const targetSpace = allSpaces.find((s) => s.docFolders.some((f) => f.id === targetFolderId));
        if (!targetSpace) return;
        if (isDocFolder) {
          if (targetSpace.id === space.id && (targetFolderId === treeId || isDescendantOfDocFolder(space, targetFolderId, treeId))) return;
          const dragged = space.docFolders.find((f) => f.id === treeId);
          const target = targetSpace.docFolders.find((f) => f.id === targetFolderId);
          if (dragged && target && targetSpace.id === space.id && dragged.parentId === target.parentId) {
            reorderDocFolderSiblings(space, treeId, targetFolderId);
          } else {
            moveDocFolder(space.id, treeId, targetFolderId, targetSpace.id);
          }
        } else {
          moveSpaceDoc(space.id, treeId, targetFolderId, targetSpace.id);
        }
      } else if (overId.startsWith('folder-drop:') && !isDocFolder) {
        // A Doc dropped onto a real Folder (`folder-drop:` target, the same droppable Lists use) —
        // independent from the docfolder-drop: branch above (which moves between DocFolders, the
        // Docs tab's own tree). Mirrors the list-drag/folder-drag branch's own folder-drop
        // handling: search all Spaces for the target, not just the source, so a cross-Space move
        // works too.
        const targetFolderId = overId.slice('folder-drop:'.length);
        const targetSpace = allSpaces.find((s) => s.folders.some((f) => f.id === targetFolderId));
        const position = droppedListIndicator?.targetId === targetFolderId ? droppedListIndicator.position : 'inside';
        if (targetSpace) placeSidebarItem(space, { type: 'doc', id: treeId }, targetSpace, { type: 'folder', id: targetFolderId }, position);
      } else if (overId.startsWith('list:') && !isDocFolder) {
        // A Doc dropped onto a List (`list:` target) — only possible in the Tasks-tab sidebar,
        // where Lists and top-level Docs render interleaved. Goes through the same combined
        // List+Doc ordering as a List-onto-Doc drop (see the list-drag branch above), rather than
        // reorderSpaceDocRelativeTo (which only knows about Docs, not the Lists interleaved
        // between them).
        const targetListId = overId.slice('list:'.length);
        const targetSpace = allSpaces.find((s) => s.lists.some((l) => l.id === targetListId));
        if (targetSpace) {
          const position = droppedListIndicator?.targetId === targetListId && droppedListIndicator.position === 'above' ? 'above' : 'below';
          placeSidebarItem(space, { type: 'doc', id: treeId }, targetSpace, { type: 'list', id: targetListId }, position);
        }
      } else if (overId.startsWith('spacedoc:') && !isDocFolder) {
        const targetDocId = overId.slice('spacedoc:'.length);
        // Search all Spaces for the target, not just the source one — same reasoning as every
        // other cross-Space drop in this file; previously scoped to `space.spaceDocs` only, so a
        // Doc dropped onto another Doc in a *different* Space silently did nothing.
        const targetSpace = allSpaces.find((s) => s.spaceDocs.some((d) => d.id === targetDocId));
        // Drop exactly where the indicator last showed, same as Space reordering — `over` alone
        // can't distinguish "insert before" from "insert after" the target row.
        if (targetDocId !== treeId && targetSpace) {
          const position = droppedDocIndicator?.targetId === targetDocId ? droppedDocIndicator.position : 'below';
          // The `spacedoc:` id is shared by both DocFolderTree.tsx (Docs tab — folderId/DocFolder
          // is the right axis) and FolderTree.tsx (Tasks tab — boardFolderId is) — `activeView`
          // picks the one actually relevant here, since only one of those trees is ever mounted at
          // once. Tasks-tab reuses placeSidebarItem (already boardFolderId-aware, same
          // function the list: branch above already uses) rather than a parallel duplicate.
          if (activeView === 'docs') {
            reorderSpaceDocRelativeTo(space, treeId, targetDocId, position, targetSpace);
          } else {
            placeSidebarItem(space, { type: 'doc', id: treeId }, targetSpace, { type: 'doc', id: targetDocId }, position);
          }
        }
      } else if (overId.startsWith('space:')) {
        const targetSpaceId = overId.slice('space:'.length);
        const targetSpace = allSpaces.find((s) => s.id === targetSpaceId);
        if (!targetSpace) return;
        if (isDocFolder) moveDocFolder(space.id, treeId, null, targetSpace.id);
        else moveSpaceDoc(space.id, treeId, null, targetSpace.id);
      }
      return;
    }

    if (overId.startsWith('task:')) {
      const targetId = overId.slice('task:'.length);
      // A visible insertion line means the finger was near an edge: reorder. No line means the
      // middle of the row: nest, exactly as before.
      // No indicator by this point means the pointer was in the middle band of a row, which is
      // nesting's territory — see the drop-indicator effect for the split.
      // Only when holding still over its middle chose it (the drop-target effect): a drop over a
      // row with no line and no highlight is a drop where it already was.
      if (targetId !== draggedId && droppedNestTarget === targetId) {
        const target = tasks.find((t) => t.id === targetId);
        const nestDone = Promise.resolve(optimisticSetParent(draggedId, targetId));
        // Named, not a generic "Moved": dropping a task onto another one turns it into a subtask,
        // which is a bigger change than the gesture suggests and is the single most common thing
        // to do by accident here.
        void nestDone.then(() =>
          showUndoableToast(target ? `Made a subtask of "${target.title}"` : 'Made a subtask')
        );
      }
    } else if (overId.startsWith('list:')) {
      void Promise.resolve(moveTaskToList(draggedId, overId.slice('list:'.length))).then(() =>
        showUndoableToast('Task moved')
      );
    } else if (overId.startsWith('folder-drop:') || overId.startsWith('space:')) {
      // Dropping a task onto a Folder/Space (rather than a specific List) has no single obvious
      // destination when there's more than one List recursively inside — rather than silently
      // guessing "whichever one happened to come first," offer a small picker (labeled with each
      // List's folder path) so the drop actually lands where the user meant. If there's exactly
      // one List, skip the picker and just use it — no need to ask when there's no real choice.
      const isFolder = overId.startsWith('folder-drop:');
      const targetId = isFolder ? overId.slice('folder-drop:'.length) : overId.slice('space:'.length);
      const space = isFolder
        ? workspaces.flatMap((w) => w.spaces).find((s) => s.folders.some((f) => f.id === targetId))
        : workspaces.flatMap((w) => w.spaces).find((s) => s.id === targetId);
      const targetName = isFolder
        ? workspaces.flatMap((w) => w.spaces).flatMap((s) => s.folders).find((f) => f.id === targetId)?.name
        : space?.name;
      const listIds = space ? collectListIdsUnder(space, isFolder ? targetId : null) : [];
      if (listIds.length === 0) {
        showToast(`"${targetName ?? (isFolder ? 'This folder' : 'This space')}" has no list yet — add one before moving tasks in here.`);
      } else if (listIds.length === 1) {
        moveTaskToList(draggedId, listIds[0]);
      } else if (space) {
        const rect = active.rect.current.translated;
        setTaskListPicker({
          x: rect ? rect.left : 200,
          y: rect ? rect.top : 200,
          taskId: draggedId,
          options: listIds.map((id) => ({ id, label: listPathLabel(space, id) })),
        });
      }
    }
  };

  const [folderToDelete, setFolderToDelete] = useState<HierarchyFolder | null>(null);

  // Jumping from a clicked @-mention chip — mirrors CommandPalette's activate() exactly (same
  // setter calls, same order for the 'doc' case) so a mention lands wherever the search palette
  // would've taken you for the same entity.
  // Registered below so a mention chip anywhere — including inside a chat message, which this page
  // does not pass props to — can reach it. See lib/mentionJump.ts.
  const jumpToMention = (kind: MentionKind, id: string) => {
    if (kind === 'task') {
      setModalTaskStack([id]);
    } else if (kind === 'doc') {
      const doc = workspaces.flatMap((w) => w.spaces).flatMap((s) => s.spaceDocs).find((d) => d.id === id);
      const space = workspaces.flatMap((w) => w.spaces).find((s) => s.spaceDocs.some((d) => d.id === id));
      if (!doc || !space) return;
      setActiveView('docs');
      setNavigation(space.id, []);
      setDocsNavigation(doc.folderId, id);
    } else if (kind === 'file') {
      // Opens the file itself. Not the task it hangs off: someone tapping a file chip wants the
      // file, and the task is one more hop away either way (its name is on the chip's own subtitle
      // in the picker, and in the Files list it came from).
      const found = tasks.flatMap((t) => t.attachments ?? []).find((a) => a.id === id);
      if (found) {
        setPreviewFile({ url: found.url, fileName: found.fileName, kind: found.kind, byteSize: found.byteSize });
      }
    } else if (kind === 'user') {
      // Open the conversation, not their Office page.
      //
      // Naming someone in a message is an act of talking to them, so the useful next step is talking
      // to them — not a profile screen. It was the Office page because that was the only per-person
      // screen when mentions were built; Office is no longer even in the desktop rail, so the chip
      // was landing people on a surface they otherwise never see.
      //
      // createOrOpenDM is idempotent: it opens the existing conversation or makes one. Where there
      // is no shared workspace and no connection the server refuses, and this quietly does nothing
      // rather than pretending — offering to connect from here is a real feature and belongs with
      // Connections, not smuggled into a tap on a chip.
      void handleStartDMFromOffice(id);
    }
  };

  // ---- Docs (live collaborative content via CollabDocEditor; title is still a plain field) ----
  const captureDocEditBaseline = () => {
    const doc = activeTaskDocs.find((d) => d.id === shownDocId);
    if (doc) docEditBaselineRef.current = { docId: doc.id, title: doc.title, content: doc.content };
  };

  // Fires at most once per edit session (bounded by this editor instance's own focus→blur), for
  // whichever of title/content actually changed. `liveText` is this browser tab's own current
  // text, passed by CollabDocEditor's onEditorBlur — under real concurrent editing, two people
  // blurring around the same moment can now log two sessions instead of one; inherent to moving
  // from a single shared field to a multi-writer document, not a regression to fix.
  const commitDocEditActivity = (liveText?: string) => {
    useHistoryStore.getState().endCoalesce();
    const baseline = docEditBaselineRef.current;
    const doc = activeTaskDocs.find((d) => d.id === shownDocId);
    if (!baseline || !doc || baseline.docId !== doc.id || !activeModalTaskId) return;
    if (doc.title !== baseline.title) {
      logActivity(activeModalTaskId, `Dokument omdøpt til «${doc.title}»`, 'docEdited');
    }
    // Edits to the text are logged by the collab server, with what changed and who changed it
    // (server/collabServer.ts logTaskDocEdit) — logging them here too would say it twice.
    docEditBaselineRef.current = { docId: doc.id, title: doc.title, content: liveText ?? baseline.content };
  };

  const handleNewDoc = async () => {
    if (!activeModalTaskId) return;
    const doc = await createDoc(activeModalTaskId);
    if (doc) {
      setTaskDocClosed(activeModalTaskId, false);
      setActiveDocId(doc.id);
    }
  };

  const docSensors = useSensors(useSensor(PointerSensor, { activationConstraint: { distance: 5 } }));

  const handleDocDragEnd = (event: DragEndEvent) => {
    const { active, over } = event;
    if (!over || active.id === over.id || !activeModalTaskId) return;
    const ids = activeTaskDocs.map((d) => d.id);
    const oldIndex = ids.indexOf(active.id as string);
    const newIndex = ids.indexOf(over.id as string);
    if (oldIndex === -1 || newIndex === -1) return;
    reorderDocs(activeModalTaskId, arrayMove(ids, oldIndex, newIndex));
  };

  // ---- Docs tab: full-page editor — live collaborative content via CollabDocEditor ----
  const activeStandaloneDoc = currentSpace?.spaceDocs.find((d) => d.id === activeStandaloneDocId) ?? null;

  // Doc-ancestor breadcrumb (Space > [DocFolder chain, if the root ancestor lives in one] > Doc >
  // ... > current doc) — built entirely from the already-loaded spaceDocs/docFolders, same
  // parentId-walk technique DocsBrowser.tsx already uses for its own Space > DocFolder trail, no
  // extra fetch needed either way.
  const docBreadcrumb = useMemo(() => {
    if (!currentSpace || !activeStandaloneDoc) return { folderChain: [] as HierarchyDocFolder[], docChain: [] as TaskDoc[] };
    const docChain: TaskDoc[] = [];
    let docCursor: TaskDoc | null = activeStandaloneDoc;
    while (docCursor) {
      docChain.unshift(docCursor);
      const parentId: string | null = docCursor.parentId;
      docCursor = parentId ? currentSpace.spaceDocs.find((d) => d.id === parentId) ?? null : null;
    }
    const rootDoc = docChain[0];
    const folderChain: HierarchyDocFolder[] = [];
    let folderCursor = rootDoc?.folderId ? currentSpace.docFolders.find((f) => f.id === rootDoc.folderId) ?? null : null;
    while (folderCursor) {
      folderChain.unshift(folderCursor);
      const parentId: string | null = folderCursor.parentId;
      folderCursor = parentId ? currentSpace.docFolders.find((f) => f.id === parentId) ?? null : null;
    }
    return { folderChain, docChain };
  }, [currentSpace, activeStandaloneDoc]);

  // The "book" this doc belongs to is rooted at docBreadcrumb.docChain[0] (already walked all the
  // way up). Every page in the book is reachable as some depth of descendant of that root, so
  // checking the root's own direct children is enough to know whether the book has any pages
  // beyond a lone empty doc — no separate recursive count needed.
  const docBookRoot = docBreadcrumb.docChain[0] ?? null;
  const docBookHasPages = !!(currentSpace && docBookRoot && getChildDocs(currentSpace, docBookRoot.id).length > 0);

  if (isLoading) {
    // The boot screen (components/BootScreen.tsx) while the first data loads; after that the same
    // screen stays over the app as an overlay until the intro has had its time (see bootDone).
    return <BootScreen />;
  }

  const activeModalTask = activeModalTaskId ? tasks.find((t) => t.id === activeModalTaskId) ?? null : null;
  // Archived (done) subtasks stay out of the list, same as the main Task list already does for
  // top-level tasks (filteredTasks' own `!!task.archived === showArchived` filter) — this list had
  // no such filter at all, so marking a subtask done just left it sitting there, green, forever,
  // instead of disappearing the way checking off a normal task does.
  // Sorted, which it was not — and that was the whole of "subtasks cannot be reordered".
  //
  // Three rounds went into the drag: which rows count as siblings, how wide the drop bands are,
  // which gap the indicator names. All of that was working. The reorder wrote the new positions to
  // the server and the store, and then this line rendered the subtasks in whatever order `tasks`
  // happened to hold — so nothing moved, in a way that survived a refresh and looked exactly like
  // the drag having failed. An undo toast appeared, correctly, for a move that had really happened
  // and was simply never displayed.
  //
  // The lesson is the expensive one: the board sorts by `order` right here in filteredTasks, and
  // this list is the board's own rows rendered a second time. A second copy of a list is a second
  // place the sort has to live, and it was never asked for.
  const currentSubtasks = activeModalTask
    ? tasks
        .filter((t) => t.parentId === activeModalTask.id && !t.archived)
        .sort((a, b) => (a.order ?? 0) - (b.order ?? 0) || new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime())
    : [];
  const activeComments = activeModalTask ? comments[activeModalTask.id] || [] : [];
  // A Doc's own Lists are not offered as somewhere to move a task — except the one it is already in.
  const allListsFlat = workspaces.flatMap((ws) =>
    ws.spaces.flatMap((s) => s.lists.filter((l) => !l.docId || l.id === activeModalTask?.listId).map((l) => ({ ...l, spaceName: s.name })))
  );

  // The task's own Space (via its List) — scopes the "Link existing doc" picker to standalone
  // docs from the same Space, rather than an overwhelming cross-Space list.
  const activeModalTaskSpace = activeModalTask
    ? workspaces.flatMap((w) => w.spaces).find((s) => s.lists.some((l) => l.id === activeModalTask.listId))
    : null;
  const linkableSpaceDocs = activeModalTaskSpace ? activeModalTaskSpace.spaceDocs.filter((d) => d.taskId === null) : [];

  // Reverse picker: Tasks in the current Space, for linking an existing Task onto a standalone
  // doc from the Docs tab side. Same Space-scoping rationale as linkableSpaceDocs above.
  const linkableTasks = currentSpace
    ? tasks.filter((t) => !t.archived && collectListIdsUnder(currentSpace, null).includes(t.listId))
    : [];

  // Stable serialization of the selected List set — order-independent so toggling the same
  // Lists in a different click order doesn't spuriously read as "different navigation."
  const activeListIdsKey = [...activeListIds].sort().join(',');

  // Only changes on actual navigation (space/list/archive/modal open) — used as the
  // AnimatePresence key so rows don't play a false disintegrate/slide-in animation
  // when we're just switching which list of tasks is shown.
  const taskListNavKey = `${activeSpaceId}|${activeListIdsKey}|${showArchived}|${modalTaskStack.length > 0}`;


  // Scopes TaskRow's shared layoutId to the current Space/List — Framer Motion matches
  // layoutId globally, so without this a task visible in two different nav contexts
  // (e.g. "Everything" and its own List) would FLIP-animate between their screen
  // positions when switching views instead of just snapping. Same task id, same nav
  // context (e.g. clicking a row open) still shares an id, so the row-into-modal
  // expand animation is unaffected.
  const navScope = `${activeSpaceId}|${activeListIdsKey}`;

  // The two context screens, extracted from the view switch below so the SAME element can also be
  // rendered as the layer a push slides away from. That layer is the whole point: the board push
  // was built for a world where a Spaces drawer stays mounted underneath and slides a third of the
  // way left, and the contexts layout had nothing underneath at all — so every navigation out of
  // Home or Office animated the arriving page in over a blank screen. Reported every round since
  // the layout went in, in the same words each time: "det blir blankt, og så kommer animasjonen
  // inn fra høyre".
  const homeContextEl = (
              <HomeContext
                tab={homeTab}
                openSpaceIds={openContextSpaceIds}
                openFolderIds={openContextFolderIds}
                onToggleSpace={(id) => toggleInSet(setOpenContextSpaceIds, id)}
                onToggleFolder={(id) => toggleInSet(setOpenContextFolderIds, id)}
                onTabChange={setHomeTab}
                spaces={personalWorkspace?.spaces ?? []}
                dms={chatDms.map((d) => {
                  const others = (d.members ?? []).map((m) => m.user).filter((u) => u.id !== currentUserId);
                  const first = others[0];
                  return {
                    id: d.id,
                    label: others.map((u) => u.name).join(', ') || 'Just you',
                    initials: first?.initials ?? '?',
                    color: first?.color ?? '#6366f1',
                    unreadCount: d.unreadCount,
                  };
                })}
                // Everyone you share a workspace with and have no conversation with yet. The
                // answer to "who can I talk to" that needs nobody to type a name.
                suggestions={users
                  .filter((u) => u.id !== currentUserId)
                  .filter(
                    (u) =>
                      !chatDms.some((d) => (d.members ?? []).some((m) => m.user.id === u.id))
                  )
                  .slice(0, 4)
                  .map((u) => ({
                    id: u.id,
                    name: u.name,
                    initials: u.initials,
                    color: u.color,
                    reason: currentWorkspace?.name ? `Works in ${currentWorkspace.name}` : 'In your workspace',
                  }))}
                onSelectSpace={(spaceId) => {
                  startContextPush('forward', 'home');
                  setModalTaskStack([]);
                  setNavigation(spaceId, []);
                  setActiveView('board');
                }}
                onSelectList={(spaceId, listId) => {
                  startContextPush('forward', 'home');
                  setModalTaskStack([]);
                  setNavigation(spaceId, [listId]);
                  setActiveView('board');
                }}
                onSpaceMenu={(x, y, space) => setSpaceMenu({ x, y, space })}
                onFolderMenu={(x, y, folder) => setFolderMenu({ x, y, folder })}
                onListMenu={(x, y, list, spaceId) => setListMenu({ x, y, list, spaceId })}
                onSelectDoc={(spaceId, docId) => {
                  startContextPush('forward', 'home');
                  setModalTaskStack([]);
                  setNavigation(spaceId, []);
                  setDocsNavigation(null, docId);
                  setActiveView('board');
                }}
                onSelectDm={(channelId) => openConversationFromContext(channelId, 'home')}
                onStartDm={(userId) => void handleStartDMFromOffice(userId)}
                onCreateSpace={(name) => {
                  if (personalWorkspace) createSpace(personalWorkspace.id, name);
                }}
              />
  );

  const officeContextEl = (
              <OfficeContext
                onOpenWiki={currentWorkspace?.wikiEnabled ? () => setActiveView('wiki') : undefined}
                showArchived={showArchived}
                onToggleArchive={() => setShowArchived(!showArchived)}
                tab={officeTab}
                openSpaceIds={openContextSpaceIds}
                openFolderIds={openContextFolderIds}
                onToggleSpace={(id) => toggleInSet(setOpenContextSpaceIds, id)}
                onToggleFolder={(id) => toggleInSet(setOpenContextFolderIds, id)}
                onTabChange={setOfficeTab}
                spaces={currentWorkspace?.spaces ?? []}
                rooms={currentWorkspace?.rooms ?? []}
                channels={(activeWorkspaceId ? chatChannelsByWorkspace[activeWorkspaceId] ?? [] : []).map((c) => ({
                  id: c.id,
                  name: c.name ?? '',
                  unreadCount: c.unreadCount,
                }))}
                occupantsByRoom={(currentWorkspace?.rooms ?? []).reduce<Record<string, { id: string; initials: string; color: string }[]>>(
                  (acc, room) => {
                    acc[room.id] = users
                      .filter((u) => u.roomId === room.id)
                      .map((u) => ({ id: u.id, initials: u.initials, color: u.color }));
                    return acc;
                  },
                  {}
                )}
                onSelectSpace={(spaceId) => {
                  startContextPush('forward', 'office');
                  setModalTaskStack([]);
                  setNavigation(spaceId, []);
                  setActiveView('board');
                }}
                onSelectList={(spaceId, listId) => {
                  startContextPush('forward', 'office');
                  setModalTaskStack([]);
                  setNavigation(spaceId, [listId]);
                  setActiveView('board');
                }}
                onSpaceMenu={(x, y, space) => setSpaceMenu({ x, y, space })}
                onFolderMenu={(x, y, folder) => setFolderMenu({ x, y, folder })}
                onListMenu={(x, y, list, spaceId) => setListMenu({ x, y, list, spaceId })}
                onSelectDoc={(spaceId, docId) => {
                  startContextPush('forward', 'office');
                  setModalTaskStack([]);
                  setNavigation(spaceId, []);
                  setDocsNavigation(null, docId);
                  setActiveView('board');
                }}
                onSelectRoom={setActiveOfficeRoomId}
                onSelectChannel={(channelId) => openConversationFromContext(channelId, 'office')}
                onCreateSpace={(name) => {
                  if (currentWorkspace) createSpace(currentWorkspace.id, name);
                }}
              />
  );

  return (
    <DndContext
      sensors={taskSensors}
      // pointerWithin first, closestCenter only as a fallback.
      //
      // closestCenter compares the dragged item's centre to each droppable's CENTRE, and that stops
      // being a sensible measure the moment droppables differ wildly in width. The board is full
      // width now, so a task row's centre sits in the middle of a very wide area — while a List in
      // the narrow sidebar has its centre near the left edge. Dragging a task near the left of the
      // list therefore resolved to a sidebar item, which is exactly what was reported: the Spaces
      // tree highlighting while dragging among tasks.
      //
      // pointerWithin asks the only question that matters here — what is the pointer actually over —
      // and falls back to centres when it is over nothing, which is what keeps dropping onto the
      // tree's gaps working.
      collisionDetection={(args) => {
        const within = pointerWithin(args);
        return within.length > 0 ? within : closestCenter(args);
      }}
      onDragStart={handleTaskDragStart}
      onDragOver={handleTaskDragOver}
      onDragEnd={handleTaskDragEnd}
      onDragCancel={releaseDragScroll}
    >
    {/* select-none here is app-wide (mostly buttons/rows/drag targets, not prose) — CSS
        user-select is inherited, so any real copyable text content (chat messages, task
        descriptions, comments, etc.) needs its own explicit `select-text` to opt back in, or it
        silently can't be highlighted at all. See ChatPanel.tsx/ChatThreadPanel.tsx's message
        body divs for the pattern. */}
    {/* h-dvh, not h-screen (100vh) — on mobile, 100vh is sized against the browser's *largest*
        possible viewport (address bar hidden), not the currently visible one, so with the
        address bar showing, a 100vh-tall root pushes its last flex child (the mobile bottom nav)
        below the actual visible fold, requiring a scroll to reach it. `dvh` tracks the real
        visible viewport and updates as the browser chrome shows/hides — the standard fix for
        exactly this class of "have to scroll to see the bottom bar" mobile-web bug. */}
    <div className="siqt-app-shell flex flex-col h-dvh bg-neutral-950 text-neutral-100 font-sans overflow-hidden select-none">
      {/* Star dust, drawn once for the whole app: the Planner's long-press and a doc checklist's tick. */}
      <PuffHost />
      <UpdateReloader />
      <AnimatePresence>
        {isMobile && taskComposerOpen && activeView === 'board' && (
          <TaskCreateSheet
            key="task-create-sheet"
            defaultListId={[...activeListIds][0] ?? currentSpace?.lists.find((l) => !l.archived && !l.docId)?.id ?? null}
            onCreate={(t) => void createTaskFromSheet(t)}
            onClose={() => setTaskComposerOpen(false)}
          />
        )}
      </AnimatePresence>
      {/* A first List used to open with a slight hitch, and every later one smoothly ("første gang jeg
          går inn i lista så hakker den … men etter den første, er den smooth"): the first time task
          cards are drawn, all of their code runs for the first time. While the intro covers the
          screen, a handful of cards are drawn once out of sight and thrown away, so that first run has
          already happened by the time a List is opened. Their own DndContext keeps them from
          registering as drag targets beside the real cards. */}
      {!bootDone && isMobile && tasks.length > 0 && (
        <div aria-hidden className="fixed top-0 left-[-10000px] w-[380px] pointer-events-none" style={{ visibility: 'hidden' }}>
          <DndContext>
            {tasks.slice(0, 6).map((t) => (
              <TaskRow
                key={t.id}
                task={t}
                navScope="warmup"
                onOpen={() => {}}
                columns={activeColumns}
                gridTemplate={rowGridTemplate}
                statuses={statuses}
                animateEntrance={false}
              />
            ))}
          </DndContext>
        </div>
      )}
      <AnimatePresence>
        {!bootDone && (
          <motion.div
            key="boot-overlay"
            className="fixed inset-0 z-[300]"
            exit={{ opacity: 0 }}
            transition={{ duration: 0.5, ease: 'easeOut' }}
          >
            <BootScreen />
          </motion.div>
        )}
      </AnimatePresence>
      {/* ================= TOP BAR — workspace + search, so the icon rail/sidebar below don't
          have to carry that weight themselves (previously both lived stacked at the very top
          of the sidebar, which read as cramped). ================= */}
      {/* The height is 3.5rem *plus* the top safe area, not a flat h-14. In the Android app the
          WebView draws edge-to-edge — targetSdkVersion 35 (Android 15) makes that mandatory, not
          optional — so without this the title sits underneath the status bar and collides with the
          clock. Reported on device: "sidenavnet er så høyt oppe at det går bak klokka."
          This never showed up on the web because the browser's own URL bar supplied the clearance
          for free, which is also why `safe-area-inset-bottom` was already handled all over this
          codebase while the *top* inset appeared literally nowhere.
          Padding rather than margin, so the header's background still extends behind the status
          bar instead of leaving a bare strip above it. Both values are needed together: h-14 alone
          would keep the box the same height and merely squash its contents, since Tailwind sets
          border-box. Resolves to plain 3.5rem everywhere `env()` is 0 — desktop, and any browser. */}
      {/* The title row travels with the page, driven by the same controls as <main>.
          
          It sits outside <main>, so until now it was the one band that did not move: the outgoing
          title slid away with the drawer while the incoming one simply appeared underneath.
          Reported as the arriving title fading in rather than sliding — "burde ikke den også være
          med skyvinga?". One animation driving two elements is what keeps them in step; giving the
          header its own would be two things that agree until someone changes one of them.
          
          `relative` is permanent and inert; the zIndex below needs a positioned element to apply
          to, and matching <main>'s z-40 while moving is what puts both above the drawer. Checked
          for `position: fixed` descendants before wrapping it, as ever — there are none. */}
      <motion.header
        // See parkBoard for why this is here.
        initial={{ transform: 'none' }}
        animate={boardPushControls}
        // willChange for the length of the push only: its own layer before the movement starts,
        // rather than one the browser has to build on the first moving frame.
        style={{ zIndex: boardPushing ? 40 : undefined, willChange: boardPushing ? 'transform' : undefined }}
        // px-5 on mobile, px-3 from md up: the title sat noticeably closer to the edge than anything
        // below it, which reads as the page starting before its own margin does.
        className="relative h-[calc(3.5rem+env(safe-area-inset-top))] pt-[env(safe-area-inset-top)] shrink-0 border-b-0 md:border-b border-neutral-800/80 bg-neutral-950 flex items-center px-5 md:px-3 gap-4"
      >
        {/* Workspace name/switcher is desktop-only now — mobile switches workspace from the
            popup menu's own "Workspace" section (AppLauncherGrid.tsx) instead, per explicit
            feedback that having it in both places (top bar AND the popup) was one too many. The
            "S" brand mark itself is desktop-only too now — mobile shows the current view's own
            name instead ("Planner"/"Chat"/"My Tasks"/etc, same labels the breadcrumb already
            uses), matching MobileSpacesSheet's own title-on-the-left header shape so every mobile
            screen's top bar reads consistently instead of a plain logo everywhere except Spaces. */}
        <div className="flex items-center gap-2 shrink-0 md:w-64">
          <SiqtMark className="hidden md:block w-8 h-8" />
          {/* The mobile title. In the new layout it also says which context you are in, and in
              Office it is the workspace switcher itself — the single most-used control in the app
              by the user's own account ("alfa og omega"), so it is one tap from anywhere rather
              than folded into a settings panel, which is where I first proposed putting it. */}
          {/* Home's title and the classic layout's view title. Office's own title is NOT here — it
              is the popover's anchor below, which is the whole point: the dropdown has to be
              attached to the button you actually press. It used to anchor to the desktop-only
              button further along this row, which is `hidden md:flex` — invisible on a phone but
              still occupying a zero-width spot in the middle of the header, so the menu lined
              itself up with nothing, halfway across the screen. Reported as it looking crooked. */}
          {useContexts && isMobile ? (
            inOfficeContext ? null : (
              <span className="md:hidden text-lg font-semibold text-app-strong shrink-0">
                {/* "Home" only when you are actually on Home. A launcher screen gets its own name —
                    it is a place you navigated to, and labelling it Home says the opposite. */}
                {DEEP_LAUNCHER_VIEWS.includes(activeView) ? mobileHeaderTitle : 'Me'}
              </span>
            )
          ) : (
            <span className="md:hidden text-lg font-semibold text-app-strong shrink-0">{mobileHeaderTitle}</span>
          )}
          <FloatingPopover
            open={workspaceSwitcherOpen}
            onClose={() => {
              setWorkspaceSwitcherOpen(false);
              setCreatingWorkspace(false);
            }}
            // Card language, matching the sheets and the context screens rather than the flat
            // bordered box this used to be: a real radius, room to breathe, and rows big enough to
            // hit. It is a menu you open with a thumb on a phone, not a desktop dropdown.
            panelClassName="w-[17rem] max-w-[calc(100vw-24px)] bg-neutral-900 border border-neutral-800 rounded-2xl shadow-2xl p-1.5 max-h-[70vh] overflow-y-auto"
            anchor={
              <>
              {/* The mobile switcher: the workspace's NAME and a chevron, and nothing else — the
                  mark has moved to the right of this bar, where Home keeps your avatar. That gives
                  both contexts the same shape: the left says where you are, the right is the
                  identity of the place. Keeping the mark here as well made Office's left side
                  visibly heavier than Home's, for no information Home does not also carry. */}
              {useContexts && isMobile && inOfficeContext && (
                <button
                  onClick={() => {
                    hapticTap();
                    setWorkspaceSwitcherOpen((o) => !o);
                  }}
                  className="md:hidden flex items-center gap-1 min-w-0 shrink cursor-pointer rounded-lg -mx-1 px-1 py-0.5 transition duration-100 active:bg-neutral-800/70"
                  title="Switch workspace"
                >
                  <span className="text-lg font-semibold text-app-strong truncate">
                    {currentWorkspace?.name ?? 'No workspace'}
                  </span>
                  <ChevronDown className="w-4 h-4 text-neutral-500 shrink-0" />
                  {memberInvitesIncoming.length > 0 && (
                    <span className="shrink-0 min-w-[16px] h-4 px-1 rounded-full bg-red-500 text-white text-[9px] font-bold flex items-center justify-center leading-none">
                      {memberInvitesIncoming.length}
                    </span>
                  )}
                </button>
              )}
              <button
                onClick={() => setWorkspaceSwitcherOpen((o) => !o)}
                className="hidden md:flex min-w-0 flex-1 items-center justify-between gap-1 cursor-pointer group"
                title="Switch workspace"
              >
                <div className="min-w-0 text-left">
                  <h1 className="font-bold tracking-tight text-app-strong leading-tight text-sm truncate">
                    {currentWorkspace?.name ?? 'No workspace'}
                  </h1>
                </div>
                {/* Pending workspace invites (backlog #8) previously had zero visible signal outside
                    this popover's own contents — genuinely invisible unless someone thought to open
                    it. Same badge convention as the Chat/Network unread counts above. */}
                {memberInvitesIncoming.length > 0 && (
                  <span
                    title={`${memberInvitesIncoming.length} pending workspace invite${memberInvitesIncoming.length === 1 ? '' : 's'}`}
                    className="shrink-0 min-w-[16px] h-4 px-1 rounded-full bg-red-500 text-white text-[9px] font-bold flex items-center justify-center leading-none"
                  >
                    {memberInvitesIncoming.length > 99 ? '99+' : memberInvitesIncoming.length}
                  </span>
                )}
                <ChevronDown className="w-3.5 h-3.5 text-neutral-500 group-hover:text-neutral-300 shrink-0" />
              </button>
              </>
            }
          >
            {/* Incoming, targeted workspace invites via Network (backlog #8) — shown first since
                this is actionable, not just navigation. Same Accept/Decline shape as Connection
                requests. */}
            {memberInvitesIncoming.length > 0 && (
              <>
                <div className="text-[10px] uppercase tracking-wide text-neutral-500 px-3 py-1">Invites ({memberInvitesIncoming.length})</div>
                {memberInvitesIncoming.map((inv) => (
                  <div key={inv.id} className="px-3 py-1.5 flex items-center justify-between gap-2">
                    <div className="min-w-0">
                      <div className="text-xs text-neutral-200 truncate">{inv.workspace.name}</div>
                      <div className="text-[10px] text-neutral-500 truncate">from {inv.invitedBy.name}</div>
                    </div>
                    <div className="flex items-center gap-1 shrink-0">
                      <button
                        onClick={() => acceptMemberInvite(inv.id)}
                        title="Accept"
                        className="w-6 h-6 rounded flex items-center justify-center text-green-500 hover:bg-neutral-800 cursor-pointer"
                      >
                        <Check className="w-3.5 h-3.5" />
                      </button>
                      <button
                        onClick={() => declineMemberInvite(inv.id)}
                        title="Decline"
                        className="w-6 h-6 rounded flex items-center justify-center text-neutral-500 hover:text-red-400 hover:bg-neutral-800 cursor-pointer"
                      >
                        <X className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                ))}
                <div className="border-t border-neutral-800 my-1.5 -mx-1.5" />
              </>
            )}
            <div className="text-[10px] uppercase tracking-wide text-neutral-500 px-3 pt-1.5 pb-1">Workspaces</div>
            {workspaces.filter((ws) => !ws.isPersonal).map((ws) => (
              <button
                key={ws.id}
                onClick={() => {
                  setActiveWorkspaceId(ws.id);
                  setWorkspaceSwitcherOpen(false);
                }}
                className={`w-full text-left px-3 py-2.5 rounded-lg text-xs hover:bg-neutral-800/60 active:bg-neutral-800 cursor-pointer flex items-center justify-between gap-2 transition ${
                  ws.id === currentWorkspace?.id ? 'text-blue-400 font-semibold' : 'text-neutral-300'
                }`}
              >
                <span className="truncate">{ws.name}</span>
                {ws.members.length === 1 && <span className="text-[9px] text-neutral-600 shrink-0">Private</span>}
              </button>
            ))}
            <div className="border-t border-neutral-800 my-1" />
            {creatingWorkspace ? (
              <div className="mx-3 my-1 space-y-2">
                <input
                  autoFocus
                  value={newWorkspaceDraft}
                  onChange={(e) => setNewWorkspaceDraft(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Escape') {
                      setNewWorkspaceDraft('');
                      setCreatingWorkspace(false);
                    }
                  }}
                  placeholder="Workspace name..."
                  className="w-full bg-neutral-950 border border-blue-500 rounded-lg px-2 py-1 text-xs text-app-strong focus:outline-none"
                />
                <div className="flex items-center gap-1 bg-neutral-950 border border-neutral-800 rounded-lg p-0.5">
                  <button
                    type="button"
                    onClick={() => setNewWorkspaceType('company')}
                    className={`flex-1 text-[10px] py-1 rounded cursor-pointer transition ${
                      newWorkspaceType === 'company' ? 'bg-neutral-800 text-app-strong' : 'text-neutral-500 hover:text-neutral-300'
                    }`}
                  >
                    Company
                  </button>
                  <button
                    type="button"
                    onClick={() => setNewWorkspaceType('personal_project')}
                    className={`flex-1 text-[10px] py-1 rounded cursor-pointer transition ${
                      newWorkspaceType === 'personal_project' ? 'bg-neutral-800 text-app-strong' : 'text-neutral-500 hover:text-neutral-300'
                    }`}
                  >
                    Personal project
                  </button>
                </div>
                <input
                  type="email"
                  value={newWorkspaceEmail}
                  onChange={(e) => setNewWorkspaceEmail(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Escape') {
                      setNewWorkspaceDraft('');
                      setCreatingWorkspace(false);
                    }
                  }}
                  placeholder="Work email (optional)"
                  className="w-full bg-neutral-950 border border-neutral-700 rounded-lg px-2 py-1 text-xs text-app-strong focus:outline-none focus:border-blue-500"
                />
                <button
                  type="button"
                  onClick={handleCreateWorkspace}
                  disabled={!newWorkspaceDraft.trim()}
                  className="w-full bg-blue-600 hover:bg-blue-500 disabled:opacity-40 disabled:cursor-not-allowed text-white text-[11px] py-1.5 rounded font-medium cursor-pointer"
                >
                  Create workspace
                </button>
              </div>
            ) : (
              <button
                onClick={() =>
                  currentUserId ? setCreatingWorkspace(true) : showToast('Sign in first to create a workspace.')
                }
                className="w-full text-left px-3 py-2.5 rounded-lg text-xs text-blue-400 hover:bg-neutral-800/60 active:bg-neutral-800 cursor-pointer flex items-center gap-2 transition"
              >
                <Plus className="w-3.5 h-3.5 shrink-0" /> New workspace
              </button>
            )}
            {/* "Manage team in Office" used to sit here. Removed: in the contexts layout Office is
                a tab one thumb away, so a menu row that only switches to it is a second way to do
                something already in reach — and it did nothing else. */}
          </FloatingPopover>
          {/* Inviting is an action on THIS workspace, so it belongs beside the workspace's name —
              not beside the avatar, which is you. Desktop only: mobile has the same control in its
              own header already, and Office used to be the way in here. */}
          {!isMobile && hasRealWorkspace && canManageSettingsWorkspace && (
            <button
              onClick={() => {
                setSettingsInitialTab('invite');
                setSettingsOpen(true);
              }}
              title="Invite people to this workspace"
              className="hidden md:flex shrink-0 w-7 h-7 rounded items-center justify-center text-neutral-500 hover:text-blue-400 hover:bg-neutral-800/60 cursor-pointer transition"
            >
              {/* A building with a plus on it. The bare building said "workspace" but not "add
                  someone to it", which is the half that matters on a button — and the Connections
                  control next to it has carried a plus all along, so one of the pair read as an
                  action and the other as a label. */}
              <span className="relative inline-flex">
                <Building2 className="w-4 h-4" />
                <Plus className="absolute -right-1 -bottom-1 w-2.5 h-2.5 stroke-[3.5] bg-neutral-900 rounded-full" />
              </span>
            </button>
          )}
        </div>
        {/* Mobile's own search pill moved down into the per-view header row below (same row as
            the back button/Spaces/Archive/Chat/Pages buttons) so it sits in one consistent spot
            across every view instead of sharing this title row — this row is title-only on
            mobile now, matching how plain it reads on desktop next to the workspace switcher. */}
        <div className="hidden md:flex flex-1 justify-center">
          <button
            onClick={() => setCommandPaletteOpen(true)}
            className="w-full max-w-md flex items-center gap-2 bg-neutral-900/60 rounded border border-neutral-800/80 px-3 py-1.5 text-[11px] text-neutral-500 hover:border-neutral-700 hover:text-neutral-300 cursor-pointer"
          >
            <Search className="w-3.5 h-3.5" />
            <span className="flex-1 text-left">{searchPillLabel(activeView)}</span>
            <span className="hidden md:inline text-[9px] font-mono text-neutral-600">Ctrl+K</span>
          </button>
        </div>
        {/* The contexts layout's header right side: who you are, and the one way to add someone.
            Both were in the sketch and neither existed — reported for Home and Office separately.
            The `+` is the only control here that differs between the two contexts, because adding
            someone means a different thing in each: a connection is yours, a workspace member is
            the company's. The avatar does the same thing in both, since there is only one you.

            The dedicated personal/workspace settings panels from the sketch are still NOT built —
            this opens the existing Settings panel on the account tab, which is the closest real
            destination that exists today. */}
        {useContexts && isMobile && (
          <div className="md:hidden flex items-center gap-1.5 ml-auto shrink-0">
            <button
              onClick={() => {
                hapticTap();
                if (inOfficeContext) {
                  setSettingsInitialTab('invite');
                  setSettingsOpen(true);
                } else {
                  setActiveView('directMessages');
                }
              }}
              title={inOfficeContext ? 'Invite to workspace' : 'Add a connection'}
              // The global press-scale is 0.97 — about one pixel at this size, which is to say
              // nothing. Small controls need their own, larger response: a real shrink plus a
              // filled background, so the press is felt on a button too small for a subtle one.
              className="w-9 h-9 rounded-full flex items-center justify-center text-neutral-400 hover:text-app-strong hover:bg-neutral-800/60 active:bg-neutral-700 active:text-app-strong active:scale-90 cursor-pointer relative transition duration-100"
            >
              {/* Two different icons for two different lists: a person joins YOUR network in Home,
                  a person joins THE COMPANY in Office. They were both UserPlus, which made one
                  control look like it did the same thing in both places when it does not. */}
              {inOfficeContext ? (
                <span className="relative inline-flex">
                  <Building2 className="w-[18px] h-[18px]" />
                  <Plus className="absolute -right-1 -bottom-1 w-2.5 h-2.5 stroke-[3.5] bg-neutral-950 rounded-full" />
                </span>
              ) : (
                <UserPlus className="w-[18px] h-[18px]" />
              )}
              {!inOfficeContext && connectionRequestsIncoming.length > 0 && (
                <span className="absolute top-0 right-0 min-w-[15px] h-[15px] px-1 rounded-full bg-red-500 text-white text-[8px] font-bold flex items-center justify-center leading-none">
                  {connectionRequestsIncoming.length > 99 ? '99+' : connectionRequestsIncoming.length}
                </span>
              )}
            </button>
            {/* The bell sits between the + and the identity, which is where YouTube, Slack and
                Discord all put it — left of "you", right of the actions. Personal, so it is the same
                control in both contexts: notifications are yours, not the workspace's.
                
                It shipped to the LEFT of the +, contradicting this comment, while the push layer's
                copy had it on the right — so the two swapped places the moment an animation started.
                The copy was right and the header was wrong; this is the header corrected. */}
            <button
              onClick={() => {
                hapticTap();
                setNotificationsOpen(true);
              }}
              title="Notifications"
              className="w-9 h-9 rounded-full flex items-center justify-center text-neutral-400 hover:text-app-strong hover:bg-neutral-800/60 active:bg-neutral-700 active:text-app-strong active:scale-90 cursor-pointer relative transition duration-100"
            >
              <Bell className="w-[18px] h-[18px]" />
              {notificationUnread > 0 && (
                <span className="absolute top-0 right-0 min-w-[15px] h-[15px] px-1 rounded-full bg-red-500 text-white text-[8px] font-bold flex items-center justify-center leading-none">
                  {notificationUnread > 99 ? '99+' : notificationUnread}
                </span>
              )}
            </button>
            {/* Settings for wherever you are: yourself in Home, the workspace in Office.
                
                The sketch had the workspace MARK here, which cannot work on this bar — the switcher
                on the left already shows that mark, so the two would sit a thumb apart, identical,
                one switching and one configuring. The user spotted it before it was built. A gear
                says "settings" without borrowing an identity that is already on screen, and the slot
                keeps one meaning across both contexts even though its icon and destination change:
                configure this place. Which is the same trick the whole layout runs on — one shape,
                different contents. */}
            <button
              onClick={() => {
                hapticTap();
                setSettingsInitialTab(inOfficeContext ? 'general' : 'account');
                setSettingsOpen(true);
              }}
              title={inOfficeContext ? 'Workspace settings' : 'Your settings'}
              // An avatar cannot take a background on press — it already has one, and it is the
              // person's own colour or photograph. So the response is a shrink plus a ring, which
              // works over both. Same 100ms as everything else that is pressed.
              // Same treatment in both contexts now that both hold a mark rather than an icon —
              // the shrink and the ring read over a photo, a letter tile and a logo alike.
              className="shrink-0 cursor-pointer rounded-full transition duration-100 active:scale-90 active:ring-2 active:ring-neutral-500 active:brightness-90"
            >
              {inOfficeContext ? (
                <WorkspaceMark workspace={currentWorkspace} className="w-8 h-8 rounded-full text-[13px]" />
              ) : (
                (() => {
                  const me = users.find((u) => u.id === currentUserId);
                  return me?.avatarUrl ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img src={me.avatarUrl} alt={me.name} className="w-8 h-8 rounded-full object-cover" />
                  ) : (
                    <span
                      className="w-8 h-8 rounded-full flex items-center justify-center text-[11px] font-bold text-white"
                      style={{ backgroundColor: me?.color ?? '#6366f1' }}
                    >
                      {me?.initials ?? '?'}
                    </span>
                  );
                })()
              )}
            </button>
          </div>
        )}
        {/* The bell on desktop — "jeg snakker om den Notifications knappen, så man kan se hva som har
            skjedd/tildelt etc. Som mobil har" (2026-10-21). Only the phone's header had one, so on a
            computer the notifications were fetched and counted but could not be seen. Here it opens
            as a dropdown under the bell rather than the phone's sheet. The box keeps the width of the
            spacer it replaces, which balances the workspace switcher and keeps the search centred. */}
        <div className="hidden md:flex w-64 shrink-0 items-center justify-end">
          {!isMobile && (
            <FloatingPopover
              open={notificationsOpen}
              onClose={() => setNotificationsOpen(false)}
              align="right"
              panelClassName="w-[380px] bg-neutral-900 border border-neutral-800 rounded-2xl shadow-2xl overflow-hidden flex flex-col"
              anchor={
                <button
                  onClick={() => {
                    if (!notificationsOpen) void fetchNotifications();
                    setNotificationsOpen((o) => !o);
                  }}
                  title="Notifications"
                  className={`relative w-8 h-8 rounded-full flex items-center justify-center cursor-pointer transition ${
                    notificationsOpen ? 'bg-neutral-800 text-app-strong' : 'text-neutral-400 hover:text-app-strong hover:bg-neutral-800/60'
                  }`}
                >
                  <Bell className="w-4 h-4" />
                  {notificationUnread > 0 && (
                    <span className="absolute -top-0.5 -right-0.5 min-w-[15px] h-[15px] px-1 rounded-full bg-red-500 text-white text-[8px] font-bold flex items-center justify-center leading-none">
                      {notificationUnread > 99 ? '99+' : notificationUnread}
                    </span>
                  )}
                </button>
              }
            >
              <NotificationList
                notifications={notifications}
                onOpenTask={(taskId) => setModalTaskStack([taskId])}
                onMarkAllRead={() => void markNotificationsRead()}
                onMarkRead={(id) => void markNotificationsRead(id)}
                onClose={() => setNotificationsOpen(false)}
                listClassName="max-h-[min(28rem,70vh)]"
              />
            </FloatingPopover>
          )}
        </div>
      </motion.header>

      <div className="flex flex-1 overflow-hidden">
      {/* ================= ICON RAIL ================= */}
      <nav className="w-14 bg-neutral-950 border-r border-neutral-800/80 hidden md:flex flex-col items-center py-4 gap-2 shrink-0 select-none">
        {visibleNavTabs.map((tab) => (
          <button
            key={tab.id}
            onClick={tab.onClick}
            title={tab.label}
            className={`relative w-10 h-10 rounded flex flex-col items-center justify-center gap-0.5 transition cursor-pointer ${
              tab.active ? 'bg-neutral-800 text-blue-400' : 'text-neutral-500 hover:bg-neutral-800/60 hover:text-neutral-200'
            }`}
          >
            <tab.icon className="w-4 h-4" />
            <span className="text-[8px] font-medium leading-none">{tab.label}</span>
            {!!tab.badge && tab.badge > 0 && (
              <span className="absolute top-0.5 right-1 min-w-[15px] h-[15px] px-1 rounded-full bg-red-500 text-white text-[8px] font-bold flex items-center justify-center leading-none">
                {tab.badge > 99 ? '99+' : tab.badge}
              </span>
            )}
          </button>
        ))}

        {/* Pushes Trash/Settings down to the bottom, visually separated from the view-switching
            tabs above — neither is a tab, so they shouldn't sit in the same run as Tasks/Planner/
            Docs/Office. */}
        <div className="flex-1" />
        <div className="w-8 border-t border-neutral-800/80 mb-2" />
        <button
          onClick={() => setSettingsOpen(true)}
          title="Workspace settings"
          className="w-10 h-10 rounded flex flex-col items-center justify-center gap-0.5 transition cursor-pointer text-neutral-500 hover:bg-neutral-800/60 hover:text-neutral-200"
        >
          <Settings className="w-4 h-4" />
          <span className="text-[8px] font-medium leading-none">Settings</span>
        </button>
        <button
          onClick={() => setTrashOpen(true)}
          title="Trash"
          className="w-10 h-10 rounded flex flex-col items-center justify-center gap-0.5 transition cursor-pointer text-neutral-500 hover:bg-neutral-800/60 hover:text-neutral-200"
        >
          <Trash2 className="w-4 h-4" />
          <span className="text-[8px] font-medium leading-none">Trash</span>
        </button>
      </nav>

      {/* ================= LEFT MENU (SIDEBAR) ================= */}
      {/* Hidden in the Wiki, which has its own contents column — two trees side by side left the
          book a narrow strip in the middle of the screen. */}
      <aside
        className={`w-64 bg-neutral-900/90 border-r border-neutral-800/80 hidden ${activeView === 'wiki' ? '' : 'md:flex'} flex-col justify-between shrink-0 select-none`}
      >
        {/* flex-1 min-h-0 overflow-y-auto: this column had none of the three, so once a workspace
            had more Spaces/Lists than fit the viewport the tree simply grew past the bottom of the
            screen with no way to reach the rest — reported on desktop (mobile uses its own sheet,
            which is why it looked fine there). `min-h-0` is the load-bearing part: a flex child
            defaults to min-height:auto and refuses to shrink below its content, so
            `overflow-y-auto` alone would never actually engage. The Settings/Trash footer below is
            this element's sibling, so it stays pinned while only the tree scrolls. */}
        <div className="flex-1 min-h-0 overflow-y-auto">
          {/* Persistent "Me" zone — above the workspace switcher, not a nav-rail tab. Avatar
              opens the profile page; the two lists below split what used to be one cross-
              workspace "My Tasks" nav icon into a private personal list (spans every workspace,
              only this identity ever sees it) and an assigned-tasks list scoped to whichever
              workspace is currently active. */}
          <div className="px-4 py-3 border-b border-neutral-800/80">
            {(() => {
              const me = users.find((u) => u.id === currentUserId);
              if (!me) {
                return <div className="text-[11px] text-neutral-500 px-1 py-1">Sign in to see your tasks.</div>;
              }
              return (
                <div className="space-y-1">
                  <FloatingPopover
                    open={userMenuOpen}
                    onClose={() => setUserMenuOpen(false)}
                    panelClassName="w-60 bg-neutral-900 border border-neutral-800 rounded-xl shadow-xl py-1"
                    anchor={
                      <button
                        onClick={() => setUserMenuOpen((o) => !o)}
                        className={`w-full flex items-center gap-2.5 px-1 py-1 rounded cursor-pointer transition ${
                          activeView === 'profile' || userMenuOpen ? 'bg-neutral-800' : 'hover:bg-neutral-800/40'
                        }`}
                      >
                        {me.avatarUrl ? (
                          <img src={me.avatarUrl} alt={me.name} className="w-8 h-8 rounded-full object-cover shrink-0" />
                        ) : (
                          <span
                            className="w-8 h-8 rounded-full text-xs font-bold flex items-center justify-center text-white shrink-0"
                            style={{ backgroundColor: me.color }}
                          >
                            {me.initials}
                          </span>
                        )}
                        <div className="min-w-0 text-left flex-1">
                          <div className="text-xs font-semibold text-app-strong truncate">{me.name}</div>
                          <div className="text-[10px] text-neutral-500">View profile</div>
                        </div>
                        <ChevronDown className="w-3.5 h-3.5 text-neutral-500 shrink-0" />
                      </button>
                    }
                  >
                    <div className="px-3 py-2.5 border-b border-neutral-800 flex items-center gap-2.5">
                      {me.avatarUrl ? (
                        <img src={me.avatarUrl} alt={me.name} className="w-8 h-8 rounded-full object-cover shrink-0" />
                      ) : (
                        <span
                          className="w-8 h-8 rounded-full text-xs font-bold flex items-center justify-center text-white shrink-0"
                          style={{ backgroundColor: me.color }}
                        >
                          {me.initials}
                        </span>
                      )}
                      <div className="min-w-0">
                        <div className="text-xs font-medium text-app-strong truncate">{me.name}</div>
                        {me.email && <div className="text-[10px] text-neutral-500 truncate">{me.email}</div>}
                      </div>
                    </div>
                    <button
                      onClick={() => {
                        setActiveView('profile');
                        setUserMenuOpen(false);
                      }}
                      className="w-full flex items-center gap-2.5 px-3 py-2 text-left hover:bg-neutral-800/60 cursor-pointer"
                    >
                      <UserCircle className="w-3.5 h-3.5 text-neutral-400" />
                      <span className="text-xs text-neutral-300">My Profile</span>
                    </button>
                    <button
                      onClick={() => {
                        setSettingsInitialTab('account');
                        setSettingsOpen(true);
                        setUserMenuOpen(false);
                      }}
                      className="w-full flex items-center gap-2.5 px-3 py-2 text-left hover:bg-neutral-800/60 cursor-pointer"
                    >
                      <Settings className="w-3.5 h-3.5 text-neutral-400" />
                      <span className="text-xs text-neutral-300">Settings</span>
                    </button>
                    <div className="border-t border-neutral-800 my-1" />
                    <button
                      onClick={() => {
                        setUserMenuOpen(false);
                        signOut({ redirectTo: '/login' });
                      }}
                      className="w-full flex items-center gap-2.5 px-3 py-2 text-left hover:bg-neutral-800/60 cursor-pointer"
                    >
                      <LogOut className="w-3.5 h-3.5 text-neutral-400" />
                      <span className="text-xs text-neutral-300">Sign out</span>
                    </button>
                  </FloatingPopover>
                  <button
                    // "My tasks" is a real private Workspace under the hood (isPersonal: true,
                    // its own Space/List, auto-created via the atomic /personal upsert route) —
                    // this button switches straight into it, same as picking any workspace from
                    // the switcher, so the exact same Spaces/Lists sidebar tree and Board columns
                    // render for it with zero new UI: create as many/few personal Spaces/Lists as
                    // you want, tasks look identical to any other workspace's board. Deliberately
                    // NOT its own activeView — Board rendering isn't componentized in this file,
                    // it's the real activeView === 'board' branch keyed on activeWorkspaceId, so
                    // reusing it this way is what makes the personal Space/List tree "just work."
                    onClick={async () => {
                      if (!currentUserId) return;
                      try {
                        // The default Space/List is a FALLBACK here, not the destination.
                        //
                        // setActiveWorkspaceId already restores this workspace's own last-visited
                        // Space/List (store-level lastPositionByWorkspaceId). This handler then
                        // called setNavigation unconditionally, which threw that restore away one
                        // line after it happened and dropped you back on the auto-created List every
                        // time — so picking a different personal List, going elsewhere and coming
                        // back always forgot where you were. Mobile's openMyTasks was moved onto the
                        // restore months ago; this button was the copy that never followed.
                        //
                        // The fallback still matters for the other half of the original bug:
                        // selecting only the workspace, with nothing remembered, leaves no List
                        // chosen and lands on SpaceHome instead of on the tasks.
                        const { workspaceId, spaceId, listId } = await ensurePersonalWorkspace(currentUserId);
                        setActiveWorkspaceId(workspaceId);
                        // Read fresh from the store rather than from a closed-over value:
                        // setActiveWorkspaceId has already written the restored position by now.
                        if (useTaskStore.getState().activeListIds.size === 0) setNavigation(spaceId, [listId]);
                        setActiveView('board');
                      } catch (err) {
                        // Without this an ensurePersonalWorkspace failure stopped at the rejected
                        // await and the click looked like it did nothing at all — the same silent
                        // dead tap already fixed on the mobile tile.
                        showToast(`Couldn't open My Tasks: ${err instanceof Error ? err.message : 'unknown error'}`);
                      }
                    }}
                    className={`w-full text-left px-2 py-1.5 rounded text-[11px] cursor-pointer flex items-center gap-1.5 transition ${
                      // Requires activeView === 'board' too, not just "the active workspace
                      // happens to be personal" — otherwise this stayed highlighted after
                      // navigating to Chat/Docs/etc. for the personal workspace (activeWorkspaceId
                      // doesn't change when you click a different icon-rail tab), showing two
                      // things "active" at once.
                      currentWorkspace?.isPersonal && activeView === 'board'
                        ? 'bg-neutral-800 text-blue-400'
                        : 'text-neutral-400 hover:bg-neutral-800/40 hover:text-neutral-200'
                    }`}
                  >
                    <ListChecks className="w-3 h-3" /> My tasks
                  </button>
                  <button
                    onClick={() => setActiveView('mytasks')}
                    className={`w-full text-left px-2 py-1.5 rounded text-[11px] cursor-pointer flex items-center gap-1.5 transition ${
                      activeView === 'mytasks' ? 'bg-neutral-800 text-blue-400' : 'text-neutral-400 hover:bg-neutral-800/40 hover:text-neutral-200'
                    }`}
                  >
                    <ClipboardCheck className="w-3 h-3" /> My assigned tasks
                  </button>
                  <button
                    onClick={() => setActiveView('directMessages')}
                    className={`w-full text-left px-2 py-1.5 rounded text-[11px] cursor-pointer flex items-center gap-1.5 transition ${
                      activeView === 'directMessages' ? 'bg-neutral-800 text-blue-400' : 'text-neutral-400 hover:bg-neutral-800/40 hover:text-neutral-200'
                    }`}
                  >
                    <MessageCircle className="w-3 h-3" /> Connections
                    {/* Pending incoming connection requests — the desktop half of the same badge
                        the mobile launcher tile carries (meNavItems above). */}
                    {connectionRequestsIncoming.length > 0 && (
                      <span className="ml-auto min-w-[16px] h-4 px-1 rounded-full bg-red-500 text-white text-[9px] font-bold flex items-center justify-center leading-none">
                        {connectionRequestsIncoming.length > 99 ? '99+' : connectionRequestsIncoming.length}
                      </span>
                    )}
                  </button>
                </div>
              );
            })()}
          </div>
          <div ref={sidebarScrollRef} className="p-3 space-y-4 overflow-y-auto max-h-[calc(100vh-96px)]">
            {activeView === 'board' && (
            <button
              onClick={() => {
                setModalTaskStack([]);
                setNavigation('everything', []);
              }}
              className={`w-full text-left px-3 py-2 rounded text-xs font-semibold transition flex items-center justify-between cursor-pointer ${
                activeSpaceId === 'everything' && modalTaskStack.length === 0
                  ? 'bg-neutral-800 text-blue-400'
                  : 'text-neutral-400 hover:bg-neutral-800/60 hover:text-neutral-200'
              }`}
            >
              <span className="flex items-center gap-2">
                <Globe className="w-3.5 h-3.5" /> Everything
              </span>
              <span className="text-[10px] bg-neutral-950/60 px-2 py-0.5 rounded font-mono text-neutral-400">
                {tasks.filter((t) => t.parentId === null && !t.archived).length}
              </span>
            </button>
            )}

            {activeView === 'office' ? (
              <div className="space-y-2">
                <p className="text-[10px] font-bold text-neutral-500 uppercase tracking-wider px-2">Team</p>
                {/* This workspace's team, not everyone you know from any workspace — the same scoping
                    OfficePage itself already applies. */}
                {pickableMembers(workspaces, users, activeWorkspaceId).map((u) => {
                  const count = tasks.filter((t) => !t.archived && t.assignees.some((a) => a.id === u.id)).length;
                  const isActive = activeOfficeUserId === u.id;
                  const navigateToUser = () => {
                    setActiveOfficeUserId(u.id);
                    setActiveOfficeRoomId(null);
                  };
                  return (
                    <div
                      key={u.id}
                      // A plain <div>, not <button> — ManageableAvatar's own avatar is a <button>
                      // (right-click/DM/role popover, backlog #9), and nesting a button inside a
                      // button is both invalid HTML and breaks click handling. Its own onClick
                      // covers the rest of the row (name/count), same navigation the avatar's own
                      // onClick already does.
                      onClick={navigateToUser}
                      className={`w-full px-2.5 py-1.5 rounded text-xs font-medium transition flex items-center justify-between gap-2 cursor-pointer ${
                        isActive ? 'bg-neutral-800 text-blue-400 font-semibold' : 'text-neutral-300 hover:bg-neutral-800/40'
                      }`}
                    >
                      <span className="flex items-center gap-2 min-w-0">
                        {currentWorkspace && (
                          <ManageableAvatar
                            user={u}
                            workspace={currentWorkspace}
                            currentUserId={currentUserId}
                            canManage={canManageCurrentWorkspace}
                            onRequestRemove={(user) => setMemberToRemove(user)}
                            onStartDM={handleStartDMFromOffice}
                            onClick={navigateToUser}
                            size="sm"
                          />
                        )}
                        <span className="truncate">{u.name}</span>
                      </span>
                      <span className="text-[10px] text-neutral-500 font-mono shrink-0">{count}</span>
                    </div>
                  );
                })}
              </div>
            ) : activeView === 'chat' ? (
              <ChatSidebar
                workspaceId={activeWorkspaceId}
                closing={chatClosing}
                // Desktop only: on mobile Rooms already live under Office, and adding them here too
                // would put the same list in two places on the surface that has least room for it.
                onSelectRoom={
                  isMobile
                    ? undefined
                    : (roomId) => {
                        setActiveOfficeUserId(null);
                        setActiveOfficeRoomId(roomId);
                        setActiveView('office');
                      }
                }
              />
            ) : (
            <div className="space-y-3">
              {activeView === 'calendar' && (() => {
                // What is hidden right now, so the folded header still says when the Planner is filtered.
                const hiddenLists = workspaces.flatMap((w) => w.spaces.flatMap((sp) => sp.lists)).filter((l) => !l.archived && !l.docId && !calendarVisibleListIds.has(l.id)).length;
                const hiddenWorkspaces = workspaces.filter((w) => !calendarWorkspaceVisible(w)).length;
                const filtered = hiddenLists > 0 || hiddenWorkspaces > 0;
                return (
                  <button
                    onClick={togglePlannerFilter}
                    className={`w-full flex items-center gap-2 px-2.5 py-2 rounded-lg border text-left cursor-pointer transition ${
                      filtered ? 'border-amber-500/40 bg-amber-500/10 hover:bg-amber-500/15' : 'border-neutral-800 hover:bg-neutral-800/40'
                    }`}
                  >
                    <Filter className={`w-3.5 h-3.5 shrink-0 ${filtered ? 'text-amber-400' : 'text-neutral-500'}`} />
                    <span className="flex-1 min-w-0">
                      <span className="block text-[12px] font-semibold text-neutral-200">Planner filter</span>
                      <span className={`block text-[10.5px] truncate ${filtered ? 'text-amber-300/90' : 'text-neutral-500'}`}>
                        {filtered
                          ? [hiddenWorkspaces ? `${hiddenWorkspaces} workspace${hiddenWorkspaces === 1 ? '' : 's'}` : '', hiddenLists ? `${hiddenLists} list${hiddenLists === 1 ? '' : 's'}` : '']
                              .filter(Boolean)
                              .join(', ') + ' hidden'
                          : 'Showing everything'}
                      </span>
                    </span>
                    <ChevronDown className={`w-3.5 h-3.5 shrink-0 text-neutral-500 transition-transform ${plannerFilterOpen ? 'rotate-180' : ''}`} />
                  </button>
                );
              })()}
              {(activeView !== 'calendar' || plannerFilterOpen) && (
              <>
              <div className="flex items-center justify-between px-2">
                <p className="text-[10px] font-bold text-neutral-500 uppercase tracking-wider truncate">
                  {activeView === 'calendar' ? 'Workspaces, Spaces & Lists' : 'Spaces & Lists'}
                </p>
                {activeView === 'calendar' && (
                  <div className="flex items-center gap-1.5">
                    <button
                      onClick={() =>
                        setCalendarVisibleListIds(
                          new Set(workspaces.flatMap((w) => w.spaces.flatMap((s) => s.lists.map((l) => l.id))))
                        )
                      }
                      className="text-[9px] text-blue-400 hover:text-blue-300 cursor-pointer"
                    >
                      All
                    </button>
                    <button
                      onClick={() => setCalendarVisibleListIds(new Set())}
                      className="text-[9px] text-neutral-500 hover:text-neutral-300 cursor-pointer"
                    >
                      None
                    </button>
                  </div>
                )}
                {activeView === 'board' && !creatingSpace && (
                  <button
                    onClick={() => setCreatingSpace(true)}
                    title="New space"
                    className="text-neutral-500 hover:text-blue-400 cursor-pointer"
                  >
                    <Plus className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>
              {creatingSpace && (
                <input
                  autoFocus
                  value={newSpaceDraft}
                  onChange={(e) => setNewSpaceDraft(e.target.value)}
                  onBlur={commitNewSpace}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') (e.target as HTMLInputElement).blur();
                    if (e.key === 'Escape') {
                      setNewSpaceDraft('');
                      setCreatingSpace(false);
                    }
                  }}
                  placeholder="Space name..."
                  className="w-full bg-neutral-950 border border-blue-500 rounded-lg px-2 py-1 text-[11px] text-app-strong focus:outline-none"
                />
              )}
              {(() => {
                const renderSidebarSpace = (space: HierarchySpace, spaceIndex: number, sortedSpaces: HierarchySpace[]) => {
                const isSpaceActive = activeView === 'board' && activeSpaceId === space.id && activeListIds.size === 0 && modalTaskStack.length === 0;
                const spaceListIds = collectListIdsUnder(space, null);
                const spaceTasksCount = tasks.filter(
                  (t) => t.parentId === null && !t.archived && spaceListIds.includes(t.listId)
                ).length;
                const spaceAllChecked = spaceListIds.length > 0 && spaceListIds.every((id) => calendarVisibleListIds.has(id));
                const spaceSomeChecked = spaceListIds.some((id) => calendarVisibleListIds.has(id));

                return (
                  <div key={space.id} className={`space-y-1 ${space.archived ? 'opacity-55' : ''}`}>
                    {space.archived && !sortedSpaces[spaceIndex - 1]?.archived && (
                      <div className="px-3 pt-3 pb-1 text-[9px] font-semibold uppercase tracking-wider text-neutral-600 flex items-center gap-1.5">
                        <Archive className="w-3 h-3" /> Archived
                      </div>
                    )}
                    {spaceDropIndicator?.targetId === space.id && spaceDropIndicator.position === 'above' && (
                      <div className="h-0.5 bg-blue-500 rounded-full mx-2" />
                    )}
                    <DroppableSidebarItem id={`space:${space.id}`} dragId={`space-drag:${space.id}`}>
                      {(isOver, drag) => (
                        <button
                          {...drag.attributes}
                          {...drag.listeners}
                          onClick={() => {
                            expandSpace(space.id);
                            if (activeView === 'calendar') {
                              toggleCalendarSpace(space);
                            } else if (activeView === 'docs') {
                              setNavigation(space.id, []);
                              setDocsNavigation(null, null);
                            } else {
                              setModalTaskStack([]);
                              setNavigation(space.id, []);
                            }
                          }}
                          onContextMenu={(e) => openSpaceMenu(e, space)}
                          className={`w-full text-left px-2.5 py-1.5 rounded text-xs font-medium transition flex items-center justify-between cursor-pointer group ${
                            isSpaceActive ? 'bg-neutral-800 font-semibold border-l-2' : 'text-neutral-300 hover:bg-neutral-800/40'
                          } ${isOver ? 'ring-1 ring-inset ring-neutral-500 bg-neutral-700/40' : ''}`}
                          style={isSpaceActive ? { borderLeftColor: space.color || '#6366f1' } : undefined}
                        >
                          <span className="flex items-center gap-2 truncate">
                            {/* Same hover-reveal treatment as FolderTree.tsx's FolderRow — no
                                permanently-visible chevron. A chosen Space icon (same
                                FOLDER_ICON_MAP as Folder/List) fades out and the chevron fades in
                                over the same slot on hover; a Space with no icon set falls back to
                                the plain color dot it's always shown, so nothing changes visually
                                for existing Spaces until someone opts in. */}
                            <span
                              role="button"
                              tabIndex={0}
                              onClick={(e) => {
                                e.stopPropagation();
                                toggleSpaceCollapsed(space.id);
                              }}
                              onKeyDown={(e) => {
                                if (e.key === 'Enter' || e.key === ' ') {
                                  e.preventDefault();
                                  e.stopPropagation();
                                  toggleSpaceCollapsed(space.id);
                                }
                              }}
                              title={collapsedSpaceIds.has(space.id) ? 'Expand' : 'Collapse'}
                              className="shrink-0 cursor-pointer flex items-center justify-center p-1.5 -m-1.5"
                            >
                              <span className="relative w-3.5 h-3.5 flex items-center justify-center">
                                {(() => {
                                  const SpaceIcon = space.icon ? FOLDER_ICON_MAP[space.icon] : null;
                                  return SpaceIcon ? (
                                    <SpaceIcon
                                      className="absolute inset-0 w-3.5 h-3.5 opacity-100 group-hover:opacity-0 transition"
                                      style={{ color: space.color || undefined }}
                                    />
                                  ) : (
                                    // Bigger + a faint white ring so the dot stays legible at a
                                    // glance even for darker chosen colors that would otherwise
                                    // blend into the near-black sidebar — was too small/weak
                                    // to read as "this Space's color" before this pass.
                                    <span
                                      className="w-3 h-3 rounded-full ring-1 ring-app-strong/15 opacity-100 group-hover:opacity-0 transition"
                                      style={{ backgroundColor: space.color || '#6366f1' }}
                                    />
                                  );
                                })()}
                                {collapsedSpaceIds.has(space.id) ? (
                                  <ChevronRight className="absolute inset-0 w-3.5 h-3.5 text-neutral-400 opacity-0 group-hover:opacity-100 transition" />
                                ) : (
                                  <ChevronDown className="absolute inset-0 w-3.5 h-3.5 text-neutral-400 opacity-0 group-hover:opacity-100 transition" />
                                )}
                              </span>
                            </span>
                            {activeView === 'calendar' && (
                              // Same dot-that-morphs-into-an-eye-on-hover treatment as List/Folder
                              // rows (FolderTree.tsx) — a checkbox reads as "select this to do
                              // something," an eye reads as "show/hide," which is what this
                              // actually does. Whole-row click already toggles it (see this
                              // button's own onClick above), this is purely the visual indicator.
                              <span className="relative w-3.5 h-3.5 shrink-0 flex items-center justify-center">
                                <span
                                  className="absolute w-2 h-2 rounded-full transition group-hover:opacity-0"
                                  style={{ backgroundColor: space.color || '#6b7280', opacity: spaceAllChecked ? 1 : spaceSomeChecked ? 0.6 : 0.25 }}
                                />
                                {spaceAllChecked ? (
                                  <Eye className="absolute w-3 h-3 text-neutral-300 opacity-0 group-hover:opacity-100 transition" />
                                ) : (
                                  <EyeOff className="absolute w-3 h-3 text-neutral-600 opacity-0 group-hover:opacity-100 transition" />
                                )}
                              </span>
                            )}
                            {/* Own color always — only the checkbox indicates "checked" (Google
                                Calendar's sidebar convention); when active, the name glows a
                                bright version of that same color instead of switching to blue. */}
                            <span className="truncate" style={isSpaceActive ? activeGlowStyle() : undefined}>
                              {space.name}
                            </span>
                            {space.isPrivate && <Lock className="w-2.5 h-2.5 text-neutral-500 shrink-0" />}
                          </span>
                          {activeView === 'board' && <span className="text-[10px] text-neutral-500 font-mono">{spaceTasksCount}</span>}
                        </button>
                      )}
                    </DroppableSidebarItem>

                    {/* No DocFolderTree branch here any more while activeView === 'docs' — the
                        Docs tab is now a flat, workspace-wide list (DocsBrowser.tsx, driven by
                        lib/docFolderTree.ts's getAllWorkspaceDocs), so per-Space doc browsing from
                        the sidebar was removed per direct feedback ("every single space has its
                        own docs folder... I want that removed"). Space rows still render (and are
                        still clickable/droppable above), just without an expandable Docs subtree
                        underneath while on this particular tab. */}
                    {!collapsedSpaceIds.has(space.id) && activeView !== 'docs' && (
                        <FolderTree
                          space={space}
                          tasks={tasks}
                          activeView={activeView}
                          activeListIds={activeListIds}
                          calendarVisibleListIds={calendarVisibleListIds}
                          onNavigateList={(e, listId) => {
                            setModalTaskStack([]);
                            handleListClick(e, space, listId);
                          }}
                          toggleCalendarList={toggleCalendarList}
                          toggleCalendarFolder={(folderId) => toggleCalendarFolder(space, folderId)}
                          onDeleteFolderRequest={setFolderToDelete}
                          onFolderContextMenu={openFolderMenu}
                          renameFolderId={renameFolderId}
                          onRenameFolderHandled={() => setRenameFolderId(null)}
                          onListContextMenu={(e, list) => openListMenu(e, list, space.id)}
                          onDeleteListRequest={(list) => setListToDelete({ list, spaceId: space.id })}
                          renameListId={renameListId}
                          onRenameListHandled={() => setRenameListId(null)}
                          activeStandaloneDocId={activeSpaceId === space.id ? activeStandaloneDocId : null}
                          onOpenDoc={(docId) => {
                            setNavigation(space.id, []);
                            setDocsNavigation(null, docId);
                          }}
                          onDeleteDocRequest={setSpaceDocToDelete}
                          onDocContextMenu={(e, doc) => openDocMenu(e, doc, space.id)}
                          renameDocId={renameDocId}
                          onRenameDocHandled={() => setRenameDocId(null)}
                          listDropIndicator={listDropIndicator}
                          // An archived Space shows its ordinary lists in archive mode — all of it is
                          // archived by being inside it; only a live Space narrows to archived lists.
                          showArchived={showArchived && !space.archived}
                        />
                    )}
                    {spaceDropIndicator?.targetId === space.id && spaceDropIndicator.position === 'below' && (
                      <div className="h-0.5 bg-blue-500 rounded-full mx-2" />
                    )}
                  </div>
                );
                };
                const sortedSpacesOf = (ws: HierarchyWorkspace | undefined | null) => [...(ws?.spaces ?? [])].sort(archivedLast);
                // The Spaces view: the current workspace's tree.
                if (activeView !== 'calendar') {
                  return sortedSpacesOf(currentWorkspace).map((space, i, all) => renderSidebarSpace(space, i, all));
                }
                // The Planner shows every workspace at once, so its filter is one tree of them all — each
                // workspace folds open to its Spaces and Lists ("mulig med spaces under workspaces og",
                // 2026-11-10). The current one starts open.
                return [...workspaces]
                  .sort((a, b) => Number(a.isPersonal) - Number(b.isPersonal))
                  .map((ws) => {
                    const on = calendarWorkspaceVisible(ws);
                    const open = plannerFilterOpenWs.has(ws.id) !== (ws.id === currentWorkspace?.id);
                    const spaces = sortedSpacesOf(ws);
                    return (
                      <div key={ws.id} className="space-y-0.5">
                        <div className="group flex items-center gap-1 rounded hover:bg-neutral-800/40">
                          <button
                            onClick={() => togglePlannerFilterWs(ws.id)}
                            title={open ? 'Hide its Spaces' : 'Show its Spaces'}
                            className="w-5 h-7 shrink-0 flex items-center justify-center text-neutral-500 hover:text-neutral-200 cursor-pointer"
                          >
                            {open ? <ChevronDown className="w-3.5 h-3.5" /> : <ChevronRight className="w-3.5 h-3.5" />}
                          </button>
                          <button
                            onClick={() => toggleCalendarWorkspace(ws)}
                            title={on ? `Hide ${ws.isPersonal ? 'your personal tasks' : ws.name} in the Planner` : `Show ${ws.isPersonal ? 'your personal tasks' : ws.name} in the Planner`}
                            className="flex-1 min-w-0 flex items-center gap-2 pr-2 py-1.5 text-xs text-left cursor-pointer"
                          >
                            <span className="relative w-3.5 h-3.5 shrink-0 flex items-center justify-center">
                              <span
                                className="absolute w-2 h-2 rounded-full transition group-hover:opacity-0"
                                style={{ backgroundColor: ws.color || '#6b7280', opacity: on ? 1 : 0.25 }}
                              />
                              {on ? (
                                <Eye className="absolute w-3 h-3 text-neutral-300 opacity-0 group-hover:opacity-100 transition" />
                              ) : (
                                <EyeOff className="absolute w-3 h-3 text-neutral-600 opacity-0 group-hover:opacity-100 transition" />
                              )}
                            </span>
                            <span className={`truncate font-medium ${on ? 'text-neutral-200' : 'text-neutral-600 line-through decoration-neutral-700'}`}>
                              {ws.isPersonal ? 'Personal' : ws.name}
                            </span>
                            <span className="ml-auto shrink-0 text-[9px] text-neutral-500">{spaces.length}</span>
                          </button>
                        </div>
                        {open && (
                          <div className="ml-2.5 pl-1.5 border-l border-neutral-800/70 space-y-0.5">
                            {spaces.length === 0 ? (
                              <p className="px-2 py-1 text-[11px] text-neutral-600">No Spaces.</p>
                            ) : (
                              spaces.map((space, i, all) => renderSidebarSpace(space, i, all))
                            )}
                          </div>
                        )}
                      </div>
                    );
                  });
              })()}
              </>
              )}
            </div>
            )}
          </div>
        </div>

      </aside>

      {/* activeStandaloneDocId (lib/navUrl.ts) deliberately isn't cleared on a plain nav-rail
          switch — it's part of Docs' own back/forward-navigable state, same as activeSpaceId is
          for Tasks, so returning to Docs later still shows what was open. But that means this
          panel needs its own explicit activeView check, not just "is some standalone doc still
          set" — without it, the subpages tree for whatever doc was last open in Docs kept
          rendering as its own sidebar column no matter which nav-rail tab was actually active
          (reported live: opening a multi-page doc, then switching to Chat, left the doc's page
          list lingering next to the Chat sidebar). Matches the same (activeView === 'board' ||
          activeView === 'docs') convention already used elsewhere in this file for when a
          standalone doc is actually being shown. */}
      {(activeView === 'board' || activeView === 'docs') && currentSpace && activeStandaloneDoc && docBookRoot && docBookHasPages && (
        <aside className="w-56 bg-neutral-900/60 border-r border-neutral-800/80 shrink-0 overflow-y-auto select-none hidden md:block">
          <DocSubpagesPanel
            space={currentSpace}
            rootDoc={docBookRoot}
            activeDocId={activeStandaloneDoc.id}
            members={users}
            onOpenDoc={(docId) => setDocsNavigation(activeDocFolderId, docId)}
            onAddPage={(parentId) => createSpaceDoc(currentSpace.id, null, { parentId })}
            onDocContextMenu={(e, doc) => openDocMenu(e, doc, currentSpace.id)}
            renameDocId={renameDocId}
            onRenameDocHandled={() => setRenameDocId(null)}
            docDropIndicator={docDropIndicator}
          />
        </aside>
      )}

      {/* ================= MAIN AREA ================= */}
      {/* bg-neutral-950 (not the old hardcoded bg-[#121212]): that arbitrary value predates the
          rounded-sheet treatment below and was never updated when the app's shared background
          tokens were — it sat one shade lighter than the header's own bg-neutral-950, which
          quietly peeks through at the header/content boundary and at a content sheet's own
          rounded-top corners (Planner, Chat) as a straight-edged, slightly-darker line/frame right
          where the rounded corner cuts away, reported live as "a darker frame that is straight
          behind it... you can see the straight line go past where the corner starts to round
          off." Matching this to the header's own token removes the mismatched third shade
          entirely, rather than chasing the geometry of exactly where it peeks through. */}
      {/* The whole page moves, not just the task rows.
          Animating the rows alone was the remaining "it still cuts": the title row, the search
          pill and the list header all swapped in one frame while only the rows slid, so the eye
          read a cut with something sliding inside it. Reported precisely — "det eneste som
          animerer inn er tasks. hele siden må animeres inn, over den forrige siden."

          <main> is the right element and needed no restructuring: it already wraps the per-view
          header and every view's content, is already `relative overflow-hidden`, and — checked
          rather than assumed — contains no `position: fixed` descendants, which a transform would
          otherwise reparent. The mobile nav, the drawer and the modals all live outside it.

          zIndex 40 while moving puts it ABOVE the Spaces drawer's z-30, which is what finally makes
          this the same effect as the chat push: the arriving page is drawn on top, so the drawer
          behind it only has to move a third and never has to hide itself. Dropped back to `auto`
          when idle so nothing else in the app has to reason about a permanently raised main. */}
      <motion.main
        data-trace="board-main"
        // See parkBoard for why this is here.
        initial={{ transform: 'none' }}
        animate={boardPushControls}
        style={{ zIndex: boardPushing ? 40 : undefined, willChange: boardPushing ? 'transform' : undefined }}
        className="flex-1 flex flex-col h-full overflow-hidden bg-neutral-950 relative"
      >
        {/* Mobile: no border framing this row at all, and the same bg-neutral-950 as the title bar
            above — reads as one continuous header block instead of two visually distinct bands.
            Desktop keeps its original border+lighter-bg treatment unchanged. */}
        <header className="border-b-0 md:border-b border-neutral-800/80 bg-neutral-950 md:bg-neutral-900/40 shrink-0">
          {/* md:h-11 + md:py-0 restore the original fixed-height compact desktop row exactly —
              mobile instead sizes naturally off its own padding (pt-2 pb-8 — bumped twice now,
              pb-3 -> pb-5 -> pb-8, per repeated direct feedback that it still felt tight) so the
              now-taller/rounder search bar has real breathing room instead of being squeezed into
              a height tuned for the old shorter one. Bumping *this* shared padding — one row, used
              by literally every view — rather than each view's own content-wrapper padding is
              what makes the extra air apply identically everywhere in one change, without touching
              Calendar/Chat's own tighter p-2 content-wrapper budget (they were the two specifically
              flagged as feeling cramped, since every other view already used a roomier p-6). */}
          <div
            // transition-[padding]: this row's height changes when a conversation opens, because the
            // search pill is hidden there and its room goes with it. As a bare class swap that was a
            // jump — reported as the search bar being "pushed up" on the way in and everything being
            // "dyttet ned" on the way back. Eased over the same duration as the push it happens
            // alongside, so the two read as one movement instead of a movement and a jolt.
            //
            // ...except during a CONTEXT push, where the same easing is what made the conversation
            // arrive diagonally: there the whole <main> — this header included — slides in from the
            // right, and easing the padding at the same time moves the pane below it upward while it
            // travels. Two movements at right angles over one 520ms read as one movement on a slant.
            // Reported as "den går litt på skrå opp inn".
            //
            // Snapping instead is free here precisely because <main> is off-screen when the change
            // lands: the push holds it at x:100% for two frames before it starts moving, so the
            // forward collapse happens where nobody can see it and the pane then travels straight.
            // Coming back, the expansion fires from the timeout that clears the channel, by which
            // point <main> has all but finished leaving — so instead of a full 520ms ease playing
            // out after everything else had settled ("det bak hopper litt"), it is over before the
            // screen is looked at again.
            //
            // The classic (non-context) path never sets boardPushing, so its own eased version —
            // the one the "pushed up"/"dyttet ned" report bought — is untouched.
            className={`relative md:h-11 pt-2 md:py-0 px-3 md:px-6 flex items-center gap-2 justify-between border-b-0 md:border-b border-neutral-800/40 ${
              boardPushing ? '' : 'transition-[padding] duration-[520ms] ease-[cubic-bezier(0.42,0,0.18,1)]'
            } ${
              // pb-9 is the search pill's room — the pill is taller than this row's other contents
              // and the padding was tuned around it. In an open conversation the pill is hidden, so
              // that padding is holding open a band containing nothing but the Back arrow, which is
              // most of the "så mye areal som ikke er brukt" at the top of a chat.
              chatRowCollapsed ? 'pb-2' : 'pb-9'
            }`}
          >
            {/* Mobile-only — the Spaces/Personal-Spaces tree sheets are the *only* way to reach a
                specific List or Doc on mobile (the desktop sidebar is hidden below md), and neither
                sheet stays mounted once you've navigated in, so there was previously no way back at
                all short of the bottom nav's own Spaces/Menu buttons ("jeg havner inn på lista...
                men det er ingen vei tilbake"). Reopens whichever sheet is contextually correct —
                Personal for "My Tasks," the real one otherwise — rather than a browser-style
                back-in-history, since that tree's own expand-state is local to the sheet component
                anyway (it remounts fresh either way; matching *which* workspace's tree reopens is
                what actually matters here). */}
            {/* Fixed-width slot, always present on mobile whether or not the button inside it
                actually renders — without this, the search bar sat one flex position earlier on
                Planner/Chat (no Back button) than on Board/Docs (Back button present), so it
                visibly shifted left/right depending on which screen you were on. Reserving the
                width unconditionally keeps the search bar's own position identical everywhere. */}
            <div className="relative z-10 md:hidden w-7 h-7 shrink-0 flex items-center justify-center">
              {/* Not on Home. Home IS the top of its context, so a Back button there resolved to
                  itself — "den går ingen steder, den bare går i loop". Office and Planner never had
                  one, which is why only Home was reported. */}
              {/* The contexts layout adds the launcher's own full-screen destinations here.
                  Profile is the one that was reported — Edit profile opens it and there was no way
                  out but the bottom nav, which reads as being stranded rather than as having
                  navigated. */}
              {((activeView === 'board' || activeView === 'docs') && !showingHomeContext) ||
              (useContexts && DEEP_LAUNCHER_VIEWS.includes(activeView)) ? (
                <button
                  onClick={() => {
                    // Pressing Back here is a deliberate "I want the overview now, not a specific
                    // list" signal. Clearing just the List selection (keeping the Space, so the
                    // sheet still shows it expanded) via setNavigation immediately updates
                    // activeListIds — which is what the skip-the-picker-sheet check in
                    // openMobileSpaces()/the My Tasks handler actually reads — *and* updates
                    // lastPositionByWorkspaceId for next time, in one call. A bare
                    // forgetLastPosition() alone wasn't enough: it only affects a *future*
                    // setActiveWorkspaceId call, so bouncing Spaces -> Back -> Planner -> Spaces
                    // without ever actually switching workspace (a very common path) left the
                    // current activeListIds untouched, and the very next Spaces visit skipped
                    // straight back into the same List anyway. Applies to both "My Tasks" and real
                    // Spaces now that both skip the picker sheet when a position is remembered.
                    //
                    // Deferred until the push has finished, because it changes what the board
                    // renders: clearing the List selection swaps the leaving page's contents for
                    // the whole Space's, mid-flight. Nothing reads the cleared value before then —
                    // the drawer is already being opened directly here rather than through
                    // openMobileSpaces(), and everything else this call feeds is about the *next*
                    // visit.
                    if (useContexts) {
                      backToContext();
                      return;
                    }
                    pushBackToSpaces(
                      () => {
                        if (currentWorkspace?.isPersonal) {
                          setMobilePersonalSpacesOpen(true);
                        } else {
                          setMobileSpacesOpen(true);
                        }
                      },
                      () => {
                        if (activeSpaceId !== 'everything') setNavigation(activeSpaceId, []);
                      }
                    );
                  }}
                  title="Back"
                  className="p-1.5 rounded text-neutral-400 hover:text-app-strong hover:bg-neutral-800/60 cursor-pointer"
                >
                  <ArrowLeft className="w-4 h-4" />
                </button>
              ) : null}
              {/* Same slot, same affordance, for Chat once a channel/DM is actually open — mobile
                  now shows the Channels/DMs picker (ChatSidebar) inline as the main view instead
                  of behind the removed header "Chat" button, so this is the only way back to it
                  once you've picked something. Only rendered while something IS picked; the picker
                  itself is already what's showing otherwise, so there's nothing to go "back" to. */}
              {activeView === 'chat' && !!activeChatEntity && (
                <button
                  onClick={closeChatConversation}
                  title="Back"
                  className="p-1.5 rounded text-neutral-400 hover:text-app-strong hover:bg-neutral-800/60 cursor-pointer"
                >
                  <ArrowLeft className="w-4 h-4" />
                </button>
              )}
            </div>
            {/* The mobile search pill lives here — this per-view row — for every view, not the
                title row above, so it's in one consistent spot regardless of which screen is
                showing (the title row's own height/content varies less predictably per view than
                this row, which already always hosts view-specific controls).
                True absolute centering on the row itself (which is `relative` for exactly this),
                not a `flex-1 justify-center` wrapper — that still centered *within whatever space
                was left* after the back-slot and any trailing per-view content, and even an empty
                trailing element still consumes its own `gap` before it, quietly narrowing that
                space on some views but not others (reported live: Spaces/My Tasks landing a bit
                further right than Planner/Chat, despite neither having any *visible* trailing
                content on mobile — the gap reservation alone was enough to shift it). Being
                absolutely positioned off the row's own bounding box means it's now identically
                centered on literally every view, full stop, regardless of what else is or isn't in
                the row. The back-button slot and any trailing content stay in normal flex flow
                (still pinned to the row's own left/right via justify-between) and simply sit behind
                the centered pill in stacking order — the back-slot's own icon has room to spare on
                the sides, so nothing ends up covered. */}
            {/* Hidden inside an open conversation. The pill searches channels and DMs, which is a
                thing you do while choosing *which* conversation to open — once you are in one, it
                is a control for going somewhere else taking up the most prominent spot on a screen
                that should be about reading and writing messages. It stays on the channel/DM list,
                where it belongs. Same condition the floating nav uses to get out of the way of a
                full-screen conversation, so the two stay consistent. */}
            {/* Slides out with the list rather than vanishing. Removing it outright made the search
                bar "cutte vekk" the instant a conversation opened, while everything below it was
                still travelling — one element disappearing mid-slide is exactly what breaks the
                impression that the whole page is moving as one. Same curve and the same 1/3
                distance as the outgoing pane, so it moves in step with it. */}
            <AnimatePresence initial={false}>
            {!chatCoversScreen && (
            <motion.div
              key="search-pill"
              // x is a percentage of the pill's OWN width, and -50% is what centres it against
              // `left-1/2` (replacing the -translate-x-1/2 class, which would otherwise fight
              // framer-motion for the same transform). -83% is that centre shifted a further 33%
              // left — the same fraction the outgoing pane travels. Enter and exit share it, so
              // going back the pill returns from the left alongside the list rather than arriving
              // from the opposite side.
              initial={{ transform: 'translateX(-83%)', opacity: 0 }}
              animate={{ transform: 'translateX(-50%)', opacity: 1 }}
              exit={{ transform: 'translateX(-83%)', opacity: 0 }}
              transition={CHAT_PUSH_TRANSITION}
              className="md:hidden absolute left-1/2 top-1/2 -translate-y-1/2 w-[min(calc(100%-88px),420px)]">
              <button
                onClick={() => setCommandPaletteOpen(true)}
                className="w-full flex items-center gap-1.5 bg-neutral-900/60 border border-neutral-800/80 rounded-full px-3 py-3 text-neutral-500 hover:border-neutral-700 hover:text-neutral-300 cursor-pointer"
              >
                <Search className="w-3.5 h-3.5 shrink-0" />
                <span className="text-[11px] truncate">{searchPillLabel(activeView)}</span>
              </button>
            </motion.div>
            )}
            </AnimatePresence>
            {/* Hidden on mobile entirely — a breadcrumb reads as unpolished clutter at phone
                width, and the "Lists"/"Channels"/"Archive" buttons below already tell you where
                you are well enough without it. Desktop keeps it unchanged. */}
            <div className="hidden md:flex items-center gap-2 text-xs font-medium">
              {/* Office/Chat already lead with their own icon+label as the breadcrumb's first
                  real segment below (and Office's own click-to-reset behavior lives on that
                  button) — prefixing the same word again here would just recreate the exact
                  "Workspace / Office" redundancy this change exists to remove, one word later. */}
              {activeView !== 'office' && activeView !== 'chat' && (
                <>
                  <span className="text-neutral-500">{breadcrumbViewLabel}</span>
                  <span className="text-neutral-600">/</span>
                </>
              )}
              {activeView === 'office' ? (
                <>
                  <button
                    onClick={() => {
                      setActiveOfficeUserId(null);
                      setActiveOfficeRoomId(null);
                    }}
                    className={`flex items-center gap-1.5 cursor-pointer ${
                      activeOfficeUserId || activeOfficeRoomId ? 'text-neutral-500 hover:text-neutral-300' : 'text-blue-400 font-semibold'
                    }`}
                  >
                    <Building2 className="w-3.5 h-3.5" /> Office
                  </button>
                  {activeOfficeUserId && (
                    <>
                      <span className="text-neutral-600">/</span>
                      <span className="text-neutral-300 font-semibold">{users.find((u) => u.id === activeOfficeUserId)?.name}</span>
                    </>
                  )}
                  {!activeOfficeUserId && activeOfficeRoomId && (
                    <>
                      <span className="text-neutral-600">/</span>
                      <span className="text-neutral-300 font-semibold">
                        {workspaces.flatMap((w) => w.rooms).find((r) => r.id === activeOfficeRoomId)?.name}
                      </span>
                    </>
                  )}
                </>
              ) : activeView === 'chat' ? (
                <>
                  <span className={`flex items-center gap-1.5 ${activeChatChannelLabel ? 'text-neutral-500' : 'text-blue-400 font-semibold'}`}>
                    <MessageSquare className="w-3.5 h-3.5" /> Chat
                  </span>
                  {activeChatChannelLabel && (
                    <>
                      <span className="text-neutral-600">/</span>
                      <span className="text-neutral-300 font-semibold">
                        {activeChatChannelLabel.kind === 'channel' ? `#${activeChatChannelLabel.text}` : activeChatChannelLabel.text}
                      </span>
                    </>
                  )}
                </>
              ) : (
                <span className={`flex items-center gap-1.5 ${activeSpaceId === 'everything' ? 'text-blue-400 font-semibold' : 'text-neutral-300'}`}>
                  {activeSpaceId === 'everything' ? (
                    <>
                      <Globe className="w-3.5 h-3.5" /> Everything
                    </>
                  ) : (
                    currentSpace?.name
                  )}
                </span>
              )}
              {activeView === 'board' && activeListIds.size > 0 && (
                <>
                  <span className="text-neutral-600">/</span>
                  <span className="text-app-strong font-semibold flex items-center gap-1.5">
                    <span className="w-2 h-2 rounded-full bg-neutral-400"></span>
                    {activeListIds.size === 1
                      ? currentSpace?.lists.find((l) => l.id === [...activeListIds][0])?.name
                      : `${activeListIds.size} lists`}
                  </span>
                </>
              )}
            </div>

            {/* ml-auto: on desktop this is redundant with the breadcrumb div's own justify-between
                placement (harmless); on mobile the breadcrumb div above is hidden entirely, and
                without this these buttons would land at the row's start instead of staying
                pinned to the right the way they visually always have. */}
            <div className="relative z-10 flex items-center gap-1.5 ml-auto">
              {/* Removed on mobile — redundant with the bottom nav's own "Spaces" tab and the new
                  Back button (both reach the exact same sheet). Desktop never had this button at
                  all (it was already md:hidden), so nothing changes there. */}
              {/* Desktop-only now — moved into the mobile Menu popup instead (AppLauncherGrid.tsx),
                  next to Settings/Trash, since it was showing up "under My Tasks" specifically
                  confusingly (this row is shared by every activeView === 'board' screen, personal
                  workspace included) for a toggle that's really a utility action, not a per-view one. */}
              {activeView === 'board' && (
                <button
                  onClick={() => setShowArchived(!showArchived)}
                  className={`hidden md:flex text-[11px] px-2.5 py-1 rounded border cursor-pointer transition items-center gap-1.5 ${
                    showArchived
                      ? 'bg-neutral-800 text-blue-400 border-neutral-700'
                      : 'text-neutral-400 border-neutral-800 hover:bg-neutral-800/60'
                  }`}
                >
                  <Archive className="w-3.5 h-3.5" /> {showArchived ? 'Viewing archive' : 'Archive'}
                </button>
              )}
              {/* DocSubpagesPanel (a real 224px sidebar column) is hidden below md same as the
                  Spaces/Lists tree — on a phone-width screen it left barely any room for the
                  actual doc editor (reported live: "jeg ser kun 1 av docsene... feltet jeg skal
                  skrive i er croppa vekk"). Only shown when that panel would actually have
                  something to show (mirrors its own desktop render gate exactly). */}
              {activeView === 'docs' && activeStandaloneDoc && docBookHasPages && (
                <button
                  onClick={() => setMobileDocPagesOpen(true)}
                  className="md:hidden text-[11px] px-2.5 py-1 rounded border cursor-pointer transition flex items-center gap-1.5 text-neutral-400 border-neutral-800 hover:bg-neutral-800/60"
                >
                  <FileText className="w-3.5 h-3.5" /> Pages
                </button>
              )}
            </div>
          </div>
        </header>

        <div
          className={
            // Planner's month grid sizes its own rows to exactly fill this box's measured height
            // (CalendarView.tsx's `containerHeight`, via `clientHeight`). Dropping the old `pb-28`
            // reservation entirely (previous round) fixed the "flat, non-floating" look — but Fit
            // mode has no scroll of its own (unlike Chat/Board, whose content naturally scrolls, so
            // the nav only ever floats over the real *tail* of something the user can still bring
            // into view), so once the grid was allowed to fill the *full* height, its bottom week
            // row ended up genuinely stuck behind the nav with no way to reach it at all: "the menu
            // bar is going over the days at the bottom, so it's not possible to change them,"
            // reported immediately after. Some reservation is unavoidable for a non-scrolling grid
            // — the fix is sizing it exactly to the nav's own real footprint (not an oversized flat
            // guess like the old `pb-28`) so every day cell stays clickable with no extra dead
            // space beyond what's actually needed. `NAV_TOTAL_HEIGHT` mirrors MobileBottomNav.tsx's
            // own `NAV_CLOSED_HEIGHT`/`ISLAND_EXTRA_BOTTOM_GAP_PX` constants (4.75rem tab-row height
            // + safe-area + the 10px external gap below the island) rather than a hand-tuned guess.
            //
            // bg-neutral-900 rounded-t-2xl (mobile only): this is the layer that actually sits
            // right below the search bar for Planner — the earlier attempt at this rounded-sheet
            // look was placed one level too deep, on CalendarView's own inner grid/day-timeline box,
            // which isn't what should visually differentiate from the header. Matches the same
            // treatment Chat's own list wrapper got, right below the search bar there too.
            activeView === 'calendar'
              ? `flex-1 min-h-0 overflow-hidden p-2 ${NAV_TOTAL_HEIGHT_PB_CLASS} md:p-6 flex flex-col bg-neutral-900 md:bg-transparent rounded-t-2xl md:rounded-none`
              : activeView === 'wiki'
              ? // Edge to edge: the wiki brings its own contents column and reading width, and
                // scrolls inside itself (so the contents stay put while a page scrolls).
                `flex-1 min-h-0 overflow-hidden flex flex-col ${NAV_TOTAL_HEIGHT_PB_CLASS} md:pb-0 bg-neutral-900 md:bg-transparent rounded-t-2xl md:rounded-none`
              : activeView === 'chat'
              ? // The Chat *list* (nothing picked yet) draws its own rounded-top sheet flush
                // against the screen edges (see the ChatSidebar wrapper below) — this outer
                // wrapper's own p-2 was sitting *around* that sheet, showing the page's darker
                // root background through the gap as a second, straight-edged "layer" behind a
                // smaller rounded one. Reported live as looking like two stacked boxes instead of
                // one. Dropped entirely for the list case; kept for an *open* conversation
                // (ChatPanel), which still wants real breathing room around its message bubbles
                // and has no rounded sheet of its own to go edge-to-edge with.
                // Padding must NOT depend on activeChatEntity here. It used to: the list case had
                // none and the conversation case had `p-2`, so opening a conversation added 8px of
                // padding to the shared container at the exact instant the slide began, shoving
                // both panes down a notch mid-flight. Reported precisely: "bakgrunnen presses ned,
                // hakker et hakk ned vertikalt før den blir skyvd." The conversation's own breathing
                // room now lives on the sliding pane itself, where it travels with the pane instead
                // of resizing the stage underneath it.
                isMobile
                ? 'flex-1 min-h-0 overflow-hidden flex flex-col'
                : 'flex-1 min-h-0 overflow-hidden p-2 md:p-6 flex flex-col'
              : activeView === 'board' && !showingHomeContext
              ? // Same rounded-top sheet as Chat/Planner get, right below the search bar — put
                // directly on this outermost scrollable element itself (not a nested inner div)
                // specifically to avoid the "smaller rounded box inset inside a bigger straight
                // background" seam Chat had before its own fix above; this element's own p-6
                // padding just becomes the sheet's internal content inset instead of an external
                // gap around a separately-colored box.
                'flex-1 overflow-auto p-6 pb-28 md:pb-6 bg-neutral-900 md:bg-transparent rounded-t-2xl md:rounded-none'
              : // Home is excluded from that sheet above on purpose. It brings its own cards, so
                // sitting them on a full-height panel of the same colour gave it two backgrounds —
                // very visible in light mode, where the sheet is white: "det er liksom en svær hvit
                // bakgrunn bak. Det er det ikke på Office." Office lands here, which is why only
                // Home showed it.
                'flex-1 overflow-auto p-6 pb-28 md:pb-6'
          }
          onClick={closeAllMenus}
          ref={contentScrollRef}
          onScroll={(e) => {
            if (!modalOpenRef.current) listScrollMemoRef.current = { key: listScrollKey, top: e.currentTarget.scrollTop };
          }}
        >
          <div
            className={
              activeView === 'calendar' || activeView === 'chat' || activeView === 'wiki'
                ? 'flex-1 min-h-0 flex flex-col'
                : (activeView === 'board' || activeView === 'docs') && activeStandaloneDoc?.pageWidth === 'full'
                ? 'w-full space-y-2'
                : // The board uses the width it is given. max-w-6xl centred is right for prose — a
                  // Doc, where a long line is genuinely harder to read — and wrong for a table of
                  // tasks with columns in it, where the cap left a wide monitor mostly empty on both
                  // sides while the columns themselves stayed cramped. Docs keep the cap for exactly
                  // the reason the board loses it.
                  activeView === 'board'
                  ? 'w-full space-y-2'
                  : 'max-w-6xl mx-auto space-y-2'
            }
          >
            {activeView === 'board' && !showingSpaceHome && !showingHomeContext && (
            <div className="flex items-center justify-between">
              <div className="text-neutral-500 font-mono text-[10px]">{filteredTasks.length} tasks</div>
              <div className="flex items-center gap-1.5">
                {/* Mobile-only selection controls. In selection mode the pair reads as one unit —
                    a way out, and a bulk action — rather than a checkbox permanently competing
                    with each row's own status circle for the same corner of the screen. */}
                {isMobile && (
                  selectionMode ? (
                    <>
                      <button
                        onClick={() => {
                          const allSelected = filteredTasks.length > 0 && filteredTasks.every((t) => selectedIds.has(t.id));
                          if (allSelected) clearSelection();
                          else setSelectedIds(new Set(filteredTasks.map((t) => t.id)));
                        }}
                        className="text-[11px] rounded px-3 py-2 border border-neutral-700 text-neutral-300 bg-neutral-900 cursor-pointer"
                      >
                        {filteredTasks.length > 0 && filteredTasks.every((t) => selectedIds.has(t.id)) ? 'Unselect all' : 'Select all'}
                      </button>
                      <button
                        onClick={() => {
                          // Leaving selection mode drops the selection with it — keeping a hidden
                          // set of selected tasks around after the checkboxes are gone is exactly
                          // the sort of invisible state that produces a surprising bulk action later.
                          clearSelection();
                          setSelectionMode(false);
                        }}
                        className="text-[11px] rounded px-3 py-2 border border-neutral-700 text-neutral-300 bg-neutral-900 cursor-pointer"
                      >
                        Cancel
                      </button>
                    </>
                  ) : (
                    <button
                      onClick={() => setSelectionMode(true)}
                      className="text-[11px] rounded px-3 py-2 border border-neutral-700 text-neutral-300 bg-neutral-900 cursor-pointer"
                    >
                      Select
                    </button>
                  )
                )}
                {/* Next to the task count rather than hidden in a menu: a template is only worth
                    having if it is easier to reach than retyping the list it replaces. */}
                <button
                  onClick={() => setTemplatePicker({ mode: 'create' })}
                  title="New from template"
                  className="text-[11px] rounded-lg px-3 py-2 border border-neutral-800 text-neutral-400 hover:text-neutral-200 hover:bg-neutral-800/60 cursor-pointer flex items-center gap-1.5 transition"
                >
                  <Bookmark className="w-3.5 h-3.5" /> Template
                </button>
                {overdueTasksInView.length > 0 && (
                  <button
                    onClick={(e) => {
                      e.stopPropagation();
                      setClearOverdueConfirmOpen(true);
                    }}
                    className="text-[11px] rounded px-3 py-2 md:px-2.5 md:py-1 flex items-center gap-1 border text-red-400 bg-neutral-900 border-red-500/30 hover:border-red-500/60 cursor-pointer"
                  >
                    Clear overdue ({overdueTasksInView.length})
                  </button>
                )}
                {activeView === 'board' && (
                <div className="relative">
                  <button
                    onClick={(e) => {
                      e.stopPropagation();
                      if (!currentSpace) return;
                      setColumnMenuOpen(!columnMenuOpen);
                      setStatusMenuOpen(false);
                    }}
                    disabled={!currentSpace}
                    title={!currentSpace ? 'Select a specific Space to customize columns' : ''}
                    className={`text-[11px] rounded px-3 py-2 md:px-2.5 md:py-1 flex items-center gap-1 border ${
                      currentSpace
                        ? 'text-neutral-300 bg-neutral-900 border-neutral-800 hover:border-neutral-700 cursor-pointer'
                        : 'text-neutral-600 bg-neutral-900/50 border-neutral-800/50 cursor-not-allowed'
                    }`}
                  >
                    <Plus className="w-3 h-3" /> Column
                  </button>
                  {columnMenuOpen && currentSpace && (
                    <div onClick={(e) => e.stopPropagation()} className="absolute z-20 top-9 right-0 w-60 bg-neutral-900 border border-neutral-800 rounded-xl shadow-xl p-2 space-y-1">
                      <div className="flex items-center gap-2 text-[10px] text-neutral-500 px-2 pb-1">Built-in (can be hidden, not deleted)</div>
                      {availableColumns.filter((c) => c.kind !== 'custom').map((col) => (
                        <label key={col.key} className="flex items-center gap-2 text-[11px] text-neutral-300 px-2 py-1 rounded hover:bg-neutral-800/60 cursor-pointer">
                          <input type="checkbox" checked={visibleColumns.includes(col.key)} onChange={() => toggleColumn(col.key)} />
                          {col.label}
                        </label>
                      ))}
                      {availableColumns.some((c) => c.kind === 'custom') && (
                        <div className="flex items-center gap-2 text-[10px] text-neutral-500 px-2 pt-2 pb-1 border-t border-neutral-800">Custom fields</div>
                      )}
                      {availableColumns.filter((c) => c.kind === 'custom').map((col) => (
                        <div key={col.key} className="flex items-center gap-2 px-2 py-1 rounded hover:bg-neutral-800/60">
                          <label className="flex items-center gap-2 text-[11px] text-neutral-300 cursor-pointer flex-1">
                            <input type="checkbox" checked={visibleColumns.includes(col.key)} onChange={() => toggleColumn(col.key)} />
                            {col.label}
                          </label>
                          <button onClick={() => col.field && setFieldEditTarget(col.field)} className="text-neutral-500 hover:text-blue-400 text-[10px] cursor-pointer">
                            <Pencil className="w-3 h-3" />
                          </button>
                          <button onClick={() => handleDeleteField(col.key, col.label)} className="text-neutral-500 hover:text-red-400 text-[10px] cursor-pointer">
                            <Trash2 className="w-3 h-3" />
                          </button>
                        </div>
                      ))}
                      <div className="border-t border-neutral-800 pt-2 mt-1">
                        {!newFieldOpen ? (
                          <button onClick={() => setNewFieldOpen(true)} className="w-full text-left text-[11px] text-blue-400 px-2 py-1 rounded hover:bg-neutral-800/60 cursor-pointer">
                            + New field
                          </button>
                        ) : (
                          <div className="space-y-1.5 px-1">
                            <input
                              autoFocus
                              value={newFieldName}
                              onChange={(e) => setNewFieldName(e.target.value)}
                              placeholder="Field name (e.g. Budget)"
                              className="w-full bg-neutral-950 border border-neutral-700 rounded-lg px-2 py-1 text-[11px] text-app-strong focus:outline-none"
                            />
                            <select
                              value={newFieldType}
                              onChange={(e) => setNewFieldType(e.target.value as any)}
                              className="w-full bg-neutral-950 border border-neutral-700 rounded-lg px-2 py-1 text-[11px] text-neutral-300"
                            >
                              <option value="text">Text</option>
                              <option value="number">Number</option>
                              <option value="date">Date</option>
                              <option value="dropdown">Dropdown</option>
                            </select>
                            <div className="flex gap-1.5">
                              <button onClick={handleAddField} className="flex-1 bg-blue-600 hover:bg-blue-500 text-white text-[11px] py-1 rounded cursor-pointer">
                                Create field
                              </button>
                              <button onClick={() => setNewFieldOpen(false)} className="text-[11px] text-neutral-400 px-2 cursor-pointer">
                                Cancel
                              </button>
                            </div>
                          </div>
                        )}
                      </div>
                    </div>
                  )}
                </div>
                )}

              </div>
            </div>
            )}

            {activeStandaloneDoc && currentSpace && (activeView === 'board' || activeView === 'docs') ? (
              <div className="w-full space-y-2">
                {/* Desktop's sidebar used to always have DocFolderTree sitting right there to jump
                    to any other Doc at a glance while one was open — that per-Space tree is gone
                    now (the Docs tab is a flat, workspace-wide list instead, see DocsBrowser.tsx),
                    so this "All docs" link is no longer mobile-only; it's the only way back to the
                    flat list on *either* surface once a specific doc is open. Same handler the
                    breadcrumb's own Space-name segment already uses. */}
                {activeView === 'docs' && (
                  <button
                    onClick={() => setDocsNavigation(docBreadcrumb.folderChain[0]?.id ?? null, null)}
                    className="flex items-center gap-1.5 text-xs text-neutral-400 hover:text-blue-400 cursor-pointer -ml-1 mb-1"
                  >
                    <ChevronLeft className="w-3.5 h-3.5" /> All docs
                  </button>
                )}
                {!docBookHasPages && (
                  <button
                    onClick={() => createSpaceDoc(currentSpace.id, null, { parentId: activeStandaloneDoc.id })}
                    className="text-[11px] text-neutral-500 hover:text-blue-400 hover:bg-neutral-800/30 px-2 py-1 -ml-2 rounded cursor-pointer flex items-center gap-1.5"
                  >
                    <Plus className="w-3 h-3" /> Add page
                  </button>
                )}
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-1 text-[11px] text-neutral-500 min-w-0 flex-wrap">
                    <button
                      onClick={() => setDocsNavigation(docBreadcrumb.folderChain[0]?.id ?? null, null)}
                      className="cursor-pointer hover:text-neutral-300 shrink-0"
                    >
                      {currentSpace.name}
                    </button>
                    {docBreadcrumb.folderChain.map((folder, i) => (
                      <span key={folder.id} className="flex items-center gap-1 shrink-0">
                        <ChevronRight className="w-3 h-3" />
                        <button
                          onClick={() => setDocsNavigation(docBreadcrumb.folderChain[i + 1]?.id ?? folder.id, null)}
                          className="cursor-pointer hover:text-neutral-300"
                        >
                          {folder.name}
                        </button>
                      </span>
                    ))}
                    {docBreadcrumb.docChain.map((doc, i) => {
                      const isLast = i === docBreadcrumb.docChain.length - 1;
                      return (
                        <span key={doc.id} className="flex items-center gap-1 min-w-0">
                          <ChevronRight className="w-3 h-3 shrink-0" />
                          <button
                            onClick={() => setDocsNavigation(activeDocFolderId, doc.id)}
                            disabled={isLast}
                            className={`truncate ${isLast ? 'text-neutral-300 font-medium' : 'cursor-pointer hover:text-neutral-300'}`}
                          >
                            {doc.title || 'Untitled'}
                          </button>
                        </span>
                      );
                    })}
                  </div>
                  <div className="flex items-center gap-2">
                    <DocExportMenu docId={activeStandaloneDoc.id} title={activeStandaloneDoc.title} onToast={showToast} />
                    {activeStandaloneDoc.taskId ? (
                      (() => {
                        const linkedTask = tasks.find((t) => t.id === activeStandaloneDoc.taskId);
                        return (
                          <span className="flex items-center gap-1 text-[10px] text-neutral-500">
                            <Link2 className="w-3 h-3 shrink-0" />
                            Linked to{' '}
                            <button
                              onClick={() => linkedTask && setModalTaskStack([linkedTask.id])}
                              className="text-blue-400 hover:underline cursor-pointer"
                            >
                              {linkedTask?.title ?? 'task'}
                            </button>
                            <button
                              onClick={() => setDocTaskLink(activeStandaloneDoc.id, null)}
                              title="Unlink"
                              className="text-neutral-500 hover:text-red-400 cursor-pointer"
                            >
                              <Unlink className="w-3 h-3" />
                            </button>
                          </span>
                        );
                      })()
                    ) : (
                      linkableTasks.length > 0 && (
                        <FloatingPopover
                          open={linkTaskOpen}
                          onClose={() => setLinkTaskOpen(false)}
                          panelClassName="w-56 max-h-64 overflow-y-auto bg-neutral-900 border border-neutral-800 rounded-xl shadow-xl py-1"
                          anchor={
                            <button
                              onClick={() => setLinkTaskOpen((o) => !o)}
                              className="text-[11px] text-neutral-400 hover:text-blue-400 px-2 py-1 rounded hover:bg-neutral-800/60 cursor-pointer flex items-center gap-1"
                            >
                              <Link2 className="w-3 h-3" /> Link to task
                            </button>
                          }
                        >
                          <div className="text-[10px] uppercase tracking-wide text-neutral-500 px-3 py-1">From this Space</div>
                          {linkableTasks.map((t) => (
                            <button
                              key={t.id}
                              onClick={() => {
                                setDocTaskLink(activeStandaloneDoc.id, t.id);
                                setLinkTaskOpen(false);
                              }}
                              className="w-full text-left px-3 py-1.5 text-xs text-neutral-300 hover:bg-neutral-800/60 cursor-pointer truncate"
                            >
                              {t.title}
                            </button>
                          ))}
                        </FloatingPopover>
                      )
                    )}
                  </div>
                </div>
                <div className="py-2 space-y-3">
                  {activeStandaloneDoc.coverImageUrl && (
                    <div className="relative -mx-6 group/cover">
                      <img
                        src={activeStandaloneDoc.coverImageUrl}
                        alt=""
                        className="w-full h-40 object-cover"
                      />
                      <button
                        onClick={() => updateSpaceDoc(activeStandaloneDoc.id, currentSpace.id, { coverImageUrl: null })}
                        className="absolute top-2 right-2 text-[10px] bg-neutral-900/80 hover:bg-neutral-900 text-neutral-300 hover:text-app-strong px-2 py-1 rounded opacity-0 group-hover/cover:opacity-100 transition cursor-pointer"
                      >
                        Remove cover
                      </button>
                    </div>
                  )}
                  <input
                    value={activeStandaloneDoc.title}
                    onChange={(e) => updateSpaceDoc(activeStandaloneDoc.id, currentSpace.id, { title: e.target.value })}
                    className="w-full bg-transparent text-lg font-semibold text-app-strong focus:outline-none"
                    placeholder="Document title"
                  />
                  {activeStandaloneDoc.subtitle !== null && (
                    <input
                      value={activeStandaloneDoc.subtitle}
                      onChange={(e) => updateSpaceDoc(activeStandaloneDoc.id, currentSpace.id, { subtitle: e.target.value })}
                      className="w-full -mt-2 bg-transparent text-sm text-neutral-400 focus:outline-none"
                      placeholder="Add a subtitle..."
                    />
                  )}
                  {(() => {
                    const owner = activeStandaloneDoc.ownerId ? users.find((u) => u.id === activeStandaloneDoc.ownerId) : undefined;
                    const contributors = activeStandaloneDoc.contributorIds.map((id) => users.find((u) => u.id === id)).filter((u): u is AppUser => !!u);
                    const updated = new Date(activeStandaloneDoc.updatedAt);
                    return (
                      <div className="flex items-center gap-3 text-[11px] text-neutral-500 -mt-1">
                        <FloatingPopover
                          open={docOwnerPickerOpen}
                          onClose={() => setDocOwnerPickerOpen(false)}
                          panelClassName="w-44 bg-neutral-900 border border-neutral-800 rounded-xl shadow-xl p-1.5"
                          anchor={
                            <button
                              onClick={() => setDocOwnerPickerOpen((o) => !o)}
                              onContextMenu={(e) => {
                                e.preventDefault();
                                setDocOwnerPickerOpen(true);
                              }}
                              className="flex items-center gap-1.5 cursor-pointer hover:text-neutral-300"
                            >
                              Owner
                              {owner ? (
                                <>
                                  <span
                                    title={owner.name}
                                    className="w-4 h-4 rounded-full text-[8px] font-bold flex items-center justify-center text-white shrink-0"
                                    style={{ backgroundColor: owner.color }}
                                  >
                                    {owner.initials}
                                  </span>
                                  {owner.name}
                                </>
                              ) : (
                                <span className="w-4 h-4 rounded-full border border-dashed border-neutral-600 flex items-center justify-center shrink-0">+</span>
                              )}
                            </button>
                          }
                        >
                          <div className="text-[10px] uppercase tracking-wide text-neutral-500 px-2 py-1">Owner</div>
                          {pickableMembers(workspaces, users, workspaceIdForSpace(workspaces, currentSpace.id)).map((u) => (
                            <button
                              key={u.id}
                              onClick={() => {
                                updateSpaceDoc(activeStandaloneDoc.id, currentSpace.id, { ownerId: u.id });
                                setDocOwnerPickerOpen(false);
                              }}
                              className="w-full flex items-center gap-2 text-[11px] text-neutral-300 px-2 py-1 rounded hover:bg-neutral-800/60 cursor-pointer"
                            >
                              <span
                                className={`w-3.5 h-3.5 rounded border flex items-center justify-center shrink-0 transition ${
                                  owner?.id === u.id ? 'bg-blue-500 border-blue-500 text-white' : 'border-neutral-600'
                                }`}
                              >
                                {owner?.id === u.id && <Check className="w-2.5 h-2.5" />}
                              </span>
                              <span className="w-4 h-4 rounded-full text-[8px] font-bold flex items-center justify-center text-white" style={{ backgroundColor: u.color }}>
                                {u.initials}
                              </span>
                              {u.name}
                            </button>
                          ))}
                        </FloatingPopover>

                        {activeStandaloneDoc.showLastModified && (
                          <span>
                            Last updated {updated.toLocaleDateString()} at {updated.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                          </span>
                        )}

                        <FloatingPopover
                          open={docContributorsPickerOpen}
                          onClose={() => setDocContributorsPickerOpen(false)}
                          panelClassName="w-44 bg-neutral-900 border border-neutral-800 rounded-xl shadow-xl p-1.5"
                          anchor={
                            <button
                              onClick={() => setDocContributorsPickerOpen((o) => !o)}
                              onContextMenu={(e) => {
                                e.preventDefault();
                                setDocContributorsPickerOpen(true);
                              }}
                              className="flex items-center gap-1.5 cursor-pointer hover:text-neutral-300"
                            >
                              Contributors
                              <span className="flex items-center -space-x-1">
                                {contributors.length === 0 && (
                                  <span className="w-4 h-4 rounded-full border border-dashed border-neutral-600 flex items-center justify-center shrink-0">+</span>
                                )}
                                {contributors.slice(0, 5).map((u) => (
                                  <span
                                    key={u.id}
                                    title={u.name}
                                    className="w-4 h-4 rounded-full border border-neutral-900 text-[8px] font-bold flex items-center justify-center text-white"
                                    style={{ backgroundColor: u.color }}
                                  >
                                    {u.initials}
                                  </span>
                                ))}
                              </span>
                            </button>
                          }
                        >
                          <div className="text-[10px] uppercase tracking-wide text-neutral-500 px-2 py-1">Contributors</div>
                          {pickableMembers(workspaces, users, workspaceIdForSpace(workspaces, currentSpace.id), activeStandaloneDoc.contributorIds).map((u) => {
                            const checked = activeStandaloneDoc.contributorIds.includes(u.id);
                            return (
                              <button
                                key={u.id}
                                onClick={() => {
                                  const next = checked
                                    ? activeStandaloneDoc.contributorIds.filter((id) => id !== u.id)
                                    : [...activeStandaloneDoc.contributorIds, u.id];
                                  updateSpaceDoc(activeStandaloneDoc.id, currentSpace.id, { contributorIds: next });
                                }}
                                className="w-full flex items-center gap-2 text-[11px] text-neutral-300 px-2 py-1 rounded hover:bg-neutral-800/60 cursor-pointer"
                              >
                                <span
                                  className={`w-3.5 h-3.5 rounded border flex items-center justify-center shrink-0 transition ${
                                    checked ? 'bg-blue-500 border-blue-500 text-white' : 'border-neutral-600'
                                  }`}
                                >
                                  {checked && <Check className="w-2.5 h-2.5" />}
                                </span>
                                <span className="w-4 h-4 rounded-full text-[8px] font-bold flex items-center justify-center text-white" style={{ backgroundColor: u.color }}>
                                  {u.initials}
                                </span>
                                {u.name}
                              </button>
                            );
                          })}
                        </FloatingPopover>
                      </div>
                    );
                  })()}
                  <CollabDocEditor
                    key={activeStandaloneDoc.id}
                    docId={activeStandaloneDoc.id}
                    spaceId={currentSpace.id}
                    onJump={jumpToMention}
                    onDocContextMenu={(e, doc) => openDocMenu(e, doc, currentSpace.id)}
                    placeholder="Write anything..."
                    className="min-h-[24em] text-sm text-neutral-300"
                  />
                </div>
              </div>
            ) : activeView === 'wiki' ? (
              currentWorkspace && !currentWorkspace.isPersonal && currentWorkspace.wikiEnabled ? (
                <WikiView
                  workspace={currentWorkspace}
                  pageId={activeWikiPageId}
                  onOpenPage={setActiveWikiPageId}
                  onJump={jumpToMention}
                  onContactUser={(uid) => void handleStartDMFromOffice(uid)}
                  isMobile={isMobile}
                />
              ) : (
                // Reached only through an old link or a URL — the nav hides the entry when the wiki is
                // off. Says what to do rather than showing an empty book.
                <p className="p-6 text-sm text-neutral-500">
                  {currentWorkspace && !currentWorkspace.isPersonal
                    ? 'This workspace does not use the wiki. An owner or admin can turn it on in Workspace settings.'
                    : 'Pick a workspace to open its wiki.'}
                </p>
              )
            ) : activeView === 'mytasks' ? (
              <MyTasksPage
                currentUser={users.find((u) => u.id === currentUserId) ?? null}
                workspaces={workspaces}
                // A real workspace, never the personal one, even right after My Tasks made that one
                // active — everything there is yours anyway ("default bør være workspacen, ikke privat").
                defaultWorkspaceId={realSheetWorkspace?.id ?? currentWorkspace?.id ?? null}
                tasks={tasks}
                fallbackStatuses={DEFAULT_STATUSES}
                onOpenTask={(id) => setModalTaskStack([id])}
              />
            ) : activeView === 'directMessages' ? (
              <DirectMessagesPage />
            ) : activeView === 'profile' ? (
              <ProfilePage
                currentUser={users.find((u) => u.id === currentUserId) ?? null}
                onUpdate={(patch) => currentUserId && updateUser(currentUserId, patch)}
                onSetUsername={(username) =>
                  currentUserId ? setUsername(currentUserId, username) : Promise.resolve({ ok: false, error: 'Not signed in' })
                }
              />
            ) : showingHomeContext ? (
              // Home. Only when nothing more specific is open — picking a list still opens the board
              // exactly as before, which is what keeps this a navigation change rather than a
              // rewrite of everything underneath it.
              homeContextEl
            ) : activeView === 'office' && useContexts && isMobile && !activeOfficeUserId && !activeOfficeRoomId ? (
              // The new Office: one workspace, seen as either the work in it or the conversations
              // in it. Only at the top level — picking a room or a person still opens OfficePage's
              // own screens below, so nothing that already worked had to be rebuilt to try this.
              officeContextEl
            ) : activeView === 'office' ? (
              <OfficePage
                users={users}
                activeUserId={activeOfficeUserId}
                activeRoomId={activeOfficeRoomId}
                workspace={currentWorkspace ?? null}
                workspaces={workspaces}
                currentUserId={currentUserId}
                canManage={canManageCurrentWorkspace}
                tasks={tasks}
                statuses={statuses}
                onSelectUser={setActiveOfficeUserId}
                onSelectRoom={setActiveOfficeRoomId}
                onOpenTask={(id) => setModalTaskStack([id])}
                onUpdatePhone={(userId, phone) => updateUser(userId, { phone })}
                onUpdateUserField={(userId, field, value) => updateUser(userId, { [field]: value })}
                onDeleteRoomRequest={setRoomToDelete}
                onRequestRemoveMember={(user) => setMemberToRemove(user)}
                onStartDM={handleStartDMFromOffice}
                onOpenInviteSettings={() => {
                  setSettingsInitialTab('invite');
                  setSettingsOpen(true);
                }}
              />
            ) : activeView === 'chat' ? (
              // No workspace-level gate here — DMs are workspace-agnostic (Connections work), and
              // ChatPanel itself already renders a "pick a channel or DM" empty state when nothing
              // is selected, which correctly covers "no workspace + no channel" too.
              //
              // flex-1 min-h-0, not a hardcoded h-[75vh] — a fixed vh fraction doesn't know how
              // much of the viewport the header/mobile-bottom-nav/safe-area already ate, so on
              // mobile it routinely overflowed the space actually available, leaving the composer
              // below the fold until the *outer* page was scrolled down first (reported live: "må
              // scrolle ned for å skrive"). The parent chain above (this content wrapper, and its
              // own wrapper two levels up) now gets the same flex-1/min-h-0 treatment already used
              // for Calendar for exactly this reason, so ChatPanel's own internal `flex flex-col
              // h-full` (message list scrolls, composer stays pinned below it) resolves against a
              // real, correctly-bounded height instead of an unconstrained block ancestor.
              //
              // On mobile, an open thread replaces the message list entirely instead of squeezing
              // beside it — ChatThreadPanel is a fixed w-80 side panel, the same "cropped on a
              // phone screen" shape as the task modal's Comments panel was before that got the
              // same full-screen-replace treatment.
              <div className="flex-1 min-h-0 flex gap-3">
                <div className={`flex-1 min-w-0 min-h-0 ${isMobile && activeThreadRootMessage ? 'hidden' : ''}`}>
                  {/* Mobile with nothing picked: ChatSidebar (the same Channels/DMs list the
                      desktop <aside> already renders) shows inline as the main content instead of
                      behind a separate sheet — removes the need for the header's own blue "Chat"
                      button (dedicated, single purpose, and its function wasn't obvious from the
                      label alone per direct feedback) entirely for this state. The Back button in
                      the header row re-opens this same view once a channel *is* picked (see its own
                      condition below), matching how Spaces/Docs already get back to their own tree. */}
                  {isMobile ? (
                    // Push transition, iOS/Discord/ClickUp-style: the list slides only PART of the
                    // way left while the conversation comes all the way in from the right, on top
                    // of it. The asymmetry is the whole effect — the user described it exactly:
                    // "bakgrunnsvinduet skyves litt til venstre, kanskje 1/3 av veien, mens det
                    // nye vinduet skyves raskere over hele veien... foran den siden vi var på". If
                    // both moved the same distance it would read as a carousel, not as depth.
                    //
                    // Both panes are absolutely positioned so they genuinely overlap mid-flight
                    // (AnimatePresence's default sync mode keeps both mounted); the wrapper is
                    // `relative overflow-hidden` so whatever is off-screen is clipped rather than
                    // widening the page. No `position: fixed` lives inside either pane — checked,
                    // because a transform on an ancestor would relocate it.
                    <div className="relative h-full overflow-hidden">
                      {/* The list stays mounted under an open conversation and only moves aside (the
                          parallax third), so going back is a slide and nothing else. It used to be
                          unmounted while a conversation was open and built again as it slid back in —
                          the whole list rendering, plus its fetches (channels, DMs, connections, and
                          messages for five DMs) landing mid-slide: "fra en samtale tilbake til
                          oversikten i DMs så hakker den bak". Kept, it also keeps its scroll position.
                          Not for a conversation opened from Home/Office: that one closes back there,
                          not to this list, so the list would only be extra work behind it. */}
                      {!chatFromContext && (
                        <motion.div
                          key="chat-list"
                          data-trace="chat-list"
                          // willChange: its own compositing layer up front, rather than discovered
                          // mid-animation.
                          style={{ willChange: 'transform', pointerEvents: activeChatEntity ? 'none' : undefined }}
                          aria-hidden={!!activeChatEntity}
                          // z-0 against the conversation's z-10: the conversation is the card sliding
                          // over it, on top for the whole journey ("starter 2/3 ferdig lukka").
                          className="absolute inset-0 z-0 overflow-y-auto px-3 py-3 pb-28 bg-neutral-900 rounded-t-2xl"
                          initial={false}
                          animate={{ transform: activeChatEntity ? 'translateX(-33%)' : 'translateX(0%)' }}
                          transition={CHAT_PUSH_TRANSITION}
                        >
                            <ChatSidebar
                workspaceId={activeWorkspaceId}
                closing={chatClosing}
                // Desktop only: on mobile Rooms already live under Office, and adding them here too
                // would put the same list in two places on the surface that has least room for it.
                onSelectRoom={
                  isMobile
                    ? undefined
                    : (roomId) => {
                        setActiveOfficeUserId(null);
                        setActiveOfficeRoomId(roomId);
                        setActiveView('office');
                      }
                }
              />
                        </motion.div>
                      )}
                      <AnimatePresence initial={false}>
                        {activeChatEntity && (
                          <motion.div
                            key="chat-panel"
                            data-trace="chat-panel"
                            // p-2 lives here, not on the shared wrapper — see that wrapper's own
                            // comment. Inside the animated pane it simply travels along.
                            style={{ willChange: 'transform' }}
                            // No p-2: the conversation now runs edge to edge and full height. The
                            // inset drew a hard line across the top of the panel — "chatten klipper
                            // på en måte i toppen... hadde sett bedre hvis det gikk hele veien opp".
                            className="absolute inset-0 z-10 bg-neutral-950"
                            initial={chatFromContext ? false : { transform: 'translateX(100%)' }}
                            animate={{ transform: 'translateX(0%)' }}
                            exit={{ transform: 'translateX(100%)' }}
                            transition={CHAT_PUSH_TRANSITION}
                          >
                            <ChatPanel />
                          </motion.div>
                        )}
                      </AnimatePresence>
                    </div>
                  ) : (
                    <ChatPanel />
                  )}
                </div>
                {activeThreadRootMessage && (
                  <ChatThreadPanel
                    rootMessage={activeThreadRootMessage}
                    onClose={() => setActiveThreadRootId(null)}
                    fullWidth={isMobile}
                  />
                )}
              </div>
            ) : activeView === 'docs' ? (
              // Flat, workspace-wide list — no more "pick a Space first" gate. A Doc still lives
              // wherever it was actually filed (unchanged data model, see lib/docFolderTree.ts's
              // getAllWorkspaceDocs); this just reads across every Space in the current workspace
              // at once instead of requiring one to already be selected. "New doc" is no longer
              // offered from here — creating one is inherently a per-Space action (which Space
              // would an aggregate view even file it under?), so that stays where it already lives:
              // inside a Space's own board view.
              <DocsBrowser
                // realSheetWorkspace, not currentWorkspace. The two halves of this screen are "the
                // company's docs" and "mine", and currentWorkspace is whichever workspace happens
                // to be active — which is the PERSONAL one whenever you arrive here from My Tasks.
                // Both halves then listed the same private Spaces, under a toggle whose first option
                // said "Workspace". Reported as the Space dropdown only ever offering the personal
                // Spaces. This falls back to the last real workspace exactly like every other
                // "come back to a real workspace" path in this file.
                spaces={realSheetWorkspace?.spaces ?? []}
                personalSpaces={personalWorkspace?.spaces ?? []}
                workspaceName={realSheetWorkspace?.name ?? 'Workspace'}
                onOpenDoc={(spaceId, folderId, docId) => {
                  setModalTaskStack([]);
                  // Switch workspace first when the doc lives in the other half. setNavigation
                  // points at a Space, and a Space belongs to exactly one workspace — opening a
                  // private doc while a team workspace is active would have left the two disagreeing
                  // about where you are.
                  const owner = workspaces.find((w) => w.spaces.some((sp) => sp.id === spaceId));
                  if (owner && owner.id !== activeWorkspaceId) setActiveWorkspaceId(owner.id);
                  setNavigation(spaceId, []);
                  setDocsNavigation(folderId, docId);
                }}
                onDeleteDocRequest={setSpaceDocToDelete}
                // Creates it, then navigates straight into the new doc — same
                // create-and-open behavior the sidebar's own "+ New > Doc" has, so the Docs tab
                // isn't the one place that leaves you to hunt for what you just made.
                onCreateDoc={async (spaceId) => {
                  const doc = await createSpaceDoc(spaceId, null, { title: 'Untitled' });
                  if (!doc) return;
                  setModalTaskStack([]);
                  setNavigation(spaceId, []);
                  setDocsNavigation(null, doc.id);
                }}
              />
            ) : activeView === 'calendar' ? (
              <div className="flex-1 min-h-0">
                <CalendarView
                  tasks={calendarTasksWithDates}
                  events={calendarEventsWithRepeats}
                  statuses={statuses}
                  workspaces={workspaces}
                  showWeekNumbers={!hideWeekNumbers}
                  // A custom date's item opens the task it belongs to.
                  onOpenTask={(id) => setModalTaskStack([parsePlannerMarkerId(id)?.taskId ?? id])}
                  // An occurrence opens its series, remembering which day was clicked (for "delete only this one").
                  onOpenEvent={(id) => {
                    const occ = parseOccurrenceId(id);
                    setEventOccurrenceKey(occ?.key ?? null);
                    setEventDetailId(occ?.eventId ?? id);
                  }}
                  onRequestCreateTask={(date, endDate) => {
                    setCreateTaskDefaultDate(date.toISOString());
                    setCreateTaskDefaultEndDate(endDate ? endDate.toISOString() : null);
                    setCreateTaskOpen(true);
                  }}
                  onOpenFilter={() => setMobileCalendarFilterOpen(true)}
                />
              </div>
            ) : showingSpaceHome ? (
              <SpaceHome
                space={currentSpace!}
                tasks={tasks}
                onNavigateList={(listId) => setNavigation(currentSpace!.id, [listId])}
              />
            ) : (
            /* On mobile this "table shell" mostly disappears — no border/shared background, no
               forced min-width (that alone was still causing horizontal scroll even after
               TaskRow's own mobile layout stopped needing it, since it's an inline style keyed
               off the desktop grid's column widths regardless of which layout actually renders
               inside) — each TaskRow.tsx card below carries its own elevated background instead. */
            <>
            {/* Archive is a MODE, not a place — it swaps the list's contents and then stays on until
                it is switched off. On desktop a small header button lit up to say so; on mobile the
                only indicator was inside the popup menu, which closes the moment you use it, so you
                landed on a board full of unfamiliar tasks with nothing anywhere saying why.
                Reported exactly that way: "vanskelig å vite at jeg er inne i arkiv i det hele tatt."
                An unmissable banner with its own way out, on both layouts. Amber rather than the
                app's usual neutral chrome, for the same reason the message-of-the-day banner is:
                this is a temporary state the user should notice they are in, not part of the
                furniture. */}
            {showArchived && (
              <div className="mb-2 flex items-center justify-between gap-3 rounded-lg border border-amber-500/40 bg-amber-500/10 px-3 py-2">
                <span className="min-w-0 text-[11px] text-amber-300">
                  <span className="font-semibold">Viewing archive</span>
                  <span className="text-amber-300/70"> — archived tasks, lists and spaces</span>
                </span>
                <button
                  onClick={() => setShowArchived(false)}
                  className="shrink-0 rounded border border-amber-500/40 px-2.5 py-1 text-[11px] font-medium text-amber-200 hover:bg-amber-500/20 cursor-pointer"
                >
                  Exit archive
                </button>
              </div>
            )}
            <div className={isMobile ? 'rounded' : 'bg-neutral-900/60 border border-neutral-800/80 rounded overflow-x-auto shadow-sm'}>
              <div style={{ minWidth: isMobile ? undefined : tableMinWidth }}>
              <div
                className="hidden md:grid items-center px-4 py-2.5 text-[10px] font-semibold text-neutral-500 uppercase tracking-wider border-b border-neutral-800 bg-neutral-950/40"
                style={{ gridTemplateColumns: rowGridTemplate }}
              >
                <div className="flex items-center">
                  {filteredTasks.length > 0 && (() => {
                    const allSelected = filteredTasks.every((t) => selectedIds.has(t.id));
                    // Some but not all: the same solid box with a dash; a click then selects them all.
                    const someSelected = !allSelected && filteredTasks.some((t) => selectedIds.has(t.id));
                    return (
                      <button
                        onClick={() => selectAllShown(!allSelected)}
                        title={allSelected ? 'Deselect all' : 'Select all'}
                        className={`w-3.5 h-3.5 rounded border flex items-center justify-center cursor-pointer transition ${
                          allSelected || someSelected ? 'bg-blue-500 border-blue-500 text-white' : 'border-neutral-600 hover:border-neutral-400'
                        }`}
                      >
                        {allSelected ? <Check className="w-2.5 h-2.5" strokeWidth={3} /> : someSelected ? <Minus className="w-2.5 h-2.5" strokeWidth={3} /> : null}
                      </button>
                    );
                  })()}
                </div>
                <div className="relative flex items-center gap-1.5 pr-2">
                  <button onClick={() => toggleSort('name')} className="flex items-center gap-1 hover:text-neutral-300 cursor-pointer text-left">
                    Name <SortIcon field="name" />
                  </button>
                  {/* Always there, not only on hover: "vi må ha 3 prikker, ved siden av 'Name' … så vi har
                      mulighet til å åpne menyen og trykke 'Edit Statuses'" — a List whose Status column is
                      hidden had no way to its statuses but the sidebar's Space menu. */}
                  <FloatingPopover
                    open={listOptionsOpen}
                    onClose={() => setListOptionsOpen(false)}
                    panelClassName="w-52 bg-neutral-900 border border-neutral-800 rounded-xl shadow-2xl p-1.5 normal-case tracking-normal"
                    anchor={
                      <button
                        onClick={() => setListOptionsOpen((o) => !o)}
                        title="List options"
                        className="w-5 h-5 rounded flex items-center justify-center text-neutral-500 hover:text-neutral-200 hover:bg-neutral-800 cursor-pointer"
                      >
                        <MoreHorizontal className="w-3.5 h-3.5" />
                      </button>
                    }
                  >
                    <p className="px-2 pt-1 pb-1 text-[10px] font-semibold text-neutral-500">List options</p>
                    <button
                      disabled={!currentSpace}
                      onClick={() => {
                        setListOptionsOpen(false);
                        // The open List's statuses when one List is open — not the whole Space's.
                        openStatusEditor(null, false, activeListIds.size === 1 ? [...activeListIds][0] : null);
                      }}
                      className="w-full flex items-center gap-2.5 px-2 py-1.5 rounded-lg text-left text-[12.5px] text-neutral-200 hover:bg-neutral-800 cursor-pointer disabled:opacity-50 disabled:cursor-default disabled:hover:bg-transparent"
                    >
                      <Settings2 className="w-3.5 h-3.5 text-neutral-400 shrink-0" />
                      Edit statuses
                    </button>
                    {!currentSpace && (
                      <p className="px-2 pb-1 text-[10.5px] text-neutral-500">Open a Space to edit its statuses.</p>
                    )}
                  </FloatingPopover>
                  <ColumnResizeHandle onResize={(d) => resizeColumn('name', d)} onReset={() => resetColumnWidth('name')} />
                </div>
                <DndContext sensors={columnSensors} collisionDetection={closestCenter} onDragEnd={handleColumnDragEnd}>
                  <SortableContext items={activeColumns.map((c) => c.key)} strategy={horizontalListSortingStrategy}>
                    {activeColumns.map((col) => (
                      <SortableColumnHeader
                        key={col.key}
                        col={col}
                        onToggleSort={() => (col.kind === 'startDate' || col.kind === 'dueDate' ? toggleSort(col.kind) : undefined)}
                        sortIcon={col.kind === 'startDate' || col.kind === 'dueDate' ? <SortIcon field={col.kind} /> : null}
                        onContextMenuOpen={(e) => setColumnMenu({ x: e.clientX, y: e.clientY, col })}
                        onResize={(d) => resizeColumn(col.key, d)}
                        onResetWidth={() => resetColumnWidth(col.key)}
                      />
                    ))}
                  </SortableContext>
                </DndContext>
                <div className="text-right">Action</div>
              </div>

              {/* data-task-list: the rows a task dragged here is placed among (the drop-target effect). */}
              <div data-task-list className={isMobile ? 'flex flex-col gap-2' : 'divide-y divide-neutral-800/50'}>
                {/* The check sits OUTSIDE AnimatePresence, not inside it. Inside, flipping to
                    null asked AnimatePresence to play an exit animation for every row at once —
                    each TaskRow exits with opacity, scale, a y-offset and a blur filter, and with
                    102 tasks in the list that was 92ms of animating things nobody can see, behind
                    a sheet that already covers them. Outside, the whole subtree simply unmounts.
                    Measured before and after: 370ms → 0ms for the workspace switch itself, with
                    this remaining 92ms only for the case of leaving a large list open. */}
                {/* `&& !boardPushing`: without it, going Back blanked this list the instant the
                    drawer opened, so the page that slid away was an empty card rather than the list
                    you were looking at — reported as the view "klipper til et annet bilde". The
                    gate's purpose is to keep the board from re-rendering behind a *static* sheet;
                    during a push the board is the thing being animated and has to be there. */}
                {isMobile && (mobileSpacesOpen || mobilePersonalSpacesOpen) && !boardPushing ? null : (
                <AnimatePresence mode="popLayout" initial={false} key={taskListNavKey}>
                  {/* Nothing is rendered while a full-screen tree sheet covers the board. This is
                      the Spaces/My Tasks stutter, measured rather than guessed at: tapping Spaces
                      blocked the main thread for 370ms starting AT the tap, with the sheet's own
                      first render landing 127ms inside that block — so the time was never going
                      into building the sheet. Opening the sheet also switches workspace, and the
                      board underneath dutifully re-rendered every TaskRow of the newly selected
                      workspace (each a framer-motion component with layout animations) behind a
                      sheet that completely covers it.
                      The evidence is in the asymmetry: My Tasks does the identical work against
                      the near-empty personal workspace and blocked for 51ms, painting its sheet in
                      22ms against Spaces' 144ms — same sheet, three spaces each, and a sixfold
                      difference that tracks the *content behind it*, not the sheet.
                      This defers that work rather than deleting it: closing the sheet still has to
                      render the board. But by then a destination has been chosen and the render is
                      not competing with the tap that is being animated. */}
                  {/* Top-level rows are this AnimatePresence's own children, so a task leaving the list
                      keeps its exit. A task's subtasks are not rows of their own here: they sit in a
                      slot after it (renderSubtaskSlot) that rolls down to reveal them and back up. */}
                  {listRows
                    .filter((r) => r.depth === 0)
                    .flatMap(({ task, subtaskCount }) => [
                      renderListRow(task, 0, subtaskCount, true),
                      // Phones do not fold subtasks out; an empty slot there would only add a gap.
                      subtaskCount > 0 && !isMobile ? renderSubtaskSlot(task, 1) : null,
                    ])}
                </AnimatePresence>
                )}
                {/* Loads the next page when scrolled into view. A sentinel plus IntersectionObserver
                    rather than a scroll handler: the observer fires only when this element actually
                    becomes visible, where a scroll listener runs on every frame of every scroll and
                    would be its own performance problem. The button is the fallback for browsers
                    without IntersectionObserver, and doubles as an honest signal that the list is
                    longer than what is on screen. */}
                {!(isMobile && (mobileSpacesOpen || mobilePersonalSpacesOpen) && !boardPushing) &&
                  filteredTasks.length > visibleTaskCount && (
                    <TaskListSentinel
                      remaining={filteredTasks.length - visibleTaskCount}
                      onLoadMore={() => setVisibleTaskCount((n) => n + TASK_PAGE_SIZE)}
                    />
                  )}

                {activeAdd ? (
                  // Who and when can be set before the task exists (components/QuickAddTaskRow.tsx).
                  <QuickAddTaskRow
                    listId={quickAddTarget()?.listId ?? null}
                    gridTemplate={isMobile ? undefined : rowGridTemplate}
                    inputRef={newTaskInputRef}
                    onAdd={(title, extras) => quickAddTask(title, extras) !== null}
                    onCancel={() => setActiveAdd(false)}
                  />
                ) : (
                  !showArchived && (
                    <button
                      onClick={() => (isMobile ? setTaskComposerOpen(true) : setActiveAdd(true))}
                      className="w-full text-left px-4 py-3.5 md:py-2 text-sm md:text-xs font-medium text-neutral-400 hover:bg-neutral-800/40 hover:text-blue-400 transition flex items-center gap-2 cursor-pointer"
                    >
                      <span className="font-bold text-blue-400">+</span> Add Task
                    </button>
                  )
                )}
              </div>
              </div>
            </div>
            {/* The archive, on a phone: under the list, where the end of your tasks is — asked for
                as "under selve arket … under tasksa". It was only in the launcher menu, far from
                the list it changes. Desktop keeps its toolbar button. */}
            {isMobile && (
              <div className="flex justify-center pt-6 pb-2">
                <button
                  onClick={() => setShowArchived(!showArchived)}
                  className={`flex items-center gap-1.5 px-4 py-2 rounded-full text-[13px] font-medium border cursor-pointer transition active:scale-95 ${
                    showArchived ? 'text-amber-300 border-amber-500/40 bg-amber-500/10' : 'text-neutral-500 border-neutral-800'
                  }`}
                >
                  <Archive className="w-3.5 h-3.5" /> {showArchived ? 'Exit archive' : 'Archive'}
                </button>
              </div>
            )}
            </>
            )}
          </div>
        </div>
      </motion.main>
      </div>

      {/* Hidden entirely (not just visually) while an actual conversation is open on mobile — an
          open DM/channel should read as its own full-screen destination, matching the reference
          the user pointed at: no floating nav in front of the message list/input, only the header's
          own Back button (already wired to setActiveChatChannelId(null), see the header row above)
          gets you out. The channel/DM *picker* (ChatSidebar, shown when nothing's picked yet) still
          gets the floating nav like every other screen — only an actually-open conversation hides
          it. */}
      {/* Hidden, not unmounted. Unmounting it meant every exit from a conversation REMOUNTED the
          whole nav: its measured heights reset to their initial guesses, its AnimatePresence
          children re-entered, and the result was a visible flourish that reads as the menu opening
          and shutting again — reported as "en rar 'lukke' animasjon... som om menyen var åpen og
          lukket veldig fort" on pressing Back out of a DM. A previous round suppressed the height
          transition until the first measurement, which removed one symptom without removing the
          cause; there is no reason for this component to be torn down and rebuilt just to be
          invisible for a while. Kept mounted, it also stays measurable (offsetHeight is unaffected
          by a transform, unlike `display:none`), so the ResizeObserver values stay correct.
          Hidden with opacity + pointer-events rather than a transform: this wrapper has no height of
          its own (every child inside is `fixed`), so a translate would move nothing — and worse, a
          transform on an ancestor makes `position: fixed` resolve against that ancestor instead of
          the viewport, which would break the nav's placement the moment the wrapper ever gained
          height. `display:none` is out for the opposite reason: it would zero the measurements this
          component reads back. */}
      {/* The movement itself lives on the nav's own fixed island (MobileBottomNav.tsx) — see the
          `hidden` prop's comment there for why it cannot live on this wrapper. A fade applied here
          was the previous attempt and it was both the wrong effect and, reported twice, no effect
          at all: "menyen forsvinner nå, men med hard cut". This element now only carries the
          accessibility flag. */}
      <div aria-hidden={navHidden}>
      <MobileBottomNav
        navTabs={visibleNavTabs}
        hidden={navHidden}
        behind={navHidden || boardPushing}
        menuOpen={mobileMenuOpen}
        onOpenMenu={() => setMobileMenuOpen(true)}
        onCloseMenu={() => setMobileMenuOpen(false)}
        onOpenSpaces={openMobileSpaces}
        spacesOpen={mobileSpacesOpen}
        pinnedTile={pinnedMobileTile}
        onNavigate={closeMobileOverlays}
        contentTiles={mobileGridTabs}
        meItems={meNavItems}
        onSelectTile={pinMobileMenuTile}
        onOpenSettings={() => {
          // Same rule as the header control: settings for the place you are in. Without this the
          // menu's gear always opened the Workspace half, including from Home.
          setSettingsInitialTab(inOfficeContext ? 'general' : 'account');
          setSettingsOpen(true);
        }}
        onOpenTrash={() => setTrashOpen(true)}
        showArchived={showArchived}
        onToggleArchive={() => setShowArchived(!showArchived)}
        realWorkspaces={workspaces.filter((w) => !w.isPersonal)}
        activeWorkspaceId={activeWorkspaceId}
        onSelectWorkspace={setActiveWorkspaceId}
        onCreateWorkspace={() => setCreatingWorkspace(true)}
      />
      </div>

      {/* Standalone "zero real workspace" fallback — a fixed floating pill, always visible and
          always tappable regardless of which mobile-only overlay (Spaces sheet, popup menu,
          Chat/Planner filter sheets) happens to be open on top of everything else, since none of
          those are guaranteed reachable yet when there's no real workspace to browse (the whole
          popup-menu's dynamic 4th-slot shortcut/open-grid behavior depends on activeView/pinned-tile
          state that's easy to get stuck in an unexpected combination the very first time a fresh
          account has nothing to land on). z-[65]: above the popup menu's own island (z-50) and its
          backdrop (z-40), and above MobileSpacesSheet (z-30) — this needs to stay tappable no matter
          what's already showing underneath it. Gone the moment a real workspace exists; this is
          strictly the "how do I even get started" bootstrap, not a permanent nav element.

          `!mobileMenuOpen`: the one overlay it must NOT sit on top of is the popup menu itself —
          reported live on an iPhone 15 ("+ workspace above popupmenu (the blue button)"), where
          it floated over the open menu panel as a stray blue pill. The menu is exactly the surface
          that already offers "New workspace" (AppLauncherGrid's own switcher accordion), so
          keeping this visible there is pure duplication on top of the visual clash — while the
          z-[65] stacking above every *other* overlay is still what makes this a reliable
          bootstrap. */}
      {!hasRealWorkspace && !mobileMenuOpen && (
        <button
          onClick={() => {
            setMobileMenuOpen(false);
            setCreatingWorkspace(true);
          }}
          className="md:hidden fixed z-[65] right-4 bottom-[calc(env(safe-area-inset-bottom)+92px)] bg-blue-600 hover:bg-blue-500 text-white text-xs font-semibold pl-3 pr-4 py-2.5 rounded-full shadow-xl shadow-black/50 flex items-center gap-1.5 cursor-pointer"
        >
          <Plus className="w-3.5 h-3.5" /> New workspace
        </button>
      )}

      {/* ================= BULK ACTION BAR ================= */}
      {selectedIds.size > 0 && (
        <div className="fixed bottom-6 left-1/2 -tranneutral-x-1/2 z-40 bg-neutral-900 border border-neutral-700 rounded-xl shadow-2xl px-4 py-2.5 flex items-center gap-3">
          <span className="text-xs text-neutral-300 font-medium">{selectedIds.size} selected</span>
          <div className="w-px h-5 bg-neutral-700"></div>
          {/* Done first, and separate from Archive, because they are not the same thing: finishing
              a task is the everyday action and archiving is putting it away. They happened to share
              a mechanism, which is a reason to keep the code together and not the labels. */}
          <button onClick={() => bulkArchive(true)} className="text-xs text-neutral-300 hover:text-app-strong px-2 py-1 rounded hover:bg-neutral-800 cursor-pointer flex items-center gap-1.5">
            <Check className="w-3.5 h-3.5" /> Done
          </button>
          <button onClick={() => bulkArchive(false)} className="text-xs text-neutral-300 hover:text-app-strong px-2 py-1 rounded hover:bg-neutral-800 cursor-pointer flex items-center gap-1.5">
            <Archive className="w-3.5 h-3.5" /> Reopen
          </button>
          <div className="relative">
            <button
              onClick={(e) => {
                e.stopPropagation();
                setBulkStatusOpen((o) => !o);
                setBulkMoveOpen(false);
              }}
              className="text-xs text-neutral-300 hover:text-app-strong px-2 py-1 rounded hover:bg-neutral-800 cursor-pointer flex items-center gap-1.5"
            >
              <CircleDot className="w-3.5 h-3.5" /> Status
            </button>
            {bulkStatusOpen && (
              <div onClick={(e) => e.stopPropagation()} className="absolute z-20 bottom-9 left-1/2 -translate-x-1/2 w-56 bg-neutral-900 border border-neutral-800 rounded-xl shadow-xl p-1.5 max-h-72 overflow-y-auto">
                <p className="px-2 pt-1 pb-1 text-[10px] font-semibold text-neutral-500">Set status for {selectedIds.size}</p>
                {(() => {
                  const choices = bulkStatusChoices();
                  if (choices.length === 0) {
                    return <p className="px-2 py-1.5 text-[11px] text-neutral-500">These tasks are in Spaces with no statuses in common.</p>;
                  }
                  return choices.map((st) => (
                    <button
                      key={st.id}
                      onClick={() => bulkSetStatus(st)}
                      className="w-full flex items-center gap-2.5 px-2 py-1.5 rounded-lg text-left hover:bg-neutral-800 cursor-pointer"
                    >
                      <StatusGlyph kind={statusKind(st)} color={st.color} icon={st.icon} size={14} />
                      <span className="flex-1 truncate text-[11px] font-bold uppercase tracking-wide text-neutral-200">{st.name}</span>
                    </button>
                  ));
                })()}
              </div>
            )}
          </div>
          <div className="relative">
            <button
              onClick={(e) => {
                e.stopPropagation();
                setBulkMoveOpen(!bulkMoveOpen);
                setBulkStatusOpen(false);
              }}
              className="text-xs text-neutral-300 hover:text-app-strong px-2 py-1 rounded hover:bg-neutral-800 cursor-pointer flex items-center gap-1.5"
            >
              <FolderInput className="w-3.5 h-3.5" /> Move to...
            </button>
            {bulkMoveOpen && (
              <div onClick={(e) => e.stopPropagation()} className="absolute z-20 bottom-9 left-1/2 -tranneutral-x-1/2 w-56 bg-neutral-900 border border-neutral-800 rounded-xl shadow-xl p-1.5 max-h-56 overflow-y-auto">
                {allListsFlat.map((l) => (
                  <button
                    key={l.id}
                    onClick={() => bulkMoveToList(l.id)}
                    className="w-full text-left text-[11px] text-neutral-300 px-2 py-1.5 rounded hover:bg-neutral-800/60 cursor-pointer"
                  >
                    <span className="text-neutral-500">{l.spaceName} /</span> {l.name}
                  </button>
                ))}
              </div>
            )}
          </div>
          <button onClick={bulkDelete} className="text-xs text-red-400 hover:text-red-300 px-2 py-1 rounded hover:bg-red-500/10 cursor-pointer flex items-center gap-1.5">
            <Trash2 className="w-3.5 h-3.5" /> Delete
          </button>
          <div className="w-px h-5 bg-neutral-700"></div>
          <button onClick={clearSelection} className="text-xs text-neutral-500 hover:text-neutral-300 px-2 py-1 cursor-pointer">
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {/* ================= CONTEXT MENU: TASK ================= */}
      {taskMenu && (
        <>
          <div data-escape-closes="" className="fixed inset-0 z-[60]" onClick={() => setTaskMenu(null)} onContextMenu={(e) => { e.preventDefault(); setTaskMenu(null); }} />
          <div className="fixed z-[61] w-48 bg-neutral-900 border border-neutral-800 rounded-xl shadow-2xl py-1" style={contextMenuPosition(taskMenu.x, taskMenu.y)} ref={(el) => fitMenuElement(el, taskMenu.x, taskMenu.y)}>
            <button
              onClick={() => {
                setModalTaskStack([taskMenu.task.id]);
                setTaskMenu(null);
              }}
              className="w-full text-left px-3 py-1.5 text-xs text-neutral-300 hover:bg-neutral-800/60 cursor-pointer flex items-center gap-2"
            >
              <Maximize2 className="w-3.5 h-3.5" /> Open
            </button>
            <button
              onClick={() => {
                setTemplateSaveTarget(taskMenu.task);
                setTemplateName(taskMenu.task.title);
                setTaskMenu(null);
              }}
              className="w-full text-left px-3 py-1.5 text-xs text-neutral-300 hover:bg-neutral-800/60 cursor-pointer flex items-center gap-2"
            >
              <Bookmark className="w-3.5 h-3.5" /> Save as template
            </button>
            <button
              onClick={() => {
                setTemplatePicker({ mode: 'apply', taskId: taskMenu.task.id });
                setTaskMenu(null);
              }}
              className="w-full text-left px-3 py-1.5 text-xs text-neutral-300 hover:bg-neutral-800/60 cursor-pointer flex items-center gap-2"
            >
              <ClipboardList className="w-3.5 h-3.5" /> Apply template
            </button>
            <button
              onClick={() => {
                setRenamingTaskId(taskMenu.task.id);
                setTaskMenu(null);
              }}
              className="w-full text-left px-3 py-1.5 text-xs text-neutral-300 hover:bg-neutral-800/60 cursor-pointer flex items-center gap-2"
            >
              <Pencil className="w-3.5 h-3.5" /> Rename
            </button>
            <button
              onClick={() => {
                duplicateTask(taskMenu.task.id);
                setTaskMenu(null);
              }}
              className="w-full text-left px-3 py-1.5 text-xs text-neutral-300 hover:bg-neutral-800/60 cursor-pointer flex items-center gap-2"
            >
              <Copy className="w-3.5 h-3.5" /> Duplicate
            </button>
            {/* A duplicate several times over, each copy's dates one step further on (TaskSeriesDialog). */}
            <button
              onClick={() => {
                setSeriesTask(taskMenu.task);
                setTaskMenu(null);
              }}
              className="w-full text-left px-3 py-1.5 text-xs text-neutral-300 hover:bg-neutral-800/60 cursor-pointer flex items-center gap-2"
            >
              <Repeat className="w-3.5 h-3.5" /> Create next…
            </button>
            <button
              onClick={() => {
                // Same picker the drag-and-drop "dropped on a Folder/Space with several Lists"
                // flow already uses (taskListPicker) — offered here as a direct, no-drag way to
                // move a task to any List, which also happens to be the easiest way to pull a
                // subtask back out to the top level (moveTaskToListAndUnparent clears its
                // parentId too) after an accidental drag-onto-another-task nest.
                // name and path kept apart, not pre-joined into one string. As a single
                // "Space / Folder / List" label, truncation ate the END — which is the list name,
                // the one part you actually need. Every entry read "Innholdsskapelse / Gaming / …"
                // and told you everything except which list you were about to pick. Reported with
                // a screenshot.
                const options = workspaces.flatMap((w) => w.spaces).flatMap((s) =>
                  s.lists
                    .filter((l) => !l.archived)
                    .map((l) => {
                      const full = listPathLabel(s, l.id);
                      const cut = full.lastIndexOf(' / ');
                      return {
                        id: l.id,
                        label: full,
                        name: cut === -1 ? full : full.slice(cut + 3),
                        path: cut === -1 ? s.name : `${s.name} / ${full.slice(0, cut)}`,
                      };
                    })
                );
                const { x, y } = clampMenuPosition(taskMenu.x, taskMenu.y, 224, 288);
                setTaskListPicker({ x, y, taskId: taskMenu.task.id, options });
                setTaskMenu(null);
              }}
              className="w-full text-left px-3 py-1.5 text-xs text-neutral-300 hover:bg-neutral-800/60 cursor-pointer flex items-center gap-2"
            >
              <FolderInput className="w-3.5 h-3.5" /> Move to...
            </button>
            <button
              onClick={() => {
                handleArchiveClick(taskMenu.task);
                setTaskMenu(null);
              }}
              className="w-full text-left px-3 py-1.5 text-xs text-neutral-300 hover:bg-neutral-800/60 cursor-pointer flex items-center gap-2"
            >
              {taskMenu.task.archived ? (
                <>
                  <Undo2 className="w-3.5 h-3.5" /> Restore from archive
                </>
              ) : (
                <>
                  <CheckCircle2 className="w-3.5 h-3.5" /> Mark as done
                </>
              )}
            </button>
            <div className="border-t border-neutral-800 my-1"></div>
            <button onClick={() => handleDeleteTask(taskMenu.task)} className="w-full text-left px-3 py-1.5 text-xs text-red-400 hover:bg-red-500/10 cursor-pointer flex items-center gap-2">
              <Trash2 className="w-3.5 h-3.5" /> Delete
            </button>
          </div>
        </>
      )}

      {/* ================= CONTEXT MENU: SPACE ================= */}
      {spaceMenu && (
        <>
          <div data-escape-closes="" className="fixed inset-0 z-[60]" onClick={() => setSpaceMenu(null)} onContextMenu={(e) => { e.preventDefault(); setSpaceMenu(null); }} />
          <div className="fixed z-[61] w-48 bg-neutral-900 border border-neutral-800 rounded-xl shadow-2xl py-1" style={contextMenuPosition(spaceMenu.x, spaceMenu.y)} ref={(el) => fitMenuElement(el, spaceMenu.x, spaceMenu.y)}>
            <button onClick={() => startEditSpace(spaceMenu.space)} className="w-full text-left px-3 py-1.5 text-xs text-neutral-300 hover:bg-neutral-800/60 cursor-pointer flex items-center gap-2">
              <Pencil className="w-3.5 h-3.5" /> Edit Space
            </button>
            {/* Also the way in on a phone, which has no column headers and no status groups. */}
            <button
              onClick={() => {
                openStatusEditor(spaceMenu.space.id);
                setSpaceMenu(null);
              }}
              className="w-full text-left px-3 py-1.5 text-xs text-neutral-300 hover:bg-neutral-800/60 cursor-pointer flex items-center gap-2"
            >
              <Palette className="w-3.5 h-3.5" /> Edit statuses
            </button>
            {canManageCurrentWorkspace && (
              <button
                onClick={() => {
                  setAccessControlTarget({ kind: 'space', id: spaceMenu.space.id, label: 'Space', isPrivate: spaceMenu.space.isPrivate, accessJson: spaceMenu.space.accessJson });
                  setSpaceMenu(null);
                }}
                className="w-full text-left px-3 py-1.5 text-xs text-neutral-300 hover:bg-neutral-800/60 cursor-pointer flex items-center gap-2"
              >
                <Lock className="w-3.5 h-3.5" /> Manage access
              </button>
            )}
            {/* Put away without deleting — a finished show, an old season. See Space.archived. */}
            <button
              onClick={() => {
                const { space } = spaceMenu;
                setSpaceMenu(null);
                void useTaskStore.getState().archiveSpace(space.id, !space.archived);
                // Says where it went: with the "Archived spaces" row gone, the Archive toggle is the
                // only way back to it.
                showToast(space.archived ? `Unarchived ${space.name}` : `Archived ${space.name} — find it under Archive`);
              }}
              className="w-full text-left px-3 py-1.5 text-xs text-neutral-300 hover:bg-neutral-800/60 cursor-pointer flex items-center gap-2"
            >
              <Archive className="w-3.5 h-3.5" /> {spaceMenu.space.archived ? 'Unarchive space' : 'Archive space'}
            </button>
            <button
              onClick={() => {
                setSpaceToDelete(spaceMenu.space);
                setSpaceMenu(null);
              }}
              className="w-full text-left px-3 py-1.5 text-xs text-red-400 hover:bg-neutral-800/60 cursor-pointer flex items-center gap-2"
            >
              <Trash2 className="w-3.5 h-3.5" /> Delete space
            </button>
          </div>
        </>
      )}

      {/* ================= CONTEXT MENU: FOLDER ================= */}
      {folderMenu && (
        <>
          <div data-escape-closes="" className="fixed inset-0 z-[60]" onClick={() => setFolderMenu(null)} onContextMenu={(e) => { e.preventDefault(); setFolderMenu(null); }} />
          <div className="fixed z-[61] w-48 bg-neutral-900 border border-neutral-800 rounded-xl shadow-2xl py-1" style={contextMenuPosition(folderMenu.x, folderMenu.y)} ref={(el) => fitMenuElement(el, folderMenu.x, folderMenu.y)}>
            <button onClick={() => startEditFolder(folderMenu.folder)} className="w-full text-left px-3 py-1.5 text-xs text-neutral-300 hover:bg-neutral-800/60 cursor-pointer flex items-center gap-2">
              <Pencil className="w-3.5 h-3.5" /> Edit appearance
            </button>
            <button
              onClick={() => {
                setRenameFolderId(folderMenu.folder.id);
                setFolderMenu(null);
              }}
              className="w-full text-left px-3 py-1.5 text-xs text-neutral-300 hover:bg-neutral-800/60 cursor-pointer flex items-center gap-2"
            >
              <Pencil className="w-3.5 h-3.5" /> Rename
            </button>
            <button
              onClick={() => {
                duplicateFolder(folderMenu.folder.id);
                setFolderMenu(null);
              }}
              className="w-full text-left px-3 py-1.5 text-xs text-neutral-300 hover:bg-neutral-800/60 cursor-pointer flex items-center gap-2"
            >
              <Copy className="w-3.5 h-3.5" /> Duplicate
            </button>
            {canManageCurrentWorkspace && (
              <button
                onClick={() => {
                  setAccessControlTarget({ kind: 'folder', id: folderMenu.folder.id, spaceId: folderMenu.folder.spaceId, label: 'Folder', isPrivate: folderMenu.folder.isPrivate, accessJson: folderMenu.folder.accessJson });
                  setFolderMenu(null);
                }}
                className="w-full text-left px-3 py-1.5 text-xs text-neutral-300 hover:bg-neutral-800/60 cursor-pointer flex items-center gap-2"
              >
                <Lock className="w-3.5 h-3.5" /> Manage access
              </button>
            )}
            <button
              onClick={() => {
                setFolderToDelete(folderMenu.folder);
                setFolderMenu(null);
              }}
              className="w-full text-left px-3 py-1.5 text-xs text-red-400 hover:bg-neutral-800/60 cursor-pointer flex items-center gap-2"
            >
              <Trash2 className="w-3.5 h-3.5" /> Delete
            </button>
          </div>
        </>
      )}

      {/* ================= CONTEXT MENU: LIST ================= */}
      {listMenu && (
        <>
          <div data-escape-closes="" className="fixed inset-0 z-[60]" onClick={() => setListMenu(null)} onContextMenu={(e) => { e.preventDefault(); setListMenu(null); }} />
          <div className="fixed z-[61] w-48 bg-neutral-900 border border-neutral-800 rounded-xl shadow-2xl py-1" style={contextMenuPosition(listMenu.x, listMenu.y)} ref={(el) => fitMenuElement(el, listMenu.x, listMenu.y)}>
            <button
              onClick={() => startEditList(listMenu.list, listMenu.spaceId)}
              className="w-full text-left px-3 py-1.5 text-xs text-neutral-300 hover:bg-neutral-800/60 cursor-pointer flex items-center gap-2"
            >
              <Pencil className="w-3.5 h-3.5" /> Edit List
            </button>
            {/* This List's statuses — the Space's menu edits the Space's. On a phone, with no column
                headers, this is the way to one List's own. */}
            <button
              onClick={() => {
                openStatusEditor(listMenu.spaceId, false, listMenu.list.id);
                setListMenu(null);
              }}
              className="w-full text-left px-3 py-1.5 text-xs text-neutral-300 hover:bg-neutral-800/60 cursor-pointer flex items-center gap-2"
            >
              <Palette className="w-3.5 h-3.5" /> Edit statuses
            </button>
            <button
              onClick={() => {
                setRenameListId(listMenu.list.id);
                setListMenu(null);
              }}
              className="w-full text-left px-3 py-1.5 text-xs text-neutral-300 hover:bg-neutral-800/60 cursor-pointer flex items-center gap-2"
            >
              <Pencil className="w-3.5 h-3.5" /> Rename
            </button>
            <button
              onClick={() => {
                duplicateList(listMenu.list.id);
                setListMenu(null);
              }}
              className="w-full text-left px-3 py-1.5 text-xs text-neutral-300 hover:bg-neutral-800/60 cursor-pointer flex items-center gap-2"
            >
              <Copy className="w-3.5 h-3.5" /> Duplicate
            </button>
            {canManageCurrentWorkspace && (
              <button
                onClick={() => {
                  setAccessControlTarget({ kind: 'list', id: listMenu.list.id, spaceId: listMenu.spaceId, label: 'List', isPrivate: listMenu.list.isPrivate, accessJson: listMenu.list.accessJson });
                  setListMenu(null);
                }}
                className="w-full text-left px-3 py-1.5 text-xs text-neutral-300 hover:bg-neutral-800/60 cursor-pointer flex items-center gap-2"
              >
                <Lock className="w-3.5 h-3.5" /> Manage access
              </button>
            )}
            <button
              onClick={() => {
                archiveList(listMenu.spaceId, listMenu.list.id, !listMenu.list.archived);
                setListMenu(null);
              }}
              className="w-full text-left px-3 py-1.5 text-xs text-neutral-300 hover:bg-neutral-800/60 cursor-pointer flex items-center gap-2"
            >
              {listMenu.list.archived ? (
                <>
                  <Undo2 className="w-3.5 h-3.5" /> Restore from archive
                </>
              ) : (
                <>
                  <Archive className="w-3.5 h-3.5" /> Archive list
                </>
              )}
            </button>
            <button
              onClick={() => {
                setListToDelete({ list: listMenu.list, spaceId: listMenu.spaceId });
                setListMenu(null);
              }}
              className="w-full text-left px-3 py-1.5 text-xs text-red-400 hover:bg-neutral-800/60 cursor-pointer flex items-center gap-2"
            >
              <Trash2 className="w-3.5 h-3.5" /> Delete list
            </button>
          </div>
        </>
      )}

      {/* ================= CONTEXT MENU: DOC ================= */}
      {docMenu && (
        <>
          <div data-escape-closes="" className="fixed inset-0 z-[60]" onClick={() => setDocMenu(null)} onContextMenu={(e) => { e.preventDefault(); setDocMenu(null); }} />
          <div className="fixed z-[61] w-48 bg-neutral-900 border border-neutral-800 rounded-xl shadow-2xl py-1" style={contextMenuPosition(docMenu.x, docMenu.y)} ref={(el) => fitMenuElement(el, docMenu.x, docMenu.y)}>
            <button
              onClick={() => startEditDoc(docMenu.doc, docMenu.spaceId)}
              className="w-full text-left px-3 py-1.5 text-xs text-neutral-300 hover:bg-neutral-800/60 cursor-pointer flex items-center gap-2"
            >
              <Pencil className="w-3.5 h-3.5" /> Edit appearance
            </button>
            <button
              onClick={() => {
                setRenameDocId(docMenu.doc.id);
                setDocMenu(null);
              }}
              className="w-full text-left px-3 py-1.5 text-xs text-neutral-300 hover:bg-neutral-800/60 cursor-pointer flex items-center gap-2"
            >
              <Pencil className="w-3.5 h-3.5" /> Rename
            </button>
            <button
              onClick={() => {
                duplicateSpaceDoc(docMenu.doc.id);
                setDocMenu(null);
              }}
              className="w-full text-left px-3 py-1.5 text-xs text-neutral-300 hover:bg-neutral-800/60 cursor-pointer flex items-center gap-2"
            >
              <Copy className="w-3.5 h-3.5" /> Duplicate
            </button>
            <button
              onClick={() => {
                archiveSpaceDoc(docMenu.spaceId, docMenu.doc.id, !docMenu.doc.archived);
                setDocMenu(null);
              }}
              className="w-full text-left px-3 py-1.5 text-xs text-neutral-300 hover:bg-neutral-800/60 cursor-pointer flex items-center gap-2"
            >
              {docMenu.doc.archived ? (
                <>
                  <Undo2 className="w-3.5 h-3.5" /> Restore from archive
                </>
              ) : (
                <>
                  <Archive className="w-3.5 h-3.5" /> Archive doc
                </>
              )}
            </button>
            <button
              onClick={() => {
                setSpaceDocToDelete(docMenu.doc);
                setDocMenu(null);
              }}
              className="w-full text-left px-3 py-1.5 text-xs text-red-400 hover:bg-neutral-800/60 cursor-pointer flex items-center gap-2"
            >
              <Trash2 className="w-3.5 h-3.5" /> Delete doc
            </button>
          </div>
        </>
      )}

      {/* ================= CONTEXT MENU: COLUMN ================= */}
      {columnMenu && (
        <>
          <div data-escape-closes="" className="fixed inset-0 z-[60]" onClick={() => setColumnMenu(null)} onContextMenu={(e) => { e.preventDefault(); setColumnMenu(null); }} />
          <div className="fixed z-[61] w-48 bg-neutral-900 border border-neutral-800 rounded-xl shadow-2xl py-1" style={contextMenuPosition(columnMenu.x, columnMenu.y)} ref={(el) => fitMenuElement(el, columnMenu.x, columnMenu.y)}>
            <button
              onClick={() => {
                toggleColumn(columnMenu.col.key);
                setColumnMenu(null);
              }}
              className="w-full text-left px-3 py-1.5 text-xs text-neutral-300 hover:bg-neutral-800/60 cursor-pointer flex items-center gap-2"
            >
              <EyeOff className="w-3.5 h-3.5" /> Hide column
            </button>
            {columnMenu.col.kind === 'status' && (
              <button
                onClick={() => {
                  openStatusEditor(null, false, activeListIds.size === 1 ? [...activeListIds][0] : null);
                  setColumnMenu(null);
                }}
                className="w-full text-left px-3 py-1.5 text-xs text-neutral-300 hover:bg-neutral-800/60 cursor-pointer flex items-center gap-2"
              >
                <Palette className="w-3.5 h-3.5" /> Edit statuses
              </button>
            )}
            {columnMenu.col.kind === 'custom' && columnMenu.col.field && (
              <>
                <button
                  onClick={() => {
                    setFieldEditTarget(columnMenu.col.field!);
                    setColumnMenu(null);
                  }}
                  className="w-full text-left px-3 py-1.5 text-xs text-neutral-300 hover:bg-neutral-800/60 cursor-pointer flex items-center gap-2"
                >
                  <Pencil className="w-3.5 h-3.5" /> Edit field
                </button>
                <div className="border-t border-neutral-800 my-1"></div>
                <button
                  onClick={() => {
                    handleDeleteField(columnMenu.col.key, columnMenu.col.label);
                    setColumnMenu(null);
                  }}
                  className="w-full text-left px-3 py-1.5 text-xs text-red-400 hover:bg-red-500/10 cursor-pointer flex items-center gap-2"
                >
                  <Trash2 className="w-3.5 h-3.5" /> Delete field
                </button>
              </>
            )}
          </div>
        </>
      )}

      {/* ================= PICKER: TASK DROPPED ONTO FOLDER/SPACE WITH MULTIPLE LISTS ================= */}
      {taskListPicker && (
        <>
          <div data-escape-closes="" className="fixed inset-0 z-[60]" onClick={() => setTaskListPicker(null)} onContextMenu={(e) => { e.preventDefault(); setTaskListPicker(null); }} />
          {/* Mobile: pinned to the screen rather than to the tap point, and nearly full width.
              A 224px menu positioned at a finger's x/y ran off the right edge and left barely
              enough room for a word, which is what made the truncation so damaging. Desktop keeps
              the anchored-at-the-cursor behaviour, where there is room for it. */}
          <div
            className="fixed z-[61] max-h-72 overflow-y-auto bg-neutral-900 border border-neutral-800 rounded-xl shadow-2xl py-1 inset-x-4 bottom-24 md:inset-x-auto md:bottom-auto md:w-72"
            style={isMobile ? undefined : { top: taskListPicker.y, left: taskListPicker.x }}
          >
            <div className="px-3 py-1 text-[10px] uppercase tracking-wide text-neutral-500">Move to which list?</div>
            {taskListPicker.options.map((opt) => (
              <button
                key={opt.id}
                onClick={() => {
                  moveTaskToListAndUnparent(taskListPicker.taskId, opt.id);
                  setTaskListPicker(null);
                }}
                className="w-full text-left px-3 py-2 hover:bg-neutral-800/60 cursor-pointer"
                title={opt.label}
              >
                {/* The list's own name leads and is allowed the full width; the path sits under it,
                    dimmer and smaller, and is the thing that truncates if anything must. */}
                <span className="block text-xs text-neutral-200 truncate">{opt.name ?? opt.label}</span>
                {opt.path && <span className="block text-[10px] text-neutral-500 truncate">{opt.path}</span>}
              </button>
            ))}
          </div>
        </>
      )}

      {/* ================= EDIT SPACE MODAL ================= */}
      {spaceEditTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-scrim/70 backdrop-blur-xs" {...closeOnBackdrop(() => setSpaceEditTarget(null))}>
          <div onClick={(e) => e.stopPropagation()} className="w-[380px] bg-neutral-900 border border-neutral-800 rounded-xl shadow-2xl overflow-hidden">
            <div className="px-5 py-4 border-b border-neutral-800 flex items-center justify-between">
              <h3 className="font-bold text-sm text-app-strong">Edit Space</h3>
              <button onClick={() => setSpaceEditTarget(null)} className="text-neutral-400 hover:text-app-strong cursor-pointer">
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
            <div className="p-5 space-y-3">
              <div>
                <label className="text-[11px] text-neutral-400 mb-1 block">Name (you can type emoji directly into the text)</label>
                <input
                  value={editSpaceName}
                  onChange={(e) => setEditSpaceName(e.target.value)}
                  placeholder="🚀 Product Dev"
                  className="w-full bg-neutral-950 border border-neutral-700 rounded-lg px-3 py-2 text-xs text-app-strong focus:outline-none focus:border-blue-500"
                />
              </div>
              <div>
                <label className="text-[11px] text-neutral-400 mb-1 block">Color</label>
                <ColorSwatchPicker value={editSpaceColor} onChange={setEditSpaceColor} choices={FIELD_COLOR_CHOICES} />
              </div>
              <div>
                <label className="text-[11px] text-neutral-400 mb-1 block">Icon</label>
                {/* Capped and scrollable. The set grew from 73 icons to 168, and an uncapped wrap grid of 168
                    28px buttons is a dialog taller than the screen. */}
                <div className="flex flex-wrap gap-1.5 max-h-44 overflow-y-auto pr-1">
                  <button
                    onClick={() => setEditSpaceIcon(null)}
                    title="Default (plain color dot)"
                    className={`w-7 h-7 rounded bg-neutral-950 border border-neutral-700 flex items-center justify-center cursor-pointer ${
                      editSpaceIcon === null ? 'border-blue-500' : ''
                    }`}
                  >
                    <span className="w-2.5 h-2.5 rounded-full" style={{ backgroundColor: editSpaceColor }} />
                  </button>
                  {FOLDER_ICON_CHOICES.map((iconKey) => {
                    const Icon = FOLDER_ICON_MAP[iconKey];
                    return (
                      <button
                        key={iconKey}
                        onClick={() => setEditSpaceIcon(iconKey)}
                        className={`w-7 h-7 rounded bg-neutral-950 border border-neutral-700 flex items-center justify-center cursor-pointer text-neutral-300 ${
                          editSpaceIcon === iconKey ? 'border-blue-500 text-blue-400' : ''
                        }`}
                      >
                        <Icon className="w-3.5 h-3.5" />
                      </button>
                    );
                  })}
                </div>
              </div>
              <div className="flex items-center gap-2 bg-neutral-950/60 border border-neutral-800 rounded-lg px-3 py-2">
                {(() => {
                  const PreviewIcon = editSpaceIcon ? FOLDER_ICON_MAP[editSpaceIcon] : null;
                  return PreviewIcon ? (
                    <PreviewIcon className="w-3.5 h-3.5" style={{ color: editSpaceColor }} />
                  ) : (
                    <span className="w-2.5 h-2.5 rounded-full" style={{ backgroundColor: editSpaceColor }}></span>
                  );
                })()}
                <span className="text-xs text-neutral-300">{editSpaceName || 'Preview'}</span>
              </div>
              <div>
                {/* Moved here from a permanently-visible empty gradient banner on the Space Home
                    page itself — that banner showed on *every* Space with no cover set (including
                    the auto-created personal "My Tasks" space, which never has one), just to offer
                    an "Add cover" hover button. Setting a cover is now purely opt-in from Edit
                    Space instead; Space Home itself shows nothing at all when coverImageUrl is
                    unset (see SpaceHome.tsx's own CoverBanner). */}
                <label className="text-[11px] text-neutral-400 mb-1 block">Cover image URL (optional)</label>
                <input
                  value={editSpaceCoverUrl}
                  onChange={(e) => setEditSpaceCoverUrl(e.target.value)}
                  placeholder="https://..."
                  className="w-full bg-neutral-950 border border-neutral-700 rounded-lg px-3 py-2 text-xs text-app-strong focus:outline-none focus:border-blue-500"
                />
              </div>
              {/* Not only appearance: whether this Space's tasks go to the Planner unless a List or the task
                  itself says otherwise — "om denne knappen er by default på eller av" (2026-10-21). */}
              <div className="pt-3 border-t border-neutral-800">
                <label className="text-[11px] text-neutral-400 mb-1 block">Planner</label>
                <div className="flex gap-1 bg-neutral-950 border border-neutral-800 rounded-lg p-1">
                  {([
                    { value: true, label: 'Show tasks in the Planner' },
                    { value: false, label: 'Keep them out' },
                  ] as const).map((o) => (
                    <button
                      key={String(o.value)}
                      type="button"
                      onClick={() => setEditSpacePlannerDefault(o.value)}
                      className={`flex-1 px-2 py-1.5 rounded-md text-[11px] font-medium cursor-pointer transition ${
                        editSpacePlannerDefault === o.value ? 'bg-neutral-800 text-app-strong' : 'text-neutral-500 hover:text-neutral-300'
                      }`}
                    >
                      {o.label}
                    </button>
                  ))}
                </div>
                <p className="text-[10px] text-neutral-500 mt-1.5">
                  The default for tasks with dates here. A List can choose differently, and each task can be switched on or off in its date picker. Subtasks stay out unless switched on one by one.
                </p>
              </div>
              <button onClick={saveSpaceEdit} className="w-full bg-blue-600 hover:bg-blue-500 text-white text-xs py-2 rounded font-medium cursor-pointer">
                Save
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ================= EDIT FOLDER MODAL ================= */}
      {folderEditTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-scrim/70 backdrop-blur-xs" {...closeOnBackdrop(() => setFolderEditTarget(null))}>
          <div onClick={(e) => e.stopPropagation()} className="w-[380px] bg-neutral-900 border border-neutral-800 rounded-xl shadow-2xl overflow-hidden">
            <div className="px-5 py-4 border-b border-neutral-800 flex items-center justify-between">
              <h3 className="font-bold text-sm text-app-strong">Edit Folder</h3>
              <button onClick={() => setFolderEditTarget(null)} className="text-neutral-400 hover:text-app-strong cursor-pointer">
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
            <div className="p-5 space-y-3">
              <div>
                <label className="text-[11px] text-neutral-400 mb-1 block">Name</label>
                <input
                  value={editFolderName}
                  onChange={(e) => setEditFolderName(e.target.value)}
                  placeholder="Folder name"
                  className="w-full bg-neutral-950 border border-neutral-700 rounded-lg px-3 py-2 text-xs text-app-strong focus:outline-none focus:border-blue-500"
                />
              </div>
              <div>
                <label className="text-[11px] text-neutral-400 mb-1 block">Color</label>
                <div className="flex flex-wrap items-center gap-1.5">
                  <button
                    onClick={() => setEditFolderColor(null)}
                    title="Default"
                    className={`w-6 h-6 rounded-full cursor-pointer bg-neutral-700 flex items-center justify-center shrink-0 ${
                      editFolderColor === null ? 'ring-2 ring-app-strong' : ''
                    }`}
                  >
                    {editFolderColor === null && <Check className="w-3 h-3 text-app-strong" />}
                  </button>
                  <ColorSwatchPicker value={editFolderColor} onChange={setEditFolderColor} choices={FIELD_COLOR_CHOICES} />
                </div>
              </div>
              <div>
                <label className="text-[11px] text-neutral-400 mb-1 block">Icon</label>
                {/* Capped and scrollable. The set grew from 73 icons to 168, and an uncapped wrap grid of 168
                    28px buttons is a dialog taller than the screen. */}
                <div className="flex flex-wrap gap-1.5 max-h-44 overflow-y-auto pr-1">
                  <button
                    onClick={() => setEditFolderIcon(null)}
                    title="Default"
                    className={`w-7 h-7 rounded bg-neutral-950 border border-neutral-700 flex items-center justify-center cursor-pointer text-neutral-300 ${
                      editFolderIcon === null ? 'border-blue-500 text-blue-400' : ''
                    }`}
                  >
                    <FolderIconLucide className="w-3.5 h-3.5" />
                  </button>
                  {FOLDER_ICON_CHOICES.map((iconKey) => {
                    const Icon = FOLDER_ICON_MAP[iconKey];
                    return (
                      <button
                        key={iconKey}
                        onClick={() => setEditFolderIcon(iconKey)}
                        className={`w-7 h-7 rounded bg-neutral-950 border border-neutral-700 flex items-center justify-center cursor-pointer text-neutral-300 ${
                          editFolderIcon === iconKey ? 'border-blue-500 text-blue-400' : ''
                        }`}
                      >
                        <Icon className="w-3.5 h-3.5" />
                      </button>
                    );
                  })}
                </div>
              </div>
              <div className="flex items-center gap-2 bg-neutral-950/60 border border-neutral-800 rounded-lg px-3 py-2">
                {(() => {
                  const PreviewIcon = editFolderIcon ? FOLDER_ICON_MAP[editFolderIcon] : FolderIconLucide;
                  return <PreviewIcon className="w-3.5 h-3.5" style={{ color: editFolderColor || undefined }} />;
                })()}
                <span className="text-xs text-neutral-300">{editFolderName || 'Preview'}</span>
              </div>
              <button onClick={saveFolderEdit} className="w-full bg-blue-600 hover:bg-blue-500 text-white text-xs py-2 rounded font-medium cursor-pointer">
                Save
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ================= EDIT LIST MODAL ================= */}
      {listEditTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-scrim/70 backdrop-blur-xs" {...closeOnBackdrop(() => setListEditTarget(null))}>
          <div onClick={(e) => e.stopPropagation()} className="w-[380px] bg-neutral-900 border border-neutral-800 rounded-xl shadow-2xl overflow-hidden">
            <div className="px-5 py-4 border-b border-neutral-800 flex items-center justify-between">
              <h3 className="font-bold text-sm text-app-strong">Edit List</h3>
              <button onClick={() => setListEditTarget(null)} className="text-neutral-400 hover:text-app-strong cursor-pointer">
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
            <div className="p-5 space-y-3">
              <div>
                <label className="text-[11px] text-neutral-400 mb-1 block">Name</label>
                <input
                  value={editListName}
                  onChange={(e) => setEditListName(e.target.value)}
                  placeholder="List name"
                  className="w-full bg-neutral-950 border border-neutral-700 rounded-lg px-3 py-2 text-xs text-app-strong focus:outline-none focus:border-blue-500"
                />
              </div>
              <div>
                <label className="text-[11px] text-neutral-400 mb-1 block">Color</label>
                <div className="flex flex-wrap items-center gap-1.5">
                  <button
                    onClick={() => setEditListColor(null)}
                    title="Default"
                    className={`w-6 h-6 rounded-full cursor-pointer bg-neutral-700 flex items-center justify-center shrink-0 ${
                      editListColor === null ? 'ring-2 ring-app-strong' : ''
                    }`}
                  >
                    {editListColor === null && <Check className="w-3 h-3 text-app-strong" />}
                  </button>
                  <ColorSwatchPicker value={editListColor} onChange={setEditListColor} choices={FIELD_COLOR_CHOICES} />
                </div>
              </div>
              <div>
                <label className="text-[11px] text-neutral-400 mb-1 block">Icon</label>
                {/* Capped and scrollable. The set grew from 73 icons to 168, and an uncapped wrap grid of 168
                    28px buttons is a dialog taller than the screen. */}
                <div className="flex flex-wrap gap-1.5 max-h-44 overflow-y-auto pr-1">
                  <button
                    onClick={() => setEditListIcon(null)}
                    title="Default"
                    className={`w-7 h-7 rounded bg-neutral-950 border border-neutral-700 flex items-center justify-center cursor-pointer text-neutral-300 ${
                      editListIcon === null ? 'border-blue-500 text-blue-400' : ''
                    }`}
                  >
                    <ListIcon className="w-3.5 h-3.5" />
                  </button>
                  {FOLDER_ICON_CHOICES.map((iconKey) => {
                    const Icon = FOLDER_ICON_MAP[iconKey];
                    return (
                      <button
                        key={iconKey}
                        onClick={() => setEditListIcon(iconKey)}
                        className={`w-7 h-7 rounded bg-neutral-950 border border-neutral-700 flex items-center justify-center cursor-pointer text-neutral-300 ${
                          editListIcon === iconKey ? 'border-blue-500 text-blue-400' : ''
                        }`}
                      >
                        <Icon className="w-3.5 h-3.5" />
                      </button>
                    );
                  })}
                </div>
              </div>
              <div className="flex items-center gap-2 bg-neutral-950/60 border border-neutral-800 rounded-lg px-3 py-2">
                {(() => {
                  const PreviewIcon = editListIcon ? FOLDER_ICON_MAP[editListIcon] : ListIcon;
                  return <PreviewIcon className="w-3.5 h-3.5" style={{ color: editListColor || undefined }} />;
                })()}
                <span className="text-xs text-neutral-300">{editListName || 'Preview'}</span>
              </div>
              {/* The List's own Planner default, which wins over the Space's (2026-10-21). */}
              <div className="pt-3 border-t border-neutral-800">
                <label className="text-[11px] text-neutral-400 mb-1 block">Planner</label>
                <div className="flex gap-1 bg-neutral-950 border border-neutral-800 rounded-lg p-1">
                  {([
                    { value: null, label: `Like the Space (${(workspaces.flatMap((w) => w.spaces).find((sp) => sp.id === listEditTarget.spaceId)?.plannerDefault ?? true) ? 'shown' : 'kept out'})` },
                    { value: true, label: 'Show' },
                    { value: false, label: 'Keep out' },
                  ] as const).map((o) => (
                    <button
                      key={String(o.value)}
                      type="button"
                      onClick={() => setEditListPlannerDefault(o.value)}
                      className={`flex-1 px-2 py-1.5 rounded-md text-[11px] font-medium cursor-pointer transition ${
                        editListPlannerDefault === o.value ? 'bg-neutral-800 text-app-strong' : 'text-neutral-500 hover:text-neutral-300'
                      }`}
                    >
                      {o.label}
                    </button>
                  ))}
                </div>
                <p className="text-[10px] text-neutral-500 mt-1.5">Whether this List&apos;s tasks show in the Planner. Each task can still be switched in its date picker; subtasks stay out unless switched on one by one.</p>
              </div>
              <button onClick={saveListEdit} className="w-full bg-blue-600 hover:bg-blue-500 text-white text-xs py-2 rounded font-medium cursor-pointer">
                Save
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ================= EDIT DOC (color only — icon is fixed, rename is inline) ================= */}
      {docEditTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-scrim/70 backdrop-blur-xs" {...closeOnBackdrop(() => setDocEditTarget(null))}>
          <div onClick={(e) => e.stopPropagation()} className="w-[380px] bg-neutral-900 border border-neutral-800 rounded-xl shadow-2xl overflow-hidden">
            <div className="px-5 py-4 border-b border-neutral-800 flex items-center justify-between">
              <h3 className="font-bold text-sm text-app-strong">Edit Doc</h3>
              <button onClick={() => setDocEditTarget(null)} className="text-neutral-400 hover:text-app-strong cursor-pointer">
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
            <div className="p-5 space-y-3">
              <div>
                <label className="text-[11px] text-neutral-400 mb-1 block">Color</label>
                <div className="flex flex-wrap items-center gap-1.5">
                  <button
                    onClick={() => setEditDocColor(null)}
                    title="Default"
                    className={`w-6 h-6 rounded-full cursor-pointer bg-neutral-700 flex items-center justify-center shrink-0 ${
                      editDocColor === null ? 'ring-2 ring-app-strong' : ''
                    }`}
                  >
                    {editDocColor === null && <Check className="w-3 h-3 text-app-strong" />}
                  </button>
                  <ColorSwatchPicker value={editDocColor} onChange={setEditDocColor} choices={FIELD_COLOR_CHOICES} />
                </div>
              </div>
              <div className="flex items-center gap-2 bg-neutral-950/60 border border-neutral-800 rounded-lg px-3 py-2">
                <FileText className="w-3.5 h-3.5" style={{ color: editDocColor || undefined }} />
                <span className="text-xs text-neutral-300" style={{ color: editDocTextColor || editDocColor || undefined }}>
                  {docEditTarget.doc.title || 'Untitled'}
                </span>
              </div>
              <button onClick={saveDocEdit} className="w-full bg-blue-600 hover:bg-blue-500 text-white text-xs py-2 rounded font-medium cursor-pointer">
                Save
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ================= EDIT FIELD MODAL ================= */}
      {fieldEditTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-scrim/70 backdrop-blur-xs" {...closeOnBackdrop(() => setFieldEditTarget(null))}>
          <div onClick={(e) => e.stopPropagation()} className="w-[420px] bg-neutral-900 border border-neutral-800 rounded-xl shadow-2xl overflow-hidden">
            <div className="px-5 py-4 border-b border-neutral-800 flex items-center justify-between">
              <h3 className="font-bold text-sm text-app-strong">Edit field</h3>
              <button onClick={() => setFieldEditTarget(null)} className="text-neutral-400 hover:text-app-strong cursor-pointer">
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
            <div className="p-5 space-y-3 max-h-[70vh] overflow-y-auto">
              <div>
                <label className="text-[11px] text-neutral-400 mb-1 block">Name</label>
                <input
                  value={fieldNameDraft}
                  onChange={(e) => setFieldNameDraft(e.target.value)}
                  className="w-full bg-neutral-950 border border-neutral-700 rounded-lg px-3 py-2 text-xs text-app-strong focus:outline-none focus:border-blue-500"
                />
              </div>

              {fieldEditTarget.type === 'date' && (
                <div>
                  <label className="text-[11px] text-neutral-400 mb-1 block">When the date has passed</label>
                  <div className="grid grid-cols-2 gap-2">
                    {([
                      { kind: 'deadline', title: 'Deadline', hint: 'Turns red — it is late', color: DATE_BADGE_COLOR_HEX.red },
                      { kind: 'event', title: 'Event', hint: 'Turns green — it happened', color: DATE_BADGE_COLOR_HEX.green },
                    ] as const).map((o) => (
                      <button
                        key={o.kind}
                        type="button"
                        onClick={() => setFieldDateKindDraft(o.kind)}
                        className={`text-left rounded-lg border px-3 py-2 cursor-pointer transition ${
                          fieldDateKindDraft === o.kind ? 'border-blue-500 bg-blue-500/10' : 'border-neutral-700 hover:border-neutral-500'
                        }`}
                      >
                        <span className="flex items-center gap-1.5 text-xs font-medium text-app-strong">
                          <span className="w-2 h-2 rounded-full" style={{ backgroundColor: o.color }} />
                          {o.title}
                        </span>
                        <span className="block text-[10px] text-neutral-500 mt-0.5">{o.hint}</span>
                      </button>
                    ))}
                  </div>
                </div>
              )}

              {fieldEditTarget.type === 'dropdown' && (
                <div>
                  <label className="text-[11px] text-neutral-400 mb-1 block">Options</label>
                  <DndContext sensors={fieldOptionSensors} collisionDetection={closestCenter} onDragEnd={handleFieldOptionDragEnd}>
                    <SortableContext items={fieldOptionsDraft.map((o) => o.id)} strategy={verticalListSortingStrategy}>
                      <div className="space-y-2">
                        {fieldOptionsDraft.map((o) => (
                          <SortableFieldOption
                            key={o.id}
                            option={o}
                            colorChoices={FIELD_COLOR_CHOICES}
                            onChangeLabel={(label) =>
                              setFieldOptionsDraft((opts) => opts.map((x) => (x.id === o.id ? { ...x, label } : x)))
                            }
                            onChangeColor={(color) =>
                              setFieldOptionsDraft((opts) => opts.map((x) => (x.id === o.id ? { ...x, color } : x)))
                            }
                            onDelete={() => setFieldOptionsDraft((opts) => opts.filter((x) => x.id !== o.id))}
                          />
                        ))}
                      </div>
                    </SortableContext>
                  </DndContext>
                  <button onClick={addFieldOption} className="mt-2 text-[11px] text-blue-400 hover:text-blue-300 cursor-pointer">
                    + New option
                  </button>
                </div>
              )}

              {/* Where this date counts besides its column — "Velge om en custom column date skal påvirke
                  My Assigned Task … og Planner" (2026-10-21). Both off by default. */}
              {fieldEditTarget.type === 'date' && (
                <div className="space-y-2">
                  {([
                    {
                      on: fieldInPlannerDraft,
                      set: setFieldInPlannerDraft,
                      title: 'Show in the Planner',
                      hint: 'The date appears in the Planner as its own one-day item, "Task · ' + (fieldNameDraft.trim() || fieldEditTarget.name) + '". Dragging it there moves the date.',
                    },
                    {
                      on: fieldInMyTasksDraft,
                      set: setFieldInMyTasksDraft,
                      title: 'Count in My Assigned Tasks',
                      hint: 'In the "All dates" order, a task there goes by whichever of its start date, due date and this date comes next, and shows which one it is.',
                    },
                  ] as const).map((o) => (
                    <label key={o.title} className="flex items-start gap-2.5 cursor-pointer rounded-lg border border-neutral-800 hover:border-neutral-700 px-3 py-2">
                      <input type="checkbox" checked={o.on} onChange={(e) => o.set(e.target.checked)} className="mt-0.5 accent-blue-500 cursor-pointer" />
                      <span className="min-w-0">
                        <span className="block text-xs font-medium text-app-strong">{o.title}</span>
                        <span className="block text-[10px] text-neutral-500 mt-0.5">{o.hint}</span>
                      </span>
                    </label>
                  ))}
                </div>
              )}

              <button onClick={handleSaveField} className="w-full bg-blue-600 hover:bg-blue-500 text-white text-xs py-2 rounded font-medium cursor-pointer">
                Save
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ================= EDIT STATUSES (components/StatusEditor.tsx) — from "Edit statuses" in the Status
          column's menu, the "···" beside Name, a Space's menu, or a status group's "···" in a doc List
          (the siqt-edit-statuses event, for that List's Space) ================= */}
      {statusMenuOpen && statusSpace && (
        <StatusEditor
          key={`${statusSpace.id}:${statusMenuListId ?? ''}:${statusMenuTaskId ?? ''}`}
          space={statusSpace}
          list={!statusMenuTaskId && statusMenuListId ? statusSpace.lists.find((l) => l.id === statusMenuListId) : undefined}
          task={(() => {
            const t = statusMenuTaskId ? tasks.find((x) => x.id === statusMenuTaskId) : undefined;
            return t ? { id: t.id, title: t.title, subtaskStatuses: t.subtaskStatuses } : undefined;
          })()}
          // What the task's subtasks use without a set of its own: the task's own statuses.
          inheritedForTask={(() => {
            const t = statusMenuTaskId ? tasks.find((x) => x.id === statusMenuTaskId) : undefined;
            return t ? statusesOfTask(workspaces, tasks, t) ?? DEFAULT_STATUSES : undefined;
          })()}
          workspaceId={workspaces.find((w) => w.spaces.some((sp) => sp.id === statusSpace.id))?.id ?? null}
          fallback={DEFAULT_STATUSES}
          focusNew={statusMenuFocusNew}
          onClose={() => {
            setStatusMenuOpen(false);
            setStatusMenuSpaceId(null);
            setStatusMenuTaskId(null);
          }}
        />
      )}

      {/* ================= TASK / SUBTASK MODAL — less blur, feels more like a window on top ================= */}
      <AnimatePresence>
      {activeModalTask && (
        <motion.div
          key="task-modal-backdrop"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          transition={{ duration: 0.15 }}
          className="fixed inset-0 z-50 flex items-center justify-center bg-scrim/55 backdrop-blur-[3px] p-6 md:p-10"
          // Only a click that starts on the backdrop closes the task — not a text selection dragged out of it.
          {...closeOnBackdrop(() => setModalTaskStack([]))}
          data-task-window=""
        >
          {/* Plain fade-in, no shared-layout zoom from the row (dropped layoutId here — TaskRow.tsx
              keeps its own layout/layoutId untouched, that still drives its independent list-reflow
              animation). No `exit` prop on this div or its children below: a motion component with
              no exit unmounts the instant it's removed from the tree, so closing (X, backdrop
              click, or Escape) snaps away immediately instead of playing a reverse transition. */}
          <motion.div
            onClick={(e) => e.stopPropagation()}
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            transition={{ duration: 0.15 }}
            // Drop anywhere on the task, not only on the Files section. Somebody dragging a file at
            // a task is aiming at the task; making them find a particular strip of it first is a
            // rule the app would be enforcing for its own convenience. Same handlers and the same
            // enter/leave counter as ChatPanel, which is where this pattern already existed.
            onDragEnter={handleTaskDragEnterFile}
            onDragLeave={handleTaskDragLeaveFile}
            onDragOver={handleTaskDragOverFile}
            onDrop={(e) => handleTaskDropFile(e, activeModalTask.id)}
            className="relative w-full max-w-6xl h-[88vh] bg-neutral-900 border border-neutral-800 rounded-xl md:rounded-xl shadow-2xl overflow-hidden"
          >
            {taskDragActive && (
              <div className="absolute inset-0 z-20 flex items-center justify-center bg-scrim/85 border-2 border-dashed border-blue-500 rounded-xl pointer-events-none">
                <div className="flex flex-col items-center gap-2 text-blue-400">
                  <Paperclip className="w-8 h-8" />
                  <span className="text-sm font-medium">Drop to attach</span>
                </div>
              </div>
            )}
          <div className="flex flex-col h-full">
            <div className="px-6 py-4 border-b border-neutral-800 flex items-center justify-between bg-neutral-950/40 shrink-0">
              {/* Smaller, lower-contrast on mobile — a breadcrumb is orientation, not the main
                  content, and shouldn't compete with the task title for attention. */}
              <div className="flex items-center gap-2 text-[11px] text-neutral-500 md:text-xs md:text-neutral-400 font-mono overflow-x-auto">
                {/* Where the task actually lives — workspace › Space › List, a lock when it is private — not
                    whatever Space happens to be open behind it (from the Planner or My Tasks that said
                    nothing true). "Vi må ha et system som gjør at vi vet hvilket workspace eller om det er
                    privat." */}
                {(() => {
                  const root = tasks.find((t) => t.id === modalTaskStack[0]);
                  const home = root ? homeOfTask(workspaces, root) : null;
                  return (
                    <button
                      onClick={() => setModalTaskStack([])}
                      title={home ? `${homeLabel(home)}${home.personal ? ' — only you can see it' : root?.isPrivate ? ' — private task' : ''}` : undefined}
                      className="hover:text-blue-400 cursor-pointer shrink-0 inline-flex items-center gap-1.5"
                    >
                      {home?.workspace ? (
                        <>
                          {home.personal ? (
                            <Lock className="w-3 h-3 text-amber-400" />
                          ) : (
                            <span className="w-2 h-2 rounded-full shrink-0" style={{ backgroundColor: workspaceColor(home.workspace) }} />
                          )}
                          {homeLabel(home)}
                          {!home.personal && root?.isPrivate && <Lock className="w-3 h-3 text-neutral-500" />}
                        </>
                      ) : activeSpaceId === 'everything' ? (
                        <>
                          <Globe className="w-3 h-3" /> Everything
                        </>
                      ) : (
                        currentSpace?.name || 'Space'
                      )}
                    </button>
                  );
                })()}
                {modalTaskStack.map((id, idx) => {
                  const t = tasks.find((task) => task.id === id);
                  if (!t) return null;
                  return (
                    <span key={id} className="flex items-center gap-2 shrink-0">
                      <span>/</span>
                      <button
                        onClick={() => setModalTaskStack(modalTaskStack.slice(0, idx + 1))}
                        className={`cursor-pointer truncate max-w-[220px] ${
                          idx === modalTaskStack.length - 1 ? 'text-blue-400 font-bold' : 'hover:text-neutral-200'
                        }`}
                      >
                        {t.title}
                      </button>
                    </span>
                  );
                })}
              </div>
              <div className="flex items-center gap-2 shrink-0">
                {/* Mobile-only — the UUID itself is hidden from the main view (see below), so this
                    is the one place left to grab it if it's ever actually needed. */}
                <button
                  onClick={() => {
                    navigator.clipboard.writeText(activeModalTask.id);
                    showToast('Task ID copied');
                  }}
                  title="Copy task ID"
                  className="md:hidden text-[11px] px-2.5 py-1 rounded border cursor-pointer transition flex items-center gap-1.5 text-neutral-400 border-neutral-800 hover:bg-neutral-800/60"
                >
                  <Copy className="w-3.5 h-3.5" />
                </button>
                {/* One ⋯ menu instead of a row of loose icons — the shape ClickUp uses and the user
                    asked for. Everything here is something you do to the task as a whole rather than
                    to a field in it, which is the line that decides what belongs in it. */}
                <div className="relative">
                  <button
                    onClick={(e) => {
                      e.stopPropagation();
                      setTaskModalMenuOpen((o) => !o);
                      setTemplatesSubmenuOpen(false);
                    }}
                    title="More"
                    className="text-[11px] px-2.5 py-1 rounded-lg border cursor-pointer transition flex items-center gap-1.5 text-neutral-400 border-neutral-800 hover:bg-neutral-800/60"
                  >
                    <MoreHorizontal className="w-3.5 h-3.5" />
                  </button>
                  {taskModalMenuOpen && (
                    <>
                      <div
                        data-escape-closes="" className="fixed inset-0 z-[60]"
                        onClick={() => {
                          setTaskModalMenuOpen(false);
                          setTemplatesSubmenuOpen(false);
                        }}
                      />
                      <div
                        onClick={(e) => e.stopPropagation()}
                        className="absolute right-0 top-9 z-[61] w-56 bg-neutral-900 border border-neutral-800 rounded-xl shadow-2xl p-1"
                      >
                        {canManageCurrentWorkspace && (
                          <button
                            onClick={() => {
                              setAccessControlTarget({
                                kind: 'task',
                                id: activeModalTask.id,
                                label: 'Task',
                                isPrivate: activeModalTask.isPrivate,
                                accessJson: activeModalTask.accessJson,
                              });
                              setTaskModalMenuOpen(false);
                            }}
                            className="w-full text-left px-3 py-2 rounded-lg text-xs text-neutral-300 hover:bg-neutral-800/60 cursor-pointer flex items-center gap-2"
                          >
                            <Lock className="w-3.5 h-3.5 text-neutral-500" />
                            {activeModalTask.isPrivate ? 'Private — manage access' : 'Manage access'}
                          </button>
                        )}

                        {/* Templates expands in place rather than opening a second floating layer.
                            A submenu that flies out needs somewhere to fly to, and this menu is
                            already anchored to the right edge of a dialog. */}
                        <button
                          onClick={() => setTemplatesSubmenuOpen((o) => !o)}
                          className="w-full text-left px-3 py-2 rounded-lg text-xs text-neutral-300 hover:bg-neutral-800/60 cursor-pointer flex items-center gap-2"
                        >
                          <Bookmark className="w-3.5 h-3.5 text-neutral-500" />
                          <span className="flex-1">Templates</span>
                          {templatesSubmenuOpen ? (
                            <ChevronDown className="w-3.5 h-3.5 text-neutral-600" />
                          ) : (
                            <ChevronRight className="w-3.5 h-3.5 text-neutral-600" />
                          )}
                        </button>
                        {templatesSubmenuOpen && (
                          <div className="ml-3 pl-2 border-l border-neutral-800 space-y-0.5">
                            <button
                              onClick={() => {
                                setTemplatePicker({ mode: 'apply', taskId: activeModalTask.id });
                                setTaskModalMenuOpen(false);
                              }}
                              className="w-full text-left px-3 py-2 rounded-lg text-xs text-neutral-300 hover:bg-neutral-800/60 cursor-pointer flex items-center gap-2"
                            >
                              <ClipboardList className="w-3.5 h-3.5 text-neutral-500" /> Apply a template
                            </button>
                            <button
                              onClick={() => {
                                setTemplateSaveTarget(activeModalTask);
                                setTemplateName(activeModalTask.title);
                                setTaskModalMenuOpen(false);
                              }}
                              className="w-full text-left px-3 py-2 rounded-lg text-xs text-neutral-300 hover:bg-neutral-800/60 cursor-pointer flex items-center gap-2"
                            >
                              <Bookmark className="w-3.5 h-3.5 text-neutral-500" /> Save as template
                            </button>
                            <button
                              onClick={() => {
                                setTemplatePicker({ mode: 'update', taskId: activeModalTask.id });
                                setTaskModalMenuOpen(false);
                              }}
                              className="w-full text-left px-3 py-2 rounded-lg text-xs text-neutral-300 hover:bg-neutral-800/60 cursor-pointer flex items-center gap-2"
                            >
                              <RefreshCw className="w-3.5 h-3.5 text-neutral-500" /> Update existing template
                            </button>
                          </div>
                        )}
                      </div>
                    </>
                  )}
                </div>
                <button
                  onClick={() => setShowActivityPanel((v) => !v)}
                  title={showActivityPanel ? 'Hide Activity & Comments' : 'Show Activity & Comments'}
                  className={`text-[11px] px-2.5 py-1 rounded border cursor-pointer transition flex items-center gap-1.5 ${
                    showActivityPanel
                      ? 'bg-neutral-800 text-blue-400 border-neutral-700'
                      : 'text-neutral-400 border-neutral-800 hover:bg-neutral-800/60'
                  }`}
                >
                  <MessageSquare className="w-3.5 h-3.5" />
                </button>
                <button
                  onClick={() => setModalTaskStack([])}
                  className="w-8 h-8 rounded bg-neutral-800 hover:bg-neutral-700 text-neutral-300 flex items-center justify-center font-bold text-sm cursor-pointer shrink-0"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>

            <div className="flex-1 overflow-hidden flex">
              {/* On mobile, Comments replaces the task view entirely (rather than a cropped
                  side-by-side 420px panel) — hidden outright here while showActivityPanel is on,
                  the same toggle button in the header above acts as the "back to task" control
                  since it just flips showActivityPanel again. Desktop keeps the side-by-side
                  split unchanged. */}
              <div className={`flex-1 min-w-0 overflow-y-auto p-8 space-y-6 ${showActivityPanel ? (isMobile ? 'hidden' : 'border-r border-neutral-800') : ''}`}>
                <div>
                  {editingModalTitle ? (
                    <input
                      autoFocus
                      value={modalTitleDraft}
                      onChange={(e) => setModalTitleDraft(e.target.value)}
                      onBlur={() => {
                        setEditingModalTitle(false);
                        const trimmed = modalTitleDraft.trim();
                        if (trimmed && trimmed !== activeModalTask.title) optimisticSetTitle(activeModalTask.id, trimmed);
                      }}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') (e.target as HTMLInputElement).blur();
                        if (e.key === 'Escape') setEditingModalTitle(false);
                      }}
                      // text-xl/font-bold on mobile: at text-2xl extrabold a three-word title took
                      // three lines and read as a headline rather than as the name of a task. Same
                      // size in both states so starting to edit does not reflow the page.
                      className="w-full text-xl font-bold md:text-2xl md:font-extrabold text-app-strong tracking-tight bg-neutral-950/60 border border-blue-500 rounded-lg px-2 py-1 focus:outline-none"
                    />
                  ) : (
                    <h2
                      className="text-xl font-bold md:text-2xl md:font-extrabold text-app-strong tracking-tight cursor-text hover:opacity-90"
                      title="Click to rename"
                      onClick={() => {
                        setModalTitleDraft(activeModalTask.title);
                        setEditingModalTitle(true);
                      }}
                    >
                      {activeModalTask.title}
                    </h2>
                  )}
                </div>

                {/* Compact metadata bar — Status, Dates, Assignees together right under the
                    title. An expert design review flagged the old layout: Status alone up top in
                    its own bordered box, Timeframe/Assignees each in their own near-empty
                    bordered box all the way down at the bottom (after Documents/Subtasks) —
                    scattered and boxy compared to ClickUp's compact icon-led row. Desktop: one
                    flat row, small icon-led groups, no borders — a thin vertical divider between
                    groups is enough structure on its own. Mobile keeps its existing pill-per-row
                    shape, just moved up here from the bottom. */}
                <div className={isMobile ? 'flex flex-col gap-2' : 'flex flex-wrap items-center gap-x-4 gap-y-2'}>
                  <div className={isMobile ? 'flex items-center gap-2.5 bg-neutral-900/60 rounded-lg px-3 py-2.5' : 'flex items-center gap-1.5'}>
                    {isMobile && <span className="text-xs text-neutral-400 font-medium shrink-0">Status:</span>}
                    <FloatingPopover
                      open={modalStatusOpen}
                      onClose={() => setModalStatusOpen(false)}
                      panelClassName="w-40 bg-neutral-900 border border-neutral-800 rounded-xl shadow-xl p-1.5"
                      anchor={
                        <button
                          onClick={() => setModalStatusOpen((o) => !o)}
                          className="text-xs font-semibold px-3 py-1 rounded border cursor-pointer inline-flex items-center gap-1.5"
                          style={{
                            color: statusColor(activeModalTask.status),
                            borderColor: statusColor(activeModalTask.status) + '55',
                            backgroundColor: statusColor(activeModalTask.status) + '20',
                          }}
                        >
                          {activeModalTask.status} <RefreshCw className="w-3 h-3" />
                        </button>
                      }
                    >
                      {/* The task's own Space's statuses, not the open Space's — from the Planner or My Tasks
                          those were another Space's (or the defaults). */}
                      {sortedStatusesOfTask(workspaces, tasks, activeModalTask, DEFAULT_STATUSES).map((s) => (
                        <button
                          key={s.id}
                          onClick={() => {
                            optimisticMoveTask(activeModalTask.id, s.name);
                            setModalStatusOpen(false);
                            if (s.isDone || s.isClosed) offerCompleteSubtasks(activeModalTask.id, s.name, false);
                          }}
                          className="w-full flex items-center gap-2 text-[11px] text-neutral-300 px-2 py-1 rounded hover:bg-neutral-800/60 cursor-pointer"
                        >
                          <span className="w-2.5 h-2.5 rounded-full" style={{ backgroundColor: s.color }}></span>
                          {s.name}
                        </button>
                      ))}
                    </FloatingPopover>
                  </div>

                  {!isMobile && <span className="w-px h-4 bg-neutral-800" />}

                  {isMobile ? (
                    <div className="flex items-center gap-2.5 bg-neutral-900/60 rounded-lg px-3 py-2.5">
                      <CalendarIcon className="w-3.5 h-3.5 text-neutral-500 shrink-0" />
                      <span className="text-xs text-neutral-400 font-medium shrink-0">Dato:</span>
                      <div className="flex items-center gap-1 text-xs font-mono min-w-0">
                        <DatePickerPopover
                          value={activeModalTask.startDate}
                        plannerToggle={<TaskPlannerToggle task={activeModalTask} />}
                          label="Start"
                          showLabel
                          placeholder="Start date"
                          onChange={(iso) =>
                            optimisticSetDates(
                              activeModalTask.id,
                              iso,
                              activeModalTask.dueDate ? new Date(activeModalTask.dueDate).toISOString() : null
                            )
                          }
                          badgeColorHex={(() => {
                            const c = startDateColor(activeModalTask.startDate, activeModalTask.dueDate);
                            return c ? DATE_BADGE_COLOR_HEX[c] : undefined;
                          })()}
                          tooltip={startDateTooltip(activeModalTask.startDate)}
                        />
                        <span className="text-neutral-600 shrink-0">–</span>
                        <DatePickerPopover
                          value={activeModalTask.dueDate}
                        plannerToggle={<TaskPlannerToggle task={activeModalTask} />}
                          label="Due"
                          showLabel
                          placeholder="Due date"
                          onChange={(iso) =>
                            optimisticSetDates(
                              activeModalTask.id,
                              activeModalTask.startDate ? new Date(activeModalTask.startDate).toISOString() : null,
                              iso
                            )
                          }
                          badgeColorHex={(() => {
                            const c = dueDateColor(activeModalTask.dueDate);
                            return c ? DATE_BADGE_COLOR_HEX[c] : undefined;
                          })()}
                          tooltip={dueDateTooltip(activeModalTask.dueDate)}
                        />
                        {activeModalTask.parentId === null && !isTaskInPlanner(activeModalTask, plannerDefaultByList) && (
                          <span title="Not shown in the Planner — change it in the date picker" className="text-neutral-500 shrink-0">
                            <CalendarOff className="w-3.5 h-3.5" />
                          </span>
                        )}
                      </div>
                    </div>
                  ) : (
                    <div className="flex items-center gap-1.5 text-xs font-mono">
                      <CalendarIcon className="w-3.5 h-3.5 text-neutral-500 shrink-0" />
                      <DatePickerPopover
                        value={activeModalTask.startDate}
                        plannerToggle={<TaskPlannerToggle task={activeModalTask} />}
                        label="Start"
                        showLabel
                        placeholder="Start date"
                        onChange={(iso) =>
                          optimisticSetDates(
                            activeModalTask.id,
                            iso,
                            activeModalTask.dueDate ? new Date(activeModalTask.dueDate).toISOString() : null
                          )
                        }
                        badgeColorHex={(() => {
                          const c = startDateColor(activeModalTask.startDate, activeModalTask.dueDate);
                          return c ? DATE_BADGE_COLOR_HEX[c] : undefined;
                        })()}
                        tooltip={startDateTooltip(activeModalTask.startDate)}
                      />
                      <span className="text-neutral-600">–</span>
                      <DatePickerPopover
                        value={activeModalTask.dueDate}
                        plannerToggle={<TaskPlannerToggle task={activeModalTask} />}
                        label="Due"
                        showLabel
                        placeholder="Due date"
                        onChange={(iso) =>
                          optimisticSetDates(
                            activeModalTask.id,
                            activeModalTask.startDate ? new Date(activeModalTask.startDate).toISOString() : null,
                            iso
                          )
                        }
                        badgeColorHex={(() => {
                          const c = dueDateColor(activeModalTask.dueDate);
                          return c ? DATE_BADGE_COLOR_HEX[c] : undefined;
                        })()}
                        tooltip={dueDateTooltip(activeModalTask.dueDate)}
                      />
                      {/* Kept out of the Planner — said here, or a dated task missing from it is a puzzle. */}
                      {activeModalTask.parentId === null && !isTaskInPlanner(activeModalTask, plannerDefaultByList) && (
                        <span title="Not shown in the Planner — change it in the date picker" className="text-neutral-500">
                          <CalendarOff className="w-3.5 h-3.5" />
                        </span>
                      )}
                    </div>
                  )}

                  {!isMobile && <span className="w-px h-4 bg-neutral-800" />}

                  {(() => {
                    const assigneeChips = (
                      <>
                        {activeModalTask.assignees?.map((a: any) => (
                          <PersonPill key={a.id} user={a} onRemove={() => toggleAssignee(activeModalTask, a.id)} />
                        ))}
                        <FloatingPopover
                          open={modalAssigneeOpen}
                          onClose={() => setModalAssigneeOpen(false)}
                          panelClassName="w-72 md:w-64 bg-neutral-900 border border-neutral-800 rounded-xl shadow-2xl p-2"
                          anchor={
                            <button
                              onClick={(e) => {
                                e.stopPropagation();
                                setModalAssigneeOpen((o) => !o);
                              }}
                              title="Add assignee"
                              className="w-6 h-6 rounded-full border border-dashed border-neutral-600 text-neutral-500 hover:border-blue-400 hover:text-blue-400 text-xs flex items-center justify-center cursor-pointer"
                            >
                              +
                            </button>
                          }
                        >
                          {/* Only the members of the task's own workspace who can open it — see lib/workspaceMembers.ts. */}
                          <AssigneePicker
                            people={taskPickableMembers(workspaces, users, activeModalTask, (activeModalTask.assignees ?? []).map((a: any) => a.id))}
                            selectedIds={(activeModalTask.assignees ?? []).map((a: any) => a.id)}
                            suggestedIds={suggestTaskAssignees(tasks, activeModalTask.listId, activeModalTask.id)}
                            onToggle={(uid) => toggleAssignee(activeModalTask, uid)}
                            currentUserId={currentUserId}
                            autoFocus={!isMobile}
                          />
                        </FloatingPopover>
                      </>
                    );
                    return isMobile ? (
                      <div className="flex items-center gap-2.5 bg-neutral-900/60 rounded-lg px-3 py-2.5">
                        <UserCircle className="w-3.5 h-3.5 text-neutral-500 shrink-0" />
                        <span className="text-xs text-neutral-400 font-medium shrink-0">Ansvarlig:</span>
                        <div className="flex flex-wrap items-center gap-1.5 flex-1 min-w-0">{assigneeChips}</div>
                      </div>
                    ) : (
                      <div className="flex items-center gap-1.5">
                        <UserCircle className="w-3.5 h-3.5 text-neutral-500 shrink-0" />
                        <div className="flex flex-wrap items-center gap-1.5">{assigneeChips}</div>
                      </div>
                    );
                  })()}
                </div>

                {/* Description — directly under the Status/Dates/Assignees row, where ClickUp puts it.
                    A Doc of its own with everything a Doc has (components/TaskDescriptionDoc.tsx),
                    but not one of the Documents below: it is the task's own text, always there. */}
                <TaskDescriptionDoc
                  key={activeModalTask.id}
                  taskId={activeModalTask.id}
                  description={activeModalTask.description}
                  spaceId={activeModalTaskSpace?.id}
                  onJump={jumpToMention}
                />

                {/* Files — anything that is not a Doc. Above Documents deliberately: a Doc is
                    something you write here, an attachment is something you brought with you, and
                    the second is what people go looking for. */}
                <div className="space-y-2 pt-4 border-t border-neutral-800">
                  <div className="flex items-center justify-between">
                    <h3 className="text-xs font-medium text-neutral-500 flex items-center gap-1.5">
                      <Paperclip className="w-3.5 h-3.5" /> Files
                    </h3>
                    <button
                      onClick={() => taskFileInputRef.current?.click()}
                      disabled={attachmentBusy}
                      className="text-[11px] text-blue-400 hover:text-blue-300 disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer"
                    >
                      {attachmentBusy ? 'Uploading…' : '+ Attach'}
                    </button>
                  </div>
                  <input
                    ref={taskFileInputRef}
                    type="file"
                    className="hidden"
                    onChange={(e) => {
                      const file = e.target.files?.[0];
                      // Cleared immediately so picking the SAME file twice still fires a change
                      // event the second time — otherwise a failed upload cannot be retried without
                      // picking something else first.
                      e.target.value = '';
                      if (file) void handleAttachFile(activeModalTask.id, file);
                    }}
                  />
                  {attachmentError && <p className="text-[11px] text-red-400">{attachmentError}</p>}
                  {(activeModalTask.attachments ?? []).length === 0 && !attachmentBusy && (
                    <p className="text-[11px] text-neutral-500">No files yet.</p>
                  )}
                  <div className="space-y-1">
                    {(activeModalTask.attachments ?? []).map((a) => (
                      <div
                        key={a.id}
                        className="group flex items-center gap-2.5 px-2 py-2 rounded-lg hover:bg-neutral-800/50 transition"
                      >
                        {a.kind === 'image' ? (
                          // eslint-disable-next-line @next/next/no-img-element
                          <img src={a.url} alt="" className="w-8 h-8 rounded object-cover shrink-0" />
                        ) : (
                          <span className="w-8 h-8 rounded bg-neutral-800 shrink-0 flex items-center justify-center text-neutral-400">
                            <FileText className="w-4 h-4" />
                          </span>
                        )}
                        <button
                          onClick={() =>
                            setPreviewFile({ url: a.url, fileName: a.fileName, kind: a.kind, byteSize: a.byteSize })
                          }
                          className="min-w-0 flex-1 text-left cursor-pointer"
                        >
                          <span className="block text-xs text-neutral-200 truncate hover:underline">
                            {a.fileName || 'File'}
                          </span>
                          <span className="block text-[10px] text-neutral-500">
                            {a.byteSize ? formatBytes(a.byteSize) : ''}
                            {a.uploadedBy ? ` · ${a.uploadedBy.name}` : ''}
                          </span>
                        </button>
                        <button
                          onClick={() => removeTaskAttachment(activeModalTask.id, a.id)}
                          title="Remove"
                          className="shrink-0 w-7 h-7 rounded flex items-center justify-center text-neutral-600 hover:text-red-400 hover:bg-neutral-800 cursor-pointer md:opacity-0 md:group-hover:opacity-100 transition"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    ))}
                  </div>
                </div>

                {/* Docs — multiple named documents, live collaborative editing */}
                <div className="space-y-2 pt-4 border-t border-neutral-800">
                  <h3 className="text-xs font-medium text-neutral-500 flex items-center gap-1.5"><FileText className="w-3.5 h-3.5" /> Documents</h3>
                  <div>
                    <div className="flex items-center gap-1.5 py-1 pb-2 border-b border-neutral-800/80 overflow-x-auto">
                      <DndContext sensors={docSensors} collisionDetection={closestCenter} onDragEnd={handleDocDragEnd}>
                        <SortableContext items={activeTaskDocs.map((d) => d.id)} strategy={horizontalListSortingStrategy}>
                          {activeTaskDocs.map((d) => (
                            <DocTab
                              key={d.id}
                              doc={d}
                              isActive={shownDocId === d.id}
                              // The open one's card closes it again; any other opens that one.
                              onSelect={() => {
                                if (!activeModalTaskId) return;
                                if (shownDocId === d.id) {
                                  setTaskDocClosed(activeModalTaskId, true);
                                  return;
                                }
                                setTaskDocClosed(activeModalTaskId, false);
                                setActiveDocId(d.id);
                              }}
                              onDelete={() => setDocToDelete({ id: d.id, title: d.title || 'Untitled' })}
                              onUnlink={
                                activeModalTaskId
                                  ? () => {
                                      setDocTaskLink(d.id, null);
                                      if (activeDocId === d.id) setActiveDocId(null);
                                    }
                                  : undefined
                              }
                            />
                          ))}
                        </SortableContext>
                      </DndContext>
                      <button onClick={handleNewDoc} className="text-[11px] text-blue-400 px-2.5 py-1 rounded hover:bg-neutral-800/60 cursor-pointer shrink-0">
                        + New
                      </button>
                      {linkableSpaceDocs.length > 0 && (
                        <FloatingPopover
                          open={linkDocOpen}
                          onClose={() => setLinkDocOpen(false)}
                          panelClassName="w-52 max-h-64 overflow-y-auto bg-neutral-900 border border-neutral-800 rounded-xl shadow-xl py-1"
                          anchor={
                            <button
                              onClick={() => setLinkDocOpen((o) => !o)}
                              className="text-[11px] text-neutral-400 hover:text-blue-400 px-2.5 py-1 rounded hover:bg-neutral-800/60 cursor-pointer shrink-0 flex items-center gap-1"
                            >
                              <Link2 className="w-3 h-3" /> Link existing
                            </button>
                          }
                        >
                          <div className="text-[10px] uppercase tracking-wide text-neutral-500 px-3 py-1">From this Space's Docs</div>
                          {linkableSpaceDocs.map((d) => (
                            <button
                              key={d.id}
                              onClick={() => {
                                if (activeModalTaskId) setDocTaskLink(d.id, activeModalTaskId);
                                setLinkDocOpen(false);
                              }}
                              className="w-full text-left px-3 py-1.5 text-xs text-neutral-300 hover:bg-neutral-800/60 cursor-pointer truncate"
                            >
                              {d.title || 'Untitled'}
                            </button>
                          ))}
                        </FloatingPopover>
                      )}
                    </div>

                    {shownDocId ? (
                      <div className="pt-3 space-y-2">
                        <div className="flex items-center gap-2">
                          <input
                            value={activeTaskDocs.find((d) => d.id === shownDocId)?.title || ''}
                            onChange={(e) => activeModalTaskId && updateDoc(shownDocId, activeModalTaskId, { title: e.target.value })}
                            onFocus={captureDocEditBaseline}
                            onBlur={() => commitDocEditActivity()}
                            className="flex-1 min-w-0 bg-transparent text-sm font-semibold text-app-strong focus:outline-none"
                            placeholder="Document title"
                          />
                          <DocExportMenu docId={shownDocId} title={activeTaskDocs.find((d) => d.id === shownDocId)?.title} onToast={showToast} />
                          <button
                            onClick={() => activeModalTaskId && setTaskDocClosed(activeModalTaskId, true)}
                            title="Close document"
                            className="shrink-0 h-7 px-2 rounded-md flex items-center gap-1 text-[11px] text-neutral-400 hover:text-app-strong hover:bg-neutral-800 cursor-pointer"
                          >
                            <ChevronUp className="w-3.5 h-3.5" /> Close
                          </button>
                        </div>
                        <CollabDocEditor
                          key={shownDocId}
                          docId={shownDocId}
                          embedSpaceId={activeModalTaskSpace?.id}
                          onJump={jumpToMention}
                          placeholder="Write notes, specs, anything..."
                          className="min-h-[8em] text-xs text-neutral-300"
                          onEditorFocus={captureDocEditBaseline}
                          onEditorBlur={commitDocEditActivity}
                        />
                      </div>
                    ) : activeTaskDocs.length > 0 ? null : (
                      <p className="text-[11px] text-neutral-500 py-4">No documents yet — press &quot;+ New&quot; to add one.</p>
                    )}
                  </div>
                </div>

                <div className="space-y-2 pt-4 border-t border-neutral-800">
                  <div className="flex items-center gap-2">
                    <h3 className="text-xs font-medium text-neutral-500">
                      Subtasks ({currentSubtasks.length})
                    </h3>
                    {/* This task's own statuses for its subtasks — "Ha forskjellige status fra liste og
                        inne i subtasks. Egen knapp inne i task som kan endre statuser inne i den
                        tasken" (2026-10-23). Says so when it has them. */}
                    {(() => {
                      const ownSet = !!activeModalTask.subtaskStatuses?.length;
                      return (
                        <button
                          onClick={() => openStatusEditor(activeModalTaskSpace?.id ?? null, false, activeModalTask.listId, activeModalTask.id)}
                          title={ownSet ? 'These subtasks have their own statuses — edit them' : 'Give these subtasks their own statuses'}
                          className={`ml-auto h-6 px-2 rounded-md flex items-center gap-1 text-[11px] cursor-pointer transition ${
                            ownSet ? 'text-blue-400 bg-blue-500/10 hover:bg-blue-500/20' : 'text-neutral-500 hover:text-neutral-200 hover:bg-neutral-800'
                          }`}
                        >
                          <Palette className="w-3.5 h-3.5" /> {ownSet ? 'Own statuses' : 'Statuses'}
                        </button>
                      );
                    })()}
                  </div>

                  <div className={isMobile ? '' : 'overflow-x-auto'}>
                    <div style={{ minWidth: isMobile || currentSubtasks.length === 0 ? undefined : tableMinWidth }}>
                    {currentSubtasks.length > 0 && (
                      <div
                        className="hidden md:grid items-center px-3 py-1.5 text-[9px] font-semibold text-neutral-500 uppercase tracking-wider border-b border-neutral-800"
                        style={{ gridTemplateColumns: rowGridTemplate }}
                      >
                        <div></div>
                        <div className="relative pr-2">
                          Name
                          <ColumnResizeHandle onResize={(d) => resizeColumn('name', d)} onReset={() => resetColumnWidth('name')} />
                        </div>
                        {activeColumns.map((col) => (
                          <div key={col.key} className="relative text-center">
                            {col.label}
                            <ColumnResizeHandle onResize={(d) => resizeColumn(col.key, d)} onReset={() => resetColumnWidth(col.key)} />
                          </div>
                        ))}
                        <div></div>
                      </div>
                    )}
                    <div data-task-list className={isMobile ? 'flex flex-col gap-2' : ''}>
                      <AnimatePresence mode="popLayout" initial={false}>
                        {currentSubtasks.map((sub) => (
                          <TaskRow
                            key={sub._localId || sub.id}
                            task={sub as Task}
                            navScope={`subtasks-${activeModalTask.id}`}
                            onOpen={() => setModalTaskStack([...modalTaskStack, sub.id])}
                            columns={activeColumns}
                            gridTemplate={rowGridTemplate}
                            statuses={statuses}
                            // The insertion line, which the board's rows have always had and these
                            // never did — so a drag inside a task gave no sign of where the drop
                            // would land, and there was nothing to tell you the difference between
                            // reordering and nesting. Reported as "det kommer ingen indikasjon".
                            dropIndicator={taskDropIndicator?.targetId === sub.id ? taskDropIndicator.position : null}
                            nestTarget={taskNestTargetId === sub.id}
                            landingFrom={landingTask?.id === sub.id ? landingTask.from : null}
                            dropping={!!landingTask}
                            onContextMenu={openTaskMenu}
                            autoFocusRename={renamingTaskId === sub.id}
                            onRenameHandled={() => setRenamingTaskId(null)}
                            animateEntrance={justAddedSubtaskIds.has(sub._localId || sub.id)}
                          />
                        ))}
                      </AnimatePresence>
                    </div>
                    </div>
                    {!subtaskAddOpen ? (
                      <button
                        onClick={() => setSubtaskAddOpen(true)}
                        className="w-full text-left px-1 py-2 text-xs text-neutral-500 hover:text-blue-400 cursor-pointer"
                      >
                        {isMobile ? '+ Legg til underoppgave' : '+ Add subtask'}
                      </button>
                    ) : (
                      <div ref={subtaskAddRowRef} className="flex gap-2 items-center pt-1 scroll-mb-4">
                        <input
                          type="text"
                          autoFocus
                          placeholder="Subtask name..."
                          value={newSubtaskTitle}
                          onChange={(e) => setNewSubtaskTitle(e.target.value)}
                          onKeyDown={(e) => {
                            if (e.key === 'Enter') handleAddSubtask(activeModalTask);
                            if (e.key === 'Escape') {
                              setNewSubtaskTitle('');
                              setSubtaskAddOpen(false);
                            }
                          }}
                          // Collapses back to the discreet link once blurred with nothing typed —
                          // never mid-typing, and never while there's still text to add (so
                          // clicking "Add" itself can't race the collapse).
                          onBlur={() => {
                            if (!newSubtaskTitle.trim()) setSubtaskAddOpen(false);
                          }}
                          className="flex-1 bg-transparent border-b border-neutral-700 focus:border-blue-500 px-1 py-1.5 text-xs text-app-strong focus:outline-none"
                        />
                        <button
                          onClick={() => handleAddSubtask(activeModalTask)}
                          className="text-xs font-medium text-blue-400 hover:text-blue-300 cursor-pointer px-1 shrink-0"
                        >
                          Add
                        </button>
                      </div>
                    )}
                  </div>
                </div>

              </div>

              <AnimatePresence initial={false}>
              {showActivityPanel && (
              <motion.div
                key="activity-panel"
                initial={isMobile ? { opacity: 0 } : { width: 0, opacity: 0 }}
                animate={isMobile ? { opacity: 1 } : { width: 420, opacity: 1 }}
                exit={isMobile ? { opacity: 0 } : { width: 0, opacity: 0 }}
                transition={{ duration: 0.22, ease: 'easeInOut' }}
                className={isMobile ? 'w-full h-full overflow-hidden' : 'shrink-0 overflow-hidden'}
              >
              <div className={`${isMobile ? 'w-full' : 'w-[420px]'} h-full flex flex-col overflow-hidden`}>
                <div className="px-5 py-3 border-b border-neutral-800 shrink-0">
                  <h4 className="text-xs font-bold text-neutral-300 flex items-center gap-1.5"><MessageSquare className="w-3.5 h-3.5" /> Activity & Comments</h4>
                </div>

                <div className="flex-1 overflow-y-auto px-5 py-4 space-y-3">
                  {activeComments.length === 0 && <p className="text-[11px] text-neutral-500">No activity yet.</p>}
                  {activeComments.map((c) =>
                    c.type === 'activity' ? (
                      <div key={c.id} className="flex items-center gap-2 text-[11px] text-neutral-500 italic">
                        {(() => {
                          const Icon = c.activityKind ? ACTIVITY_ICONS[c.activityKind] : null;
                          return Icon ? (
                            <Icon className="w-3 h-3 shrink-0 text-neutral-500" />
                          ) : (
                            <span className="w-1 h-1 rounded-full bg-neutral-600 shrink-0"></span>
                          );
                        })()}
                        <span>{c.author ? <span className="font-semibold not-italic text-neutral-400">{c.author.name}: </span> : null}{c.body}</span>
                        <span className="text-neutral-600 ml-auto shrink-0">{timeAgo(c.createdAt)}</span>
                      </div>
                    ) : (
                      <div key={c.id} className="bg-neutral-950/60 border border-neutral-800 rounded p-3">
                        <div className="flex items-center gap-2 mb-1.5">
                          {c.author ? (
                            <span
                              className="w-5 h-5 rounded-full text-[8px] font-bold flex items-center justify-center text-white"
                              style={{ backgroundColor: c.author.color }}
                            >
                              {c.author.initials}
                            </span>
                          ) : (
                            <span className="w-5 h-5 rounded-full bg-neutral-700 text-[8px] font-bold flex items-center justify-center text-neutral-300">?</span>
                          )}
                          <span className="text-[11px] font-semibold text-neutral-200">{c.author?.name || 'Anonymous'}</span>
                          <span className="text-[10px] text-neutral-500 ml-auto">{timeAgo(c.createdAt)}</span>
                        </div>
                        <MentionText text={c.body} onJump={jumpToMention} className="text-xs text-neutral-300 whitespace-pre-wrap" />
                      </div>
                    )
                  )}
                </div>

                <div className="p-4 border-t border-neutral-800 space-y-2 shrink-0">
                  <MentionTextarea
                    value={newCommentBody}
                    onChange={(e) => setNewCommentBody(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' && !e.shiftKey) {
                        e.preventDefault();
                        if (newCommentBody.trim()) {
                          addComment(activeModalTask.id, newCommentBody.trim());
                          setNewCommentBody('');
                        }
                      }
                    }}
                    placeholder="Write a comment... (Enter to send, Shift+Enter for new line, @ to mention)"
                    // A task comment can reach its assignees, everyone who can open the task, or a
                    // role — all from the workspace the task lives in, which is where its roles are.
                    // Scoped to the task's own workspace: its people, tasks and docs. Unscoped, it offered
                    // people from every workspace you are in, none of whom could open this task.
                    workspaceId={workspaceIdForList(workspaces, activeModalTask.listId)}
                    // On a private task, only people who can open it: naming anyone else notifies
                    // no one (the server filters too), so offering them only looks like it worked.
                    allowedUserIds={taskAudience(workspaces, activeModalTask)}
                    groupMentions={{
                      everyone: true,
                      assignee: true,
                      rolesWorkspaceId: workspaceIdForList(workspaces, activeModalTask.listId),
                      everyoneHint: 'Everyone who can see this task',
                    }}
                    rows={2}
                    className="w-full bg-neutral-950 border border-neutral-800 rounded-lg px-3 py-2 text-xs text-app-strong focus:outline-none focus:border-blue-500 resize-none"
                  />
                  <button
                    onClick={() => {
                      if (!newCommentBody.trim()) return;
                      addComment(activeModalTask.id, newCommentBody.trim());
                      setNewCommentBody('');
                    }}
                    className="w-full bg-blue-600 hover:bg-blue-500 text-white text-xs py-2 rounded font-medium cursor-pointer"
                  >
                    Send comment
                  </button>
                </div>
              </div>
              </motion.div>
              )}
              </AnimatePresence>
            </div>
          </div>
          </motion.div>
        </motion.div>
      )}
      </AnimatePresence>

      <QuickCreatePopover
        open={createTaskOpen}
        workspaces={workspaces}
        users={users}
        defaultStartDate={createTaskDefaultDate}
        defaultEndDate={createTaskDefaultEndDate}
        activeWorkspaceId={activeWorkspaceId}
        onClose={() => setCreateTaskOpen(false)}
        onCreateTask={({ title, spaceId, listId, startDate, dueDate }) => {
          optimisticCreateTask(title, listId, spaceId, null, startDate, dueDate);
        }}
        onCreateEvent={({ title, startDate, endDate, allDay, spaceId, workspaceId, assigneeIds, location, description, color, recurrence }) => {
          optimisticCreateEvent({ title, startDate, endDate, allDay, spaceId, workspaceId, assigneeIds, location, description, color, recurrence });
        }}
      />

      <EventDetailModal
        event={events.find((e) => e.id === eventDetailId) ?? null}
        workspaces={workspaces}
        users={users}
        currentUserId={currentUserId}
        onClose={() => setEventDetailId(null)}
        onUpdate={(patch) => eventDetailId && updateEvent(eventDetailId, patch)}
        onSetAssignees={(assigneeIds) => eventDetailId && optimisticSetEventAssignees(eventDetailId, assigneeIds)}
        onDelete={() => eventDetailId && deleteEvent(eventDetailId)}
        occurrenceKey={eventOccurrenceKey}
        onDeleteOccurrence={() => {
          const ev = events.find((e) => e.id === eventDetailId);
          if (!ev || !eventOccurrenceKey) return;
          updateEvent(ev.id, { recurrenceExceptions: [...parseExceptions(ev.recurrenceExceptions), eventOccurrenceKey] });
        }}
      />

      {/* Team membership management (promote/demote, Roles, remove) moved into Office's
          ManageableAvatar popover — this ConfirmDialog is its one remaining shared piece, reused
          by whichever avatar's manage popover requests a removal (see onRequestRemoveMember
          threaded into OfficePage below). */}
      <ConfirmDialog
        open={!!memberToRemove}
        title="Remove from workspace?"
        message={memberToRemove ? `This removes ${memberToRemove.name} from this workspace. Their account itself isn't deleted — they can be re-added later.` : ''}
        confirmLabel="Remove"
        onCancel={() => setMemberToRemove(null)}
        onConfirm={() => {
          if (memberToRemove && currentWorkspace) removeWorkspaceMember(currentWorkspace.id, memberToRemove.id);
          setMemberToRemove(null);
        }}
      />

      <ConfirmDialog
        open={clearOverdueConfirmOpen}
        title="Clear overdue due dates?"
        message={`This clears the due date on ${overdueTasksInView.length} overdue task${overdueTasksInView.length === 1 ? '' : 's'} in this view. Start dates are left untouched.`}
        confirmLabel="Clear"
        onCancel={() => setClearOverdueConfirmOpen(false)}
        onConfirm={() => {
          for (const t of overdueTasksInView) {
            optimisticSetDates(t.id, t.startDate ? new Date(t.startDate).toISOString() : null, null);
          }
          setClearOverdueConfirmOpen(false);
        }}
      />

      <ConfirmDialog
        open={!!subtaskOffer}
        title="Complete the subtasks too?"
        message={
          subtaskOffer
            ? `${subtaskOffer.ids.length} ${subtaskOffer.ids.length === 1 ? 'subtask is' : 'subtasks are'} not finished yet. ${
                subtaskOffer.statusName ? `Set ${subtaskOffer.ids.length === 1 ? 'it' : 'them'} to ${subtaskOffer.statusName}` : `Close ${subtaskOffer.ids.length === 1 ? 'it' : 'them'}`
              }${subtaskOffer.statusName && subtaskOffer.close ? ' and close them' : ''} as well?`
            : ''
        }
        confirmLabel="Complete subtasks"
        cancelLabel="Leave them"
        danger={false}
        onCancel={() => setSubtaskOffer(null)}
        onConfirm={() => {
          if (subtaskOffer) {
            const { ids, statusName, close } = subtaskOffer;
            const { tasks: all, workspaces: wss } = useTaskStore.getState();
            const parentTask = all.find((t) => t.id === subtaskOffer.taskId);
            const parentSet = parentTask ? statusesOfTask(wss, all, parentTask) ?? DEFAULT_STATUSES : DEFAULT_STATUSES;
            const chosen = parentSet.find((st) => st.name === statusName);
            // A subtask may use other statuses than its parent (a set of the parent's own): it gets the
            // status of the same name where its set has one, else its set's first of the same kind.
            const statusFor = (id: string) => {
              if (!statusName) return null;
              const sub = all.find((t) => t.id === id);
              const set = sub ? [...(statusesOfTask(wss, all, sub) ?? DEFAULT_STATUSES)].sort((a, b) => a.order - b.order) : [];
              if (set.some((st) => st.name === statusName)) return statusName;
              const sameKind = set.find((st) => (chosen?.isClosed ? st.isClosed : st.isDone && !st.isClosed));
              return sameKind?.name ?? statusName;
            };
            useHistoryStore.getState().transaction('Complete subtasks', () => {
              for (const id of ids) {
                const target = statusFor(id);
                if (target) optimisticMoveTask(id, target);
                if (close) optimisticArchiveTask(id, true);
              }
            });
          }
          setSubtaskOffer(null);
        }}
      />

      <ConfirmDialog
        open={!!docToDelete}
        title="Delete document?"
        // It is a soft delete (DELETE /api/docs/[id] without ?permanent) — the old text said
        // "permanently", which it never was.
        message={docToDelete ? `"${docToDelete.title}" moves to Trash. You can restore it from there.` : ''}
        onCancel={() => setDocToDelete(null)}
        onConfirm={() => {
          if (docToDelete && activeModalTaskId) {
            deleteDoc(docToDelete.id, activeModalTaskId);
            if (activeDocId === docToDelete.id) setActiveDocId(null);
          }
          setDocToDelete(null);
        }}
      />

      <ConfirmDialog
        open={!!fieldToDelete}
        title="Delete field?"
        message={fieldToDelete ? `This deletes the field "${fieldToDelete.name}". Values tasks already have set will remain unused.` : ''}
        onCancel={() => setFieldToDelete(null)}
        onConfirm={() => {
          if (fieldToDelete && currentSpace) {
            deleteCustomField(currentSpace.id, fieldToDelete.id);
            setVisibleColumns((cols) => cols.filter((c) => c !== fieldToDelete.id));
          }
          setFieldToDelete(null);
        }}
      />

      <ConfirmDialog
        open={!!folderToDelete}
        title="Delete folder?"
        message={folderToDelete ? `This permanently deletes "${folderToDelete.name}" and every sub-folder, list, and task inside it.` : ''}
        onCancel={() => setFolderToDelete(null)}
        onConfirm={() => {
          if (folderToDelete) deleteFolder(folderToDelete.spaceId, folderToDelete.id);
          setFolderToDelete(null);
        }}
      />

      <ConfirmDialog
        open={!!spaceToDelete}
        title="Delete space?"
        message={spaceToDelete ? `This permanently deletes "${spaceToDelete.name}" and every folder, list, and task inside it.` : ''}
        onCancel={() => setSpaceToDelete(null)}
        onConfirm={() => {
          if (spaceToDelete) {
            deleteSpace(spaceToDelete.id);
            if (activeSpaceId === spaceToDelete.id) setNavigation('everything', []);
          }
          setSpaceToDelete(null);
        }}
      />

      <ConfirmDialog
        open={!!listToDelete}
        title="Delete list?"
        message={listToDelete ? `This permanently deletes "${listToDelete.list.name}" and every task inside it.` : ''}
        onCancel={() => setListToDelete(null)}
        onConfirm={() => {
          if (listToDelete) {
            deleteList(listToDelete.spaceId, listToDelete.list.id);
            if (activeListIds.has(listToDelete.list.id)) {
              setNavigation(
                listToDelete.spaceId,
                [...activeListIds].filter((id) => id !== listToDelete.list.id)
              );
            }
          }
          setListToDelete(null);
        }}
      />

      <ConfirmDialog
        open={!!spaceDocToDelete}
        title="Delete document?"
        message={spaceDocToDelete ? `This permanently deletes "${spaceDocToDelete.title || 'Untitled'}".` : ''}
        onCancel={() => setSpaceDocToDelete(null)}
        onConfirm={() => {
          // spaceDocToDelete's own spaceId (not currentSpace.id) — deleting a doc directly from
          // the flat, workspace-wide Docs tab (lib/docFolderTree.ts's getAllWorkspaceDocs) never
          // requires first navigating into that doc's own Space, so currentSpace can't be trusted
          // to actually be the deleted doc's owner any more.
          if (spaceDocToDelete && spaceDocToDelete.spaceId) {
            deleteSpaceDoc(spaceDocToDelete.id, spaceDocToDelete.spaceId);
            if (activeStandaloneDocId === spaceDocToDelete.id) setDocsNavigation(activeDocFolderId, null);
          }
          setSpaceDocToDelete(null);
        }}
      />

      <ConfirmDialog
        open={!!fieldConflictPrompt}
        title="Custom field not on the destination list"
        message={
          fieldConflictPrompt
            ? `This task's "${fieldConflictPrompt.conflictingFields.map((f) => f.name).join('", "')}" ${
                fieldConflictPrompt.conflictingFields.length > 1 ? "fields aren't" : "field isn't"
              } on the destination list — create ${
                fieldConflictPrompt.conflictingFields.length > 1 ? 'them' : 'it'
              } there to keep the value, or cancel the move.`
            : ''
        }
        confirmLabel="Create field there"
        cancelLabel="Cancel"
        danger={false}
        onCancel={() => setFieldConflictPrompt(null)}
        onConfirm={resolveFieldConflictByCreating}
      />

      <ConfirmDialog
        open={!!roomToDelete}
        title="Delete room?"
        message={roomToDelete ? `This permanently deletes "${roomToDelete.name}". Members inside move back to Unassigned — they aren't deleted.` : ''}
        onCancel={() => setRoomToDelete(null)}
        onConfirm={() => {
          if (roomToDelete) deleteRoom(roomToDelete.id);
          setRoomToDelete(null);
        }}
      />

      {/* The insertion line for a dragged task: it glides from seam to seam; nothing in the list moves
          to show it (see the drop-target effect). */}
      <AnimatePresence>
        {activeDragTask && taskDropLine && (
          <motion.div
            key="task-drop-line"
            className="fixed z-[60] pointer-events-none"
            initial={{ opacity: 0, top: taskDropLine.top - 1.5, left: taskDropLine.left, width: taskDropLine.width }}
            animate={{ opacity: 1, top: taskDropLine.top - 1.5, left: taskDropLine.left, width: taskDropLine.width }}
            exit={{ opacity: 0, transition: { duration: 0.08 } }}
            transition={{ type: 'spring', stiffness: 700, damping: 46, opacity: { duration: 0.1 } }}
          >
            <div className="relative h-[3px] rounded-full bg-blue-500 shadow-[0_0_0_3px_rgba(59,130,246,0.18)]">
              <span className="absolute -left-1.5 -top-[3px] w-[9px] h-[9px] rounded-full border-2 border-blue-500 bg-neutral-900" />
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      <DragOverlay dropAnimation={null} modifiers={[centerOverlayOnPointer]}>
        {activeDragTask && <DraggedTaskCard task={activeDragTask} width={dragCardWidth} cardRef={dragCardRef} nestUnder={tasks.find((t) => t.id === taskNestTargetId)?.title ?? null} />}
        {activeDragEntity && (
          <div
            className="flex items-center gap-2 px-3 py-2 rounded bg-neutral-900 border shadow-2xl text-xs text-neutral-200 max-w-xs"
            style={{ borderColor: activeDragEntity.color || '#3b82f6' }}
          >
            {activeDragEntity.kind === 'folder' ? (
              <FolderIconLucide className="w-3.5 h-3.5 shrink-0" style={{ color: activeDragEntity.color || undefined }} />
            ) : activeDragEntity.kind === 'space' ? (
              <span className="w-2.5 h-2.5 rounded-full shrink-0" style={{ backgroundColor: activeDragEntity.color || '#6366f1' }} />
            ) : activeDragEntity.kind === 'person' ? (
              <span
                className="w-4 h-4 rounded-full text-[8px] font-bold flex items-center justify-center text-white shrink-0"
                style={{ backgroundColor: activeDragEntity.color || '#6366f1' }}
              >
                {activeDragEntity.initials}
              </span>
            ) : activeDragEntity.kind === 'room' ? (
              <span className="text-sm shrink-0">{activeDragEntity.icon || '🏠'}</span>
            ) : activeDragEntity.kind === 'docfolder' ? (
              <FolderIconLucide className="w-3.5 h-3.5 shrink-0" style={{ color: activeDragEntity.color || undefined }} />
            ) : activeDragEntity.kind === 'spacedoc' ? (
              <FileText className="w-3.5 h-3.5 shrink-0" />
            ) : (
              <ListIcon className="w-3.5 h-3.5 shrink-0" />
            )}
            <span className="truncate font-medium">{activeDragEntity.name}</span>
          </div>
        )}
      </DragOverlay>

      <AnimatePresence>
        {toast && (
          <motion.div
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: 10 }}
            // bottom-24 on mobile, not bottom-6: the floating nav island lives at the bottom of
            // the screen there, and a toast with a button the user is meant to reach must not land
            // underneath it.
            className="fixed bottom-24 md:bottom-6 left-1/2 -translate-x-1/2 z-[70] bg-neutral-900 border border-neutral-700 rounded-xl shadow-2xl px-4 py-2.5 text-xs text-neutral-200 max-w-sm flex items-center gap-3"
          >
            <span className="min-w-0 flex-1 text-center">{toast.message}</span>
            {toast.undoable && (
              <button
                onClick={() => {
                  setToast(null);
                  useHistoryStore
                    .getState()
                    .undo()
                    .then((label) => label && showToast(`Undid: ${label}`));
                }}
                className="shrink-0 text-blue-400 hover:text-blue-300 font-medium cursor-pointer"
              >
                Undo
              </button>
            )}
          </motion.div>
        )}
      </AnimatePresence>

      {/* scopeKind derived straight from activeView, no extra state needed — the top search bar
          (both the desktop pill and the mobile per-view one, see app/page.tsx's own header row)
          already just opens this same shared palette from every screen; while actually on the
          Docs or Chat tab it should search only that ("search bar should be specific to search
          for docs within the docs tab... the same goes for chat, that you search chats and
          channels"), not the full task/people/space/list index every other screen wants. */}
      {/* Notifications that arrive while the app is open, and taps on system notifications. */}
      <InAppBanner />
      {/* The app's own watch for new messages, push or no push; and the count in the tab title. */}
      <ChatNotifier enabled={!!currentUserId} unread={chatUnreadCount + notificationUnread} />

      <CommandPalette
        open={commandPaletteOpen}
        onClose={() => setCommandPaletteOpen(false)}
        onOpenTask={(id) => setModalTaskStack([id])}
        scopeKind={activeView === 'docs' ? 'doc' : activeView === 'chat' ? 'channel' : activeView === 'wiki' ? 'wiki' : undefined}
        onOpenWikiPage={(pageId) => {
          setActiveView('wiki');
          setActiveWikiPageId(pageId);
        }}
      />

      {/* The context layer: the screen a push slides away from, and slides back to.
          
          It is the same element the view switch renders — not a copy — so there is no chance of the
          two drifting. Mounted only while a context push is running; the rest of the time the real
          one inside <main> is on screen and this would be a second copy of it.
          
          Geometry matches <main>'s box rather than the Spaces drawer's: the drawer is `top-0` and
          covers the global header because it replaces it, while the contexts header stays put
          across this navigation (it shows "Home" or the workspace either way), so covering it would
          mean animating a band that has no reason to move.
          
          -33% and the late fade are copied deliberately from MobileSpacesSheet — the asymmetry IS
          the effect: the page behind moves a little, the arriving page moves all the way, and the
          difference reads as depth. Two different push feels in one app would read as a bug. */}
      <AnimatePresence>
        {boardPushing && boardPushSheetRef.current === 'context' && (
          <motion.div
            key="context-push-layer"
            // initial matters in BOTH directions here, and that is the difference from
            // MobileSpacesSheet, which this was copied from. That sheet is already on screen when a
            // forward push begins, so `initial={false}` is right for it — it simply starts from
            // where it is. This layer MOUNTS with the push, so `initial={false}` meant framer put
            // it straight at the animate target: x:-33% with the opacity keyframes already spent.
            // It was never visible for a single frame, which is why forward still looked exactly
            // like it had before the layer existed.
            initial={
              boardPushDirRef.current === 'back'
                ? { transform: 'translateX(-33%)', opacity: 0 }
                : { transform: 'translateX(0%)', opacity: 1 }
            }
            // Started by the push effect, on the same frame as the board — not on mount, when this
            // layer's first frames go to building it (see contextLayerControls).
            animate={contextLayerControls}
            data-trace="context-layer"
            style={{ willChange: 'transform' }}
            // top-0, covering the global title bar, and NOT starting below it.
            //
            // This is the correction that took five rounds. The title row was deliberately made
            // part of the push two rounds before this layout existed — "titlene skyves ut fint til
            // venstre, men den som kommer fra høyre bare fader inn" — and a layer that begins below
            // it leaves that band with nothing behind it while it travels. The band then reads
            // exactly as it did before that fix: as a cut. MobileSpacesSheet is `top-0` for this
            // same reason and repeats the header's own safe-area clearance, which is why the old
            // layout never had this problem.
            //
            // The consequence is that this layer has to draw the bands it now covers. They are
            // static copies, never interactive (the whole layer is pointer-events-none) — they
            // exist so the top of the outgoing screen has something to be, not so it can be used.
            className="fixed inset-0 z-30 md:hidden bg-neutral-950 flex flex-col pt-[env(safe-area-inset-top)] pointer-events-none"
          >
            {/* The title row, matching the real header's height, padding and contents EXACTLY.
                
                Exactly is the whole requirement, and it is easy to break by adding something to one
                and not the other: this copy is what the outgoing screen's top band *is* while it
                travels, so any difference shows up as that band rearranging itself the moment the
                animation starts. It shipped once with the bell missing here — three icons on the
                real header, two on this one — and the result was the title shifting and the bell
                vanishing as the push began. Add a control to the header above, add it here. */}
            <div className="h-14 shrink-0 flex items-center px-5 gap-4">
              {pushContextRef.current === 'office' ? (
                <span className="flex items-center gap-1 min-w-0 shrink">
                  <span className="text-lg font-semibold text-app-strong truncate">
                    {currentWorkspace?.name ?? 'No workspace'}
                  </span>
                  <ChevronDown className="w-4 h-4 text-neutral-500 shrink-0" />
                </span>
              ) : (
                <span className="text-lg font-semibold text-app-strong shrink-0">Me</span>
              )}
              <span className="flex items-center gap-1.5 ml-auto shrink-0">
                <span className="w-9 h-9 rounded-full flex items-center justify-center text-neutral-400">
                  {pushContextRef.current === 'office' ? (
                    <span className="relative inline-flex">
                      <Building2 className="w-[18px] h-[18px]" />
                      <Plus className="absolute -right-1 -bottom-1 w-2.5 h-2.5 stroke-[3.5] bg-neutral-950 rounded-full" />
                    </span>
                  ) : (
                    <UserPlus className="w-[18px] h-[18px]" />
                  )}
                </span>
                <span className="w-9 h-9 rounded-full flex items-center justify-center text-neutral-400 relative">
                  <Bell className="w-[18px] h-[18px]" />
                  {notificationUnread > 0 && (
                    <span className="absolute top-0 right-0 min-w-[15px] h-[15px] px-1 rounded-full bg-red-500 text-white text-[8px] font-bold flex items-center justify-center leading-none">
                      {notificationUnread > 99 ? '99+' : notificationUnread}
                    </span>
                  )}
                </span>
                {pushContextRef.current === 'office' ? (
                  <WorkspaceMark workspace={currentWorkspace} className="w-8 h-8 rounded-full text-[13px]" />
                ) : (
                  (() => {
                    const me = users.find((u) => u.id === currentUserId);
                    return me?.avatarUrl ? (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img src={me.avatarUrl} alt="" className="w-8 h-8 rounded-full object-cover" />
                    ) : (
                      <span
                        className="w-8 h-8 rounded-full flex items-center justify-center text-[11px] font-bold text-white"
                        style={{ backgroundColor: me?.color ?? '#6366f1' }}
                      >
                        {me?.initials ?? '?'}
                      </span>
                    );
                  })()
                )}
              </span>
            </div>
            {/* The search row below it, same height and same pill geometry. */}
            <div className="relative pt-2 pb-9 px-3 flex items-center gap-2 justify-between shrink-0">
              <div className="w-7 h-7 shrink-0" />
              <div className="absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 w-[min(calc(100%-88px),420px)]">
                <div className="w-full flex items-center gap-1.5 bg-neutral-900/60 border border-neutral-800/80 rounded-full px-3 py-3 text-neutral-500">
                  <Search className="w-3.5 h-3.5 shrink-0" />
                  <span className="text-[11px] truncate">{searchPillLabel('board')}</span>
                </div>
              </div>
            </div>
            <div className="flex-1 overflow-hidden p-6 pb-28">
              {pushContextRef.current === 'home' ? homeContextEl : officeContextEl}
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      <MobileSpacesSheet
        // `|| boardPushing` keeps the drawer on screen while it slides away. Closing it on the tap
        // is what made this a cut: the outgoing view vanished in one frame and the incoming one
        // then animated in on its own, which reads as two events rather than one movement.
        open={mobileSpacesOpen || (boardPushing && boardPushSheetRef.current === 'spaces')}
        pushingOut={boardPushing && boardPushSheetRef.current === 'spaces' && boardPushDirRef.current === 'forward'}
        pushingIn={boardPushing && boardPushSheetRef.current === 'spaces' && boardPushDirRef.current === 'back'}
        onClose={() => setMobileSpacesOpen(false)}
        title="Spaces"
        onOpenSearch={() => setCommandPaletteOpen(true)}
        // Deliberately NOT currentWorkspace — that legitimately *becomes* the personal workspace
        // while My Tasks is active, and this sheet (never unmounted, see MobileSpacesSheet.tsx's
        // own file-level comment) would then briefly carry the personal workspace's own Spaces
        // into its internal expand-state tracking, even while hidden. This mirrors what
        // openMobileSpaces()'s own fallback already resolves to.
        workspaceName={realSheetWorkspace?.name ?? 'Workspace'}
        workspaceId={realSheetWorkspace?.id ?? null}
        spaces={realSheetWorkspace?.spaces ?? []}
        activeSpaceId={activeSpaceId}
        activeListIds={activeListIds}
        onSelectSpace={(spaceId) => {
          startBoardPush('forward');
          setModalTaskStack([]);
          setNavigation(spaceId, []);
          setActiveView('board');
        }}
        onSelectList={(spaceId, listId) => {
          startBoardPush('forward');
          setModalTaskStack([]);
          setNavigation(spaceId, [listId]);
          setActiveView('board');
        }}
        // Long-press menus, reusing the desktop sidebar's own openers verbatim rather than a
        // mobile-only copy — the menus themselves are already rendered globally at z-[61] with
        // fixed positioning, so they land above the sheet with no further work. Renaming,
        // recolouring and deleting a Space/Folder/List had no mobile entry point at all before
        // this: the only one lived inside the `hidden md:flex` sidebar.
        onSpaceMenu={(spaceId, x, y) => {
          const space = workspaces.flatMap((w) => w.spaces).find((sp) => sp.id === spaceId);
          if (space) setSpaceMenu({ x, y, space });
        }}
        onFolderMenu={(folderId, x, y) => {
          const folder = workspaces.flatMap((w) => w.spaces).flatMap((sp) => sp.folders).find((f) => f.id === folderId);
          if (folder) setFolderMenu({ x, y, folder });
        }}
        onListMenu={(spaceId, listId, x, y) => {
          const space = workspaces.flatMap((w) => w.spaces).find((sp) => sp.id === spaceId);
          const list = space?.lists.find((l) => l.id === listId);
          if (list) setListMenu({ x, y, list, spaceId });
        }}
        onSelectDoc={(spaceId, docId) => {
          startBoardPush('forward');
          setModalTaskStack([]);
          setNavigation(spaceId, []);
          setDocsNavigation(null, docId);
          setActiveView('board');
        }}
      />
      {/* "My Tasks"'s own tree browser — literally the same MobileSpacesSheet component, just
          fed the personal workspace's own data instead of the real one, per the explicit ask for
          this to have "samme oppbygning som Spaces." Its own onSelect* callbacks are identical to
          the real sheet's above except they don't need any workspace-switching logic (My Tasks
          already switched activeWorkspaceId to the personal one before opening this). */}
      <MobileSpacesSheet
        // The same three props the Spaces drawer above has had since the push was built. My Tasks
        // is the identical component with the personal workspace's data, and it was left out —
        // so picking a List there slid the board in over a drawer that had already vanished.
        open={mobilePersonalSpacesOpen || (boardPushing && boardPushSheetRef.current === 'personal')}
        pushingOut={boardPushing && boardPushSheetRef.current === 'personal' && boardPushDirRef.current === 'forward'}
        pushingIn={boardPushing && boardPushSheetRef.current === 'personal' && boardPushDirRef.current === 'back'}
        onClose={() => setMobilePersonalSpacesOpen(false)}
        title="Personal Spaces"
        onOpenSearch={() => setCommandPaletteOpen(true)}
        workspaceName="Personal"
        workspaceId={personalWorkspace?.id ?? null}
        spaces={personalWorkspace?.spaces ?? []}
        activeSpaceId={activeSpaceId}
        activeListIds={activeListIds}
        onSelectSpace={(spaceId) => {
          startBoardPush('forward', 'personal');
          setModalTaskStack([]);
          setNavigation(spaceId, []);
          setActiveView('board');
        }}
        onSelectList={(spaceId, listId) => {
          startBoardPush('forward', 'personal');
          setModalTaskStack([]);
          setNavigation(spaceId, [listId]);
          setActiveView('board');
        }}
        // Long-press menus, reusing the desktop sidebar's own openers verbatim rather than a
        // mobile-only copy — the menus themselves are already rendered globally at z-[61] with
        // fixed positioning, so they land above the sheet with no further work. Renaming,
        // recolouring and deleting a Space/Folder/List had no mobile entry point at all before
        // this: the only one lived inside the `hidden md:flex` sidebar.
        onSpaceMenu={(spaceId, x, y) => {
          const space = workspaces.flatMap((w) => w.spaces).find((sp) => sp.id === spaceId);
          if (space) setSpaceMenu({ x, y, space });
        }}
        onFolderMenu={(folderId, x, y) => {
          const folder = workspaces.flatMap((w) => w.spaces).flatMap((sp) => sp.folders).find((f) => f.id === folderId);
          if (folder) setFolderMenu({ x, y, folder });
        }}
        onListMenu={(spaceId, listId, x, y) => {
          const space = workspaces.flatMap((w) => w.spaces).find((sp) => sp.id === spaceId);
          const list = space?.lists.find((l) => l.id === listId);
          if (list) setListMenu({ x, y, list, spaceId });
        }}
        onSelectDoc={(spaceId, docId) => {
          startBoardPush('forward', 'personal');
          setModalTaskStack([]);
          setNavigation(spaceId, []);
          setDocsNavigation(null, docId);
          setActiveView('board');
        }}
      />
      {/* Mobile's own "New workspace" modal — the desktop form above (in the workspace-switcher
          dropdown) lives entirely inside `hidden md:flex` chrome, so there was no way to reach it
          from a phone at all. Same `creatingWorkspace`/`newWorkspace*` state and `handleCreateWorkspace`
          handler as that desktop form; opened from the app-launcher grid's "New workspace" tile
          (see MobileBottomNav's onCreateWorkspace prop) instead of a dropdown trigger. */}
      {/* First-run walkthrough. Gated on the user record actually having loaded (not just on a
          session existing), so it can't flash on screen during the initial fetch and then vanish
          once we learn they've already onboarded. Marked done on any exit — finishing, skipping,
          or the X — since re-showing it to someone who deliberately dismissed it is worse than
          not showing it at all. */}
      {(() => {
        const me = users.find((u) => u.id === currentUserId);
        if (!me || me.onboardedAt) return null;
        return (
          <OnboardingFlow
            userName={me.name}
            hasRealWorkspace={hasRealWorkspace}
            onFinish={() => markOnboarded(me.id)}
            onCreateWorkspace={() => setCreatingWorkspace(true)}
            onGoToMyTasks={() => {
              const personal = meNavItems.find((i) => i.id === 'my-tasks');
              personal?.onClick();
            }}
          />
        );
      })()}

      {creatingWorkspace && (
        <div
          className="md:hidden fixed inset-0 z-[70] flex items-end justify-center bg-black/60 px-3 pb-[calc(env(safe-area-inset-bottom)+16px)]"
          onClick={() => setCreatingWorkspace(false)}
        >
          <div
            // max-h + its own scroll. The sheet is anchored to the bottom of the screen, and with
            // the keyboard up there is far less screen than it needs — so the top of it, including
            // the name you have already typed, was simply pushed off and clipped. Reported as the
            // thing you were writing disappearing when you tapped Work email.
            //
            // dvh rather than vh: vh is the viewport as if no browser chrome or keyboard existed,
            // which is the measurement that caused the problem.
            className="w-full max-w-sm max-h-[calc(100dvh-2rem)] overflow-y-auto bg-neutral-900 border border-neutral-800 rounded-2xl p-4 space-y-2.5"
            onClick={(e) => e.stopPropagation()}
          >
            <h2 className="text-sm font-semibold text-app-strong">New workspace</h2>
            <input
              autoFocus
              value={newWorkspaceDraft}
              onChange={(e) => setNewWorkspaceDraft(e.target.value)}
              placeholder="Workspace name..."
              className="w-full bg-neutral-950 border border-blue-500 rounded-lg px-3 py-2 text-sm text-app-strong focus:outline-none"
            />
            <div className="flex items-center gap-1 bg-neutral-950 border border-neutral-800 rounded-lg p-0.5">
              <button
                type="button"
                onClick={() => setNewWorkspaceType('company')}
                className={`flex-1 text-xs py-1.5 rounded cursor-pointer transition ${
                  newWorkspaceType === 'company' ? 'bg-neutral-800 text-app-strong' : 'text-neutral-500'
                }`}
              >
                Company
              </button>
              <button
                type="button"
                onClick={() => setNewWorkspaceType('personal_project')}
                className={`flex-1 text-xs py-1.5 rounded cursor-pointer transition ${
                  newWorkspaceType === 'personal_project' ? 'bg-neutral-800 text-app-strong' : 'text-neutral-500'
                }`}
              >
                Personal project
              </button>
            </div>
            <input
              type="email"
              value={newWorkspaceEmail}
              onChange={(e) => setNewWorkspaceEmail(e.target.value)}
              placeholder="Work email (optional)"
              className="w-full bg-neutral-950 border border-neutral-700 rounded-lg px-3 py-2 text-sm text-app-strong focus:outline-none focus:border-blue-500"
            />
            <div className="flex items-center gap-2 pt-1">
              <button
                type="button"
                onClick={() => setCreatingWorkspace(false)}
                className="flex-1 bg-neutral-800 hover:bg-neutral-700 text-neutral-300 text-sm py-2 rounded-lg font-medium cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleCreateWorkspace}
                disabled={!newWorkspaceDraft.trim()}
                className="flex-1 bg-blue-600 hover:bg-blue-500 disabled:opacity-40 disabled:cursor-not-allowed text-white text-sm py-2 rounded-lg font-medium cursor-pointer"
              >
                Create workspace
              </button>
            </div>
          </div>
        </div>
      )}
      {currentSpace && activeStandaloneDoc && docBookRoot && docBookHasPages && (
        <MobileDocPagesSheet
          open={mobileDocPagesOpen}
          onClose={() => setMobileDocPagesOpen(false)}
          space={currentSpace}
          rootDoc={docBookRoot}
          activeDocId={activeStandaloneDoc.id}
          members={users}
          onOpenDoc={(docId) => setDocsNavigation(activeDocFolderId, docId)}
          onAddPage={(parentId) => createSpaceDoc(currentSpace.id, null, { parentId })}
          onDocContextMenu={(e, doc) => openDocMenu(e, doc, currentSpace.id)}
          renameDocId={renameDocId}
          onRenameDocHandled={() => setRenameDocId(null)}
          docDropIndicator={docDropIndicator}
        />
      )}
      <MobileCalendarFilterSheet
        open={mobileCalendarFilterOpen}
        onClose={() => setMobileCalendarFilterOpen(false)}
        spaces={currentWorkspace?.spaces ?? []}
        visibleListIds={calendarVisibleListIds}
        onToggleList={toggleCalendarList}
        onToggleSpace={toggleCalendarSpace}
        workspaces={[...workspaces].sort((a, b) => Number(a.isPersonal) - Number(b.isPersonal))}
        currentWorkspaceId={currentWorkspace?.id ?? null}
        isWorkspaceVisible={calendarWorkspaceVisible}
        onToggleWorkspace={toggleCalendarWorkspace}
      />

      {trashOpen && <TrashPanel onClose={() => setTrashOpen(false)} />}
      {/* Gated on settingsWorkspace, not currentWorkspace: that is the one the panel actually
          configures, and it falls back to the last real workspace when you open Settings from Home
          (see its own comment). Gating on the other one would let the panel render with nothing to
          show on its Workspace half. */}
      {/* Save a task as a template. A dialog rather than an inline rename, because naming a template
          is a decision — the name is how it will be recognised months later, and the task's own title
          is only a starting suggestion. */}
      {templateSaveTarget && (
        <div
          data-escape-closes="" className="fixed inset-0 z-[70] flex items-center justify-center bg-scrim/70 backdrop-blur-xs p-3"
          onClick={() => setTemplateSaveTarget(null)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-sm bg-neutral-900 border border-neutral-800 rounded-2xl p-4 space-y-3 shadow-2xl"
          >
            <h3 className="text-sm font-semibold text-app-strong">Save as template</h3>
            <p className="text-[11px] text-neutral-500">
              Keeps the title, description, status and every subtask. Dates, assignees and files stay
              with this task — they belong to the work, not to its shape.
            </p>
            <input
              autoFocus
              value={templateName}
              onChange={(e) => setTemplateName(e.target.value)}
              onKeyDown={(e) => e.key === 'Enter' && void handleSaveTemplate()}
              placeholder="Template name"
              className="w-full bg-neutral-950 border border-neutral-700 rounded-lg px-3 py-2 text-sm text-app-strong focus:outline-none focus:border-blue-500"
            />
            <div className="flex gap-2">
              <button
                onClick={() => setTemplateSaveTarget(null)}
                className="flex-1 bg-neutral-800 hover:bg-neutral-700 text-neutral-300 text-sm py-2 rounded-lg font-medium cursor-pointer"
              >
                Cancel
              </button>
              <button
                onClick={() => void handleSaveTemplate()}
                className="flex-1 bg-blue-600 hover:bg-blue-500 text-white text-sm py-2 rounded-lg font-medium cursor-pointer"
              >
                Save
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Pick a template to create from. */}
      {templatePicker && (
        <div
          data-escape-closes="" className="fixed inset-0 z-[70] flex items-center justify-center bg-scrim/70 backdrop-blur-xs p-3"
          onClick={() => setTemplatePicker(null)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-sm max-h-[calc(100dvh-2rem)] overflow-y-auto bg-neutral-900 border border-neutral-800 rounded-2xl p-3 space-y-1 shadow-2xl"
          >
            <h3 className="text-sm font-semibold text-app-strong px-1 pb-1">
              {templatePicker.mode === 'apply'
                ? 'Apply a template to this task'
                : templatePicker.mode === 'update'
                  ? 'Overwrite a template with this task'
                  : 'New from template'}
            </h3>
            {/* Add the template's subtasks to the ones already there, or replace them all — "så alle
                subtasks blir replacet om vi ønsker helt fresh task med kun templates subtasksa".
                Replacing sends the old subtasks to Trash (restorable, and one Undo brings them all
                back with the template removed). */}
            {templatePicker.mode === 'apply' && (
              <div className="flex rounded-xl bg-neutral-800/70 p-0.5 mx-1 mb-1.5">
                {(['add', 'replace'] as const).map((m) => (
                  <button
                    key={m}
                    onClick={() => setTemplateApplyMode(m)}
                    className={`flex-1 h-8 rounded-lg text-[12px] font-semibold cursor-pointer transition-colors ${
                      templateApplyMode === m ? 'bg-neutral-900 text-app-strong shadow-sm' : 'text-neutral-400 hover:text-neutral-200'
                    }`}
                  >
                    {m === 'add' ? 'Add to subtasks' : 'Replace all subtasks'}
                  </button>
                ))}
              </div>
            )}
            {templates.filter((t) => t.kind === 'task').length === 0 && (
              <p className="text-[11px] text-neutral-500 px-1 py-3">
                No templates yet. Right-click any task and choose &ldquo;Save as template&rdquo;.
              </p>
            )}
            {templates
              .filter((t) => t.kind === 'task')
              .map((t) => {
                const parsed = parseTaskTemplate(t.payloadJson);
                return (
                  <div key={t.id} className="group flex items-center gap-2 rounded-xl hover:bg-neutral-800/50 transition">
                    <button
                      onClick={() => {
                        if (templatePicker.mode === 'update') {
                          // Overwrites the template with this task's current outline, keeping its
                          // name. Someone updating a template is keeping what it is called and
                          // changing what is inside it.
                          const target = tasks.find((x) => x.id === templatePicker.taskId);
                          if (!target || !activeWorkspaceId) return;
                          const subtasks = tasks
                            .filter((x) => x.parentId === target.id && !x.archived)
                            .sort((a, b) => a.order - b.order)
                            .map((x) => x.title);
                          void updateTemplate(activeWorkspaceId, t.id, {
                            title: target.title,
                            description: target.description ?? null,
                            status: target.status ?? null,
                            subtasks,
                          })
                            .then(() => showToast(`Updated "${t.name}"`))
                            .catch((err) => showToast(err instanceof Error ? err.message : 'Could not update'));
                          setTemplatePicker(null);
                          return;
                        }
                        if (templatePicker.mode === 'apply') {
                          const replace = templateApplyMode === 'replace';
                          void applyTemplateToTask(t.id, templatePicker.taskId, { replace });
                          setTemplatePicker(null);
                          showToast(replace ? `Replaced the subtasks with "${t.name}"` : `Added "${t.name}"`);
                          return;
                        }
                        const listId = [...activeListIds][0] ?? currentSpace?.lists[0]?.id;
                        if (!listId || !currentSpace) {
                          showToast('Open a list first — a task has to be created somewhere.');
                          return;
                        }
                        void createTaskFromTemplate(t.id, listId, currentSpace.id);
                        setTemplatePicker(null);
                      }}
                      className="min-w-0 flex-1 text-left px-3 py-2.5 cursor-pointer"
                    >
                      <span className="block text-xs text-neutral-200 truncate">{t.name}</span>
                      <span className="block text-[11px] text-neutral-500">
                        {parsed.subtasks.length > 0
                          ? `${parsed.subtasks.length} ${parsed.subtasks.length === 1 ? 'subtask' : 'subtasks'}`
                          : 'No subtasks'}
                      </span>
                    </button>
                    {/* Edit in place — name, task, subtasks — rather than delete and save anew. */}
                    <button
                      onClick={() => setEditingTaskTemplate(t)}
                      title="Edit template"
                      className="shrink-0 w-8 h-8 rounded-lg flex items-center justify-center text-neutral-600 hover:text-app-strong hover:bg-neutral-800 cursor-pointer md:opacity-0 md:group-hover:opacity-100 transition"
                    >
                      <Pencil className="w-3.5 h-3.5" />
                    </button>
                    <button
                      onClick={() => {
                        if (!activeWorkspaceId) return;
                        if (!window.confirm(`Delete the template "${t.name}"? Tasks already made from it keep what they have.`)) return;
                        void deleteTemplate(activeWorkspaceId, t.id);
                      }}
                      title="Delete template"
                      className="shrink-0 w-8 h-8 rounded-lg flex items-center justify-center text-neutral-600 hover:text-red-400 hover:bg-neutral-800 cursor-pointer md:opacity-0 md:group-hover:opacity-100 transition"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                );
              })}
          </div>
        </div>
      )}

      {seriesTask && <TaskSeriesDialog task={seriesTask} onClose={() => setSeriesTask(null)} />}

      {editingTaskTemplate && (
        <TaskTemplateEditor
          template={editingTaskTemplate}
          onClose={() => setEditingTaskTemplate(null)}
          onSave={async (name, payload) => {
            if (!activeWorkspaceId) throw new Error('No workspace');
            await updateTemplate(activeWorkspaceId, editingTaskTemplate.id, payload, name);
            showToast(`Updated "${name}"`);
          }}
        />
      )}

      {previewFile && <AttachmentPreview file={previewFile} onClose={() => setPreviewFile(null)} />}
      {notificationsOpen && isMobile && (
        <NotificationsPanel
          notifications={notifications}
          onOpenTask={(taskId) => setModalTaskStack([taskId])}
          onMarkAllRead={() => void markNotificationsRead()}
          onMarkRead={(id) => void markNotificationsRead(id)}
          onClose={() => setNotificationsOpen(false)}
        />
      )}
      {settingsOpen && settingsWorkspace && (
        <SettingsPanel
          workspace={settingsWorkspace}
          canManage={canManageSettingsWorkspace}
          user={users.find((u) => u.id === currentUserId) ?? null}
          onCopyCalendarLink={handleCopyCalendarLink}
          registerBack={(fn) => {
            settingsBackRef.current = fn;
          }}
          onEditProfile={() => {
            returnToSettingsRef.current = true;
            setActiveView('profile');
          }}
          initialTab={settingsInitialTab}
          onClose={() => {
            setSettingsOpen(false);
            setSettingsInitialTab('general');
          }}
          onChange={() => {
            setHiddenNavTabs(readHiddenNavTabs());
            setHideWeekNumbers(readHideWeekNumbers());
          }}
        />
      )}

      {accessControlTarget && currentWorkspace && (
        <AccessControlPanel
          label={accessControlTarget.label}
          isPrivate={accessControlTarget.isPrivate}
          accessJson={accessControlTarget.accessJson}
          members={currentWorkspace.members}
          roles={currentWorkspace.roles}
          onClose={() => setAccessControlTarget(null)}
          onSave={(isPrivate, accessJson) => {
            const { kind, id, spaceId } = accessControlTarget;
            if (kind === 'space') updateSpace(id, { isPrivate, accessJson });
            else if (kind === 'folder' && spaceId) updateFolder(spaceId, id, { isPrivate, accessJson });
            else if (kind === 'list' && spaceId) updateList(spaceId, id, { isPrivate, accessJson });
            else if (kind === 'task') setTaskPrivacy(id, isPrivate, accessJson);
          }}
        />
      )}
      <SessionSync />
    </div>
    </DndContext>
  );
}
