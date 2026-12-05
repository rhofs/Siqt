'use client';

import { memo, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Send, Reply, Trash2, X, MessagesSquare, Paperclip, Smile, SmilePlus, FileText, Download, UploadCloud, ArrowDown } from 'lucide-react';
import { useChatStore, type ChatMessage, type ChatAttachment, type ChatReaction, type ChatDMMember } from '../store/useChatStore';
import { useSessionStore } from '../store/useSessionStore';
import { dateKey } from '../lib/navUrl';
import { useTaskStore } from '../store/useTaskStore';
import { renderChatMessageBody } from '../lib/chatFormat';
import ChatComposerInput from './ChatComposerInput';
import { chatMentionScope } from '../lib/chatMentionScope';
import EmojiPicker from './EmojiPicker';
import { useChatChannelConnection } from '../lib/collab/useChatChannelConnection';
import { usePendingAttachments } from '../hooks/usePendingAttachments';
import PendingAttachmentsBar from './PendingAttachmentsBar';
import { AttachmentLightbox, type PreviewFile } from './AttachmentPreview';
import ImageAnnotator from './ImageAnnotator';
import { formatBytes } from '../lib/formatBytes';
import FloatingPopover from './FloatingPopover';
import { useIsMobile } from '../hooks/useIsMobile';
import { useLongPress } from '../hooks/useLongPress';

const COMPOSER_MAX_HEIGHT_PX = 160;

// Flat message feed for whichever channel is currently selected via useChatStore's shared
// activeChannelId — a channel or DM/group picked from the unified ChatSidebar. Real-time
// delivery (Phase 2, see PLANNING.md's "Planned: Discord/Slack-style chat" section) via
// useChatChannelConnection — the manual refresh button stays as a fallback for a signal missed
// during a brief disconnect.

// Fixed quick-react palette (Phase 7) — no full emoji-picker library, matching the schema's own
// "raw unicode emoji, no custom/shortcode" v1 scope cut. Discord-style small common set rather
// than an open-ended picker.
const QUICK_REACTIONS = ['👍', '❤️', '😂', '😮', '😢', '🎉', '🙏', '👀'];

const GROUP_WINDOW_MS = 5 * 60 * 1000;
function dayLabel(iso: string): string {
  const d = new Date(iso);
  const dk = dateKey(d);
  if (dk === dateKey(new Date())) return 'Today';
  if (dk === dateKey(new Date(Date.now() - 24 * 60 * 60 * 1000))) return 'Yesterday';
  return d.toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: d.getFullYear() !== new Date().getFullYear() ? 'numeric' : undefined });
}

export function timeLabel(iso: string): string {
  return new Date(iso).toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' });
}

// A "run" is consecutive messages from the same author, on the same day, each within
// GROUP_WINDOW_MS of the previous one — only the run's first message shows the avatar/name/time
// header, same grouping convention Slack/ClickUp/Discord all use.
type Run = { authorId: string | null; messages: ChatMessage[] };

function groupIntoDays(messages: ChatMessage[]): { label: string; runs: Run[] }[] {
  const days: { label: string; runs: Run[] }[] = [];
  for (const m of messages) {
    const label = dayLabel(m.createdAt);
    let day = days[days.length - 1]?.label === label ? days[days.length - 1] : undefined;
    if (!day) {
      day = { label, runs: [] };
      days.push(day);
    }
    const lastRun = day.runs[day.runs.length - 1];
    const lastMsg = lastRun?.messages[lastRun.messages.length - 1];
    const sameRun = lastRun && lastRun.authorId === m.authorId && lastMsg && new Date(m.createdAt).getTime() - new Date(lastMsg.createdAt).getTime() < GROUP_WINDOW_MS;
    if (sameRun) {
      lastRun.messages.push(m);
    } else {
      day.runs.push({ authorId: m.authorId, messages: [m] });
    }
  }
  return days;
}

// One empty list for every conversation without messages, so "no messages" is the same value from
// one render to the next and nothing memoised on the list runs again for it.
const NO_MESSAGES: ChatMessage[] = [];

// What a message row can do. ChatPanel hands the rows one object of these that never changes.
type RowActions = {
  holdStart: (id: string) => (e: React.PointerEvent) => void;
  holdMove: (e: React.PointerEvent) => void;
  holdEnd: () => void;
  annotate: (file: PreviewFile) => void;
  react: (messageId: string, emoji: string) => void;
  openThread: (messageId: string) => void;
  reply: (message: ChatMessage) => void;
  remove: (messageId: string) => void;
  retry: (messageId: string) => void;
  discard: (messageId: string) => void;
};

// One run of messages from one person: the first with avatar, name and time, the rest under it.
//
// Memoised, and that is the point of it being a component (2026-12-05). The panel used to build
// every message of the conversation inline on every render, and it renders for many reasons that
// have nothing to do with the messages — the composer growing a line, the keyboard moving, someone
// starting to type, a poll. A run is now rendered again only when one of ITS messages is a different
// object (the store keeps the same object for a message that has not changed: mergeFetched), when
// it holds the long-pressed message, or when the people in the conversation change.
const MessageRun = memo(
  function MessageRun({
    messages,
    heldId,
    currentUserId,
    members,
    actions,
  }: {
    messages: ChatMessage[];
    // The long-pressed message when it is one of this run's, else null.
    heldId: string | null;
    currentUserId: string | null;
    members: Map<string, ChatDMMember>;
    actions: RowActions;
  }) {
    // A quoted original's author is resolved live against the conversation's own member list (the
    // same "resolve by id, fall back if gone" convention this app's @-mentions use) — the *body* is
    // shown from the frozen quotedBodySnapshot, but the name can stay live.
    const nameOf = (authorId: string | null) => (authorId ? members.get(authorId)?.name ?? 'Someone' : 'Someone');
    const first = messages[0];
    const content = (m: ChatMessage) => {
      // Not on the server yet (or refused by it): nothing that needs its id there can be offered.
      const local = !!m._pending || !!m._failed;
      return (
        <>
          {m.quotedBodySnapshot && <QuotedPreview authorName={nameOf(m.quotedAuthorId)} body={m.quotedBodySnapshot} />}
          {m.body && (
            <div className={`text-[15px] md:text-[13px] text-neutral-200 break-words leading-snug select-text ${m._pending ? 'chat-message-pending' : ''} ${m._failed ? 'opacity-50' : ''}`}>
              {renderChatMessageBody(m.body)}
            </div>
          )}
          <AttachmentGrid attachments={m.attachments} onAnnotate={actions.annotate} />
          {m._failed && (
            <div className="mt-0.5 flex items-center gap-2 text-[12px] md:text-[11px]">
              <span className="text-red-400">Not sent</span>
              <button onClick={() => actions.retry(m.id)} className="text-blue-400 hover:text-blue-300 font-medium cursor-pointer">
                Retry
              </button>
              <button onClick={() => actions.discard(m.id)} className="text-neutral-500 hover:text-neutral-300 cursor-pointer">
                Discard
              </button>
            </div>
          )}
          {!local && <ReactionBar reactions={m.reactions} currentUserId={currentUserId} onToggle={(emoji) => actions.react(m.id, emoji)} />}
          {m.threadReplyCount > 0 && (
            <button
              onClick={() => actions.openThread(m.id)}
              className="mt-0.5 flex items-center gap-1 text-[12px] md:text-[11px] text-blue-400 hover:text-blue-300 cursor-pointer"
            >
              <MessagesSquare className="w-3 h-3" />
              {m.threadReplyCount} {m.threadReplyCount === 1 ? 'reply' : 'replies'}
            </button>
          )}
        </>
      );
    };
    const rowActions = (m: ChatMessage) =>
      m._pending || m._failed ? null : (
        <MessageActions
          isOwn={m.authorId === currentUserId}
          onReply={() => actions.reply(m)}
          onDelete={() => actions.remove(m.id)}
          onOpenThread={() => actions.openThread(m.id)}
          onReact={(emoji) => actions.react(m.id, emoji)}
          forceVisible={heldId === m.id}
        />
      );
    const rowClass = (m: ChatMessage) => `group relative flex items-start gap-2 px-2 rounded hover:bg-neutral-900/40 ${heldId === m.id ? 'bg-neutral-900/40' : ''}`;
    return (
      <div className="space-y-0.5">
        <div
          className={rowClass(first)}
          onPointerDown={actions.holdStart(first.id)}
          onPointerMove={actions.holdMove}
          onPointerUp={actions.holdEnd}
          onPointerLeave={actions.holdEnd}
        >
          {first.author ? (
            <span
              className="w-7 h-7 rounded-full text-[10px] font-bold flex items-center justify-center text-white shrink-0"
              style={{ backgroundColor: first.author.color }}
            >
              {first.author.initials}
            </span>
          ) : (
            <span className="w-7 h-7 rounded-full bg-neutral-800 shrink-0" />
          )}
          <div className="min-w-0 flex-1">
            <div className="flex items-baseline gap-1.5">
              <span className="text-[13px] md:text-[12px] font-semibold text-neutral-200">
                {first.author?.name ?? 'Unknown'}
                {first.authorId === currentUserId ? ' (you)' : ''}
              </span>
              <span className="text-[11px] md:text-[10px] text-neutral-500">{timeLabel(first.createdAt)}</span>
            </div>
            {content(first)}
          </div>
          {rowActions(first)}
        </div>
        {messages.slice(1).map((m) => (
          <div
            key={m.id}
            className={rowClass(m)}
            onPointerDown={actions.holdStart(m.id)}
            onPointerMove={actions.holdMove}
            onPointerUp={actions.holdEnd}
            onPointerLeave={actions.holdEnd}
          >
            <span className="w-7 shrink-0 text-right text-[9px] text-neutral-600 opacity-0 group-hover:opacity-100 transition pt-0.5">
              {timeLabel(m.createdAt)}
            </span>
            <div className="min-w-0 flex-1">{content(m)}</div>
            {rowActions(m)}
          </div>
        ))}
      </div>
    );
  },
  (a, b) =>
    a.heldId === b.heldId &&
    a.currentUserId === b.currentUserId &&
    a.members === b.members &&
    a.actions === b.actions &&
    a.messages.length === b.messages.length &&
    a.messages.every((m, i) => m === b.messages[i])
);

// Unsent drafts, per conversation, at module scope.
//
// NOT a ref: on mobile the whole panel is unmounted when a conversation closes, so a ref would be
// recreated empty on the way back — which is the exact case that lost the text. It lives as long as
// the tab does and is deliberately not persisted; a draft is a thought in progress, not a document.
const chatDrafts: Record<string, string> = {};

export default function ChatPanel() {
  const {
    channelsByWorkspace,
    dms,
    messagesByChannel,
    loadedChannelIds,
    activeChannelId,
    fetchMessages,
    postMessage,
    retryMessage,
    discardFailedMessage,
    deleteMessage,
    setActiveThreadRootId,
    toggleReaction,
  } = useChatStore();
  const currentUserId = useSessionStore((s) => s.currentUserId);
  const isMobile = useIsMobile();
  // Mobile has no hover, so MessageActions (reply/thread/react/delete — normally hidden
  // group-hover:flex) is unreachable there without this: press-and-hold a message reveals it for
  // that one message, tapping the message list anywhere else hides it again.
  const [heldMessageId, setHeldMessageId] = useState<string | null>(null);

  // iOS keeps reporting the home-indicator inset while the keyboard is up, so the composer's
  // safe-area clearance becomes a strip of dead space between the keyboard and the field — "litt
  // for mye mellom tastatur og skrivefeltet (på iphone altså)". There is nothing to clear once the
  // keyboard is covering that area, so the inset is dropped while it is open.
  //
  // visualViewport is the only thing that reports this: the keyboard does not change innerHeight in
  // a WebView, it just covers part of it. 120px rather than any positive difference, so that the
  // iOS URL bar collapsing cannot be mistaken for a keyboard.
  // How much of the layout viewport the keyboard is covering, in pixels — not just whether it is up.
  //
  // The composer is anchored to the bottom of the panel, and the panel's bottom is the bottom of the
  // LAYOUT viewport. In a WebView that pans rather than resizes, the keyboard covers part of that
  // without changing it, so the composer sits underneath the keyboard. The browser normally pans to
  // keep the focused field visible — and scrolling the messages undoes that pan, which is why it
  // appeared only when scrolling up.
  //
  // Measuring the overlap and lifting the composer by it puts the field where the user can see it
  // regardless of what the pan is doing. On a WebView that resizes instead, the overlap is 0 and
  // nothing moves, so this is safe either way.
  const [keyboardOverlap, setKeyboardOverlap] = useState(0);
  const keyboardOpen = keyboardOverlap > 120;
  useEffect(() => {
    const vv = typeof window !== 'undefined' ? window.visualViewport : null;
    if (!vv) return;
    const onResize = () => {
      // offsetTop matters on iOS, where the visual viewport can be scrolled within the layout one.
      const overlap = window.innerHeight - vv.height - vv.offsetTop;
      setKeyboardOverlap(overlap > 0 ? overlap : 0);
    };
    onResize();
    vv.addEventListener('resize', onResize);
    vv.addEventListener('scroll', onResize);
    return () => {
      vv.removeEventListener('resize', onResize);
      vv.removeEventListener('scroll', onResize);
    };
  }, []);
  // One shared timer (not a hook-per-row, since the number of rows changes) — same long-press
  // pattern as components/calendar/WeekRow.tsx's day-cell long-press: hold still for 500ms,
  // cancelled if the finger moves enough to read as a scroll instead.
  const messageLongPressTimerRef = useRef<number | null>(null);
  const messageLongPressStartRef = useRef({ x: 0, y: 0 });
  const startMessageLongPress = (id: string) => (e: React.PointerEvent) => {
    if (!isMobile) return;
    messageLongPressStartRef.current = { x: e.clientX, y: e.clientY };
    if (messageLongPressTimerRef.current !== null) window.clearTimeout(messageLongPressTimerRef.current);
    messageLongPressTimerRef.current = window.setTimeout(() => setHeldMessageId(id), 500);
  };
  const moveMessageLongPress = (e: React.PointerEvent) => {
    if (!isMobile || messageLongPressTimerRef.current === null) return;
    const dx = e.clientX - messageLongPressStartRef.current.x;
    const dy = e.clientY - messageLongPressStartRef.current.y;
    if (Math.abs(dx) > 8 || Math.abs(dy) > 8) {
      window.clearTimeout(messageLongPressTimerRef.current);
      messageLongPressTimerRef.current = null;
    }
  };
  const endMessageLongPress = () => {
    if (messageLongPressTimerRef.current !== null) {
      window.clearTimeout(messageLongPressTimerRef.current);
      messageLongPressTimerRef.current = null;
    }
  };
  // Quote-reply target set by clicking a message's Reply action — cleared once actually sent.
  // Carries a plain title/snippet snapshot at click time (not just an id) purely so the composer
  // chip has something to render immediately without an extra lookup.
  const [replyTarget, setReplyTarget] = useState<{ id: string; authorName: string; body: string } | null>(null);
  // Drafts are kept per conversation, in a ref that outlives the panel.
  //
  // A half-written message disappeared the moment you left a conversation and came back — on mobile
  // that is one tap, and leaving to look something up mid-sentence is the normal way to use chat.
  //
  // The text being written is NOT state of this panel (2026-12-05). It was, and every key pressed
  // re-rendered the panel and with it every message of the conversation — the server sends the whole
  // history — which on a phone is what made typing in a long DM feel "choppy". The editor holds the
  // text; this keeps a copy in a ref for sending and stashing, and only two things as state:
  // whether there is anything to send (the Send button), and `composerSeed`, which changes only
  // when the text is set from outside the keyboard (another conversation's draft, cleared after
  // sending) and is what tells the editor to replace its content.
  const draftRef = useRef('');
  const [hasDraft, setHasDraft] = useState(false);
  const [composerSeed, setComposerSeed] = useState({ text: '', n: 0 });
  const setDraftText = useCallback((text: string) => {
    draftRef.current = text;
    setHasDraft(!!text.trim());
    setComposerSeed((seed) => ({ text, n: seed.n + 1 }));
  }, []);
  const [sending, setSending] = useState(false);
  // Desktop only — see EmojiPicker for why a phone does not get this button.
  const [emojiOpen, setEmojiOpen] = useState(false);
  const emojiButtonRef = useRef<HTMLButtonElement>(null);
  const insertIntoComposer = useRef<((text: string) => void) | null>(null);
  const focusComposer = useRef<(() => void) | null>(null);
  // Picked, dropped or pasted but not yet sent — previews straight away, uploaded only once the
  // user actually hits Send, same "don't touch the network until the user commits" convention
  // CollabDocEditor's own image picker uses. Several per message; see the hook.
  const attachments = usePendingAttachments();
  const { add: addAttachments, clear: clearAttachments } = attachments;
  const fileInputRef = useRef<HTMLInputElement>(null);
  // Drag-and-drop over the whole panel (message list + composer), Discord/Slack-style. A counter,
  // not a boolean — dragenter/dragleave fire on every nested element a dragged file passes over,
  // so a plain boolean flickers off the instant the pointer crosses into a child element instead
  // of only when it actually leaves the whole drop zone.
  const [dragActive, setDragActive] = useState(false);
  const dragCounterRef = useRef(0);

  // The manual autosize that used to live here is gone with the textarea: a contenteditable grows
  // with its own content, so the cap is a max-height on the scroll box (ChatComposerInput) and
  // nothing has to measure scrollHeight on every keystroke.

  const workspaces = useTaskStore((s) => s.workspaces);
  // Restore this conversation's draft when it changes, and stash the outgoing one first. Keyed on
  // the channel id so two half-written messages never bleed into each other.
  const draftChannelRef = useRef<string | null>(null);
  useEffect(() => {
    const previous = draftChannelRef.current;
    if (previous && previous !== activeChannelId) chatDrafts[previous] = draftRef.current;
    if (previous !== activeChannelId) {
      draftChannelRef.current = activeChannelId;
      setDraftText(activeChannelId ? chatDrafts[activeChannelId] ?? '' : '');
    }
  }, [activeChannelId, setDraftText]);

  // Unmounting counts as leaving. On mobile the whole panel is torn down when a conversation closes,
  // so without this the stash above never runs for the one case that actually loses text.
  useEffect(() => {
    return () => {
      const id = draftChannelRef.current;
      if (id) chatDrafts[id] = draftRef.current;
    };
  }, []);

  const activeChannel =
    Object.values(channelsByWorkspace).flat().find((c) => c.id === activeChannelId) ?? dms.find((c) => c.id === activeChannelId);
  // Both channel types now carry `.members` (real channels via GET/POST
  // /api/workspaces/[id]/channels' include, DMs since Phase 3) — a single resolution path for
  // quoted-author display names, no more per-workspace lookup.
  // The message rows take this map and are skipped while it is the same one (see MessageRun), so it
  // is rebuilt only when who is in the conversation — or a name, colour or initials — changes. Not
  // when the conversation OBJECT does: that is replaced every time a message is sent (its place in
  // the DM list is bumped) and by every poll that found something new anywhere, and keying on it
  // re-rendered the whole history on each send. Found by counting rows rendered in a test.
  const membersKey = (activeChannel?.members ?? []).map((m) => `${m.userId}\u0001${m.user.name}\u0001${m.user.initials}\u0001${m.user.color}`).join('\u0002');
  // eslint-disable-next-line react-hooks/exhaustive-deps -- membersKey is the members, as a value
  const membersById = useMemo(() => new Map((activeChannel?.members ?? []).map((m) => [m.userId, m.user])), [membersKey]);
  const isDM = activeChannel?.type === 'dm' || activeChannel?.type === 'group_dm';

  // Which workspace's people, tasks and docs this conversation can mention, and which of @everyone
  // and the roles — see lib/chatMentionScope.ts.
  const mentionScope = chatMentionScope(activeChannel, workspaces);
  // A DM has no stored name (name: null, always) — rendered here from whichever *other* members
  // are on it, same "relative to the viewer" convention Slack/Discord use for DM titles.
  const dmLabel = isDM
    ? (activeChannel!.members ?? [])
        .map((m) => m.user)
        .filter((u) => u.id !== currentUserId)
        .map((u) => u.name)
        .join(', ') || 'Just you'
    : null;
  const activeChannelLabel = isDM ? dmLabel : activeChannel?.name;
  const messages = (activeChannelId && messagesByChannel[activeChannelId]) || NO_MESSAGES;

  // Scrolling: a conversation opens at the newest message, and follows new ones as they arrive.
  //
  // Neither happened before — this list had no scroll handling whatsoever, so opening a DM left you
  // at the oldest message in it and sending one put your own reply out of sight below the fold.
  // Reported as two bugs, but they are one missing piece.
  const scrollRef = useRef<HTMLDivElement | null>(null);
  // Whether the list is rendered at all (see the early return for no open conversation). The effects
  // that attach observers to it depend on this so they attach once it exists.
  const hasChannel = !!activeChannelId;
  // Whether to follow new messages. Set from the scroll position, so someone reading back through
  // history is not yanked to the bottom every time a message arrives — the single most irritating
  // way to get this wrong.
  const stickToBottomRef = useRef(true);
  // Messages from others that arrived while you were reading further up, shown as a "Nye meldinger"
  // button over the composer. Without it nothing said anything had come in — the list stays where you
  // are reading, on purpose, so a new message landed silently below the fold: half of "når man er
  // inne i chatten … det burde være noen form for notifikasjon" (2026-11-30).
  // Kept with the conversation it counts for, so opening another one starts at none.
  const [newBelowFor, setNewBelowFor] = useState<{ channelId: string | null; n: number }>({ channelId: null, n: 0 });
  const newBelow = newBelowFor.channelId === activeChannelId ? newBelowFor.n : 0;
  const setNewBelow = (update: number | ((n: number) => number)) =>
    setNewBelowFor((prev) => {
      const current = prev.channelId === activeChannelId ? prev.n : 0;
      return { channelId: activeChannelId, n: typeof update === 'function' ? update(current) : update };
    });
  // Reset per conversation: the first render with messages in a newly-opened channel jumps instantly
  // (no smooth scroll — an animated scroll through a long history on open looks like a glitch).
  const initialJumpDoneRef = useRef(false);
  // The newest message's id, not the count: a refetch that arrives with the new message can replace
  // the list with one of the same length (the sent message and the refetch racing), and a count would
  // then not see that anything was added.
  const lastMessageIdRef = useRef<string | null>(null);

  useEffect(() => {
    initialJumpDoneRef.current = false;
    stickToBottomRef.current = true;
    lastMessageIdRef.current = null;
  }, [activeChannelId]);

  // To the newest message, instantly and again on the next two frames — the list is still settling
  // (the composer shrinking back, a picture or a quote taking its height) when this runs.
  const jumpToBottom = () => {
    const el = scrollRef.current;
    if (!el) return;
    stickToBottomRef.current = true;
    setNewBelow(0);
    el.scrollTop = el.scrollHeight;
    requestAnimationFrame(() => {
      el.scrollTop = el.scrollHeight;
      requestAnimationFrame(() => {
        el.scrollTop = el.scrollHeight;
      });
    });
  };

  useEffect(() => {
    const el = scrollRef.current;
    if (!el || messages.length === 0) return;

    const last = messages[messages.length - 1];
    if (!initialJumpDoneRef.current) {
      el.scrollTop = el.scrollHeight;
      initialJumpDoneRef.current = true;
      lastMessageIdRef.current = last?.id ?? null;
      return;
    }

    if (last && last.id !== lastMessageIdRef.current) {
      // Your own message always scrolls, whatever you were reading: you just pressed send, so the
      // result belongs on screen — and it stays pinned while the list settles. Someone else's only
      // scrolls if you were already at the bottom.
      if (last.authorId === currentUserId) jumpToBottom();
      else if (stickToBottomRef.current) el.scrollTo({ top: el.scrollHeight, behavior: 'smooth' });
      else setNewBelow((n) => n + 1);
    }
    lastMessageIdRef.current = last?.id ?? null;
  }, [messages, currentUserId]);

  // 120px of slack rather than an exact match: a list is "at the bottom" for this purpose well
  // before it is pixel-perfect, and momentum scrolling rarely lands exactly at zero.
  const handleMessagesScroll = () => {
    const el = scrollRef.current;
    if (!el) return;
    stickToBottomRef.current = el.scrollHeight - el.scrollTop - el.clientHeight < 120;
    if (stickToBottomRef.current) setNewBelow(0);
  };

  // Stay pinned to the bottom while the content is still growing.
  //
  // Jumping to the bottom when the messages render is not enough on its own, and a conversation
  // containing an image proves it: at that moment the image has loaded no pixels and occupies no
  // height, so "the bottom" is measured against content that is about to get taller. The image then
  // loads, pushes everything down, and leaves the view stranded in the middle — reported with a
  // screenshot of exactly that, scrollbar halfway down a conversation that had just been opened.
  //
  // A ResizeObserver on the content catches every version of this — images, attachment previews,
  // fonts swapping, a quoted message expanding — rather than special-casing image load events.
  // Gated on stickToBottomRef so it only ever acts when the user is already at the bottom; someone
  // reading history is never moved.
  const contentRef = useRef<HTMLDivElement | null>(null);

  // How tall the composer bar actually is right now, measured rather than assumed.
  //
  // The message list's bottom padding has to clear whatever sits over it, and on mobile that is two
  // things that both change: the composer (one line, or four once a message is long, plus a reply
  // chip or an attachment preview when either is present) and the keyboard. It was a fixed 92px,
  // which covered a one-line composer and nothing else — so the last messages sat under the keyboard
  // the moment it opened. Reported twice.
  //
  // Measuring the bar covers the composer half in every one of its states without a list of them,
  // and keyboardOverlap covers the other. The ResizeObserver above then sees the padding change and
  // scrolls to the bottom if that is where the reader already was.
  const composerRef = useRef<HTMLDivElement | null>(null);
  const [composerHeight, setComposerHeight] = useState(92);
  useEffect(() => {
    const el = composerRef.current;
    if (!el) return;
    const observer = new ResizeObserver(() => setComposerHeight(el.offsetHeight));
    observer.observe(el);
    setComposerHeight(el.offsetHeight);
    return () => observer.disconnect();
  }, [isMobile, hasChannel]);
  useEffect(() => {
    const content = contentRef.current;
    const el = scrollRef.current;
    if (!content || !el) return;
    const observer = new ResizeObserver(() => {
      if (!stickToBottomRef.current) return;
      // Instant, never smooth: this fires while content is settling, and animating each step would
      // read as the list sliding around on its own.
      el.scrollTop = el.scrollHeight;
    });
    observer.observe(content);
    return () => observer.disconnect();
    // hasChannel, not []: on desktop this panel is mounted before any conversation is open, and the
    // early return below renders no list then, so an effect run once on mount found no element and
    // never watched anything. Nothing growing in place — a reaction, an image loading — then scrolled
    // the list, and the newest message ended up cut off below the composer: "Når jeg la på en
    // reaction, så går ikke chatten automatisk ned, den clippes" (2026-11-30).
  }, [hasChannel]);
  // Opening the keyboard jumps to the newest message.
  //
  // Making room for the keyboard is not the same as showing what it covers: the padding added above
  // means the last message CAN be scrolled clear of it, and until this effect existed you had to do
  // that yourself. Reported as exactly that — "den burde jo automatisk pushes opp når keyboardet går
  // opp? Så jeg ikke trenger å scrolle?".
  //
  // Deliberately not gated on stickToBottomRef, unlike the content observer above. That guard exists
  // so someone reading history is never moved by content settling underneath them — but opening the
  // keyboard is not something that happens underneath anyone, it is a deliberate "I am about to
  // type", and you type at the bottom. Every chat app on a phone behaves this way.
  //
  // Only on the way UP: closing the keyboard leaves the view where it is, because that is often
  // someone dismissing it to read.
  const prevKeyboardOverlapRef = useRef(0);
  useEffect(() => {
    const el = scrollRef.current;
    // 40px of slack so the iOS URL bar collapsing cannot be mistaken for a keyboard opening.
    const opening = keyboardOverlap > prevKeyboardOverlapRef.current + 40;
    prevKeyboardOverlapRef.current = keyboardOverlap;
    if (!el || !opening) return;
    // The padding this depends on is applied in the same commit, so scrollHeight is already correct
    // by the time an effect runs. The extra frame is for the WebView, which is still panning.
    el.scrollTop = el.scrollHeight;
    const raf = requestAnimationFrame(() => {
      el.scrollTop = el.scrollHeight;
    });
    return () => cancelAnimationFrame(raf);
  }, [keyboardOverlap]);

  // The same, for a keyboard that makes the page smaller instead of covering it.
  //
  // The Android app resizes the WebView for the keyboard, frame by frame as it slides up
  // (MainActivity.fitWebViewAboveKeyboard), so nothing is covered and keyboardOverlap stays 0 — the
  // effect above never sees the keyboard open. What happens instead is that the list's own window gets
  // shorter from the bottom while its scroll position stays put, so the composer rises and the last
  // messages slide out of sight beneath it: "går chatten opp, og går over samtalen, så det nederste
  // forsvinner" (2026-10-20).
  //
  // So the list is watched for getting shorter. On a phone with the composer focused that is the
  // keyboard, and it goes to the newest message as above. Otherwise (the window resized, a phone
  // rotated) whatever was at the bottom of the window stays there: at the newest message if that is
  // where it was, or moved up by as much as it shrank. Getting taller is left alone — the keyboard
  // closing leaves the view where it is, for the same reason as above.
  const isMobileRef = useRef(isMobile);
  useEffect(() => {
    isMobileRef.current = isMobile;
  });
  useEffect(() => {
    const el = scrollRef.current;
    if (!el) return;
    let lastHeight = el.clientHeight;
    const observer = new ResizeObserver(() => {
      const height = el.clientHeight;
      const shrunk = lastHeight - height;
      lastHeight = height;
      if (shrunk <= 0) return;
      const typing = isMobileRef.current && !!composerRef.current?.contains(document.activeElement);
      if (typing || stickToBottomRef.current) el.scrollTop = el.scrollHeight;
      else el.scrollTop += shrunk;
    });
    observer.observe(el);
    return () => observer.disconnect();
  }, [hasChannel]);

  // Has this conversation ever finished loading? Cached messages render instantly on a second
  // visit; the very first open genuinely has nothing to show yet, and the difference matters
  // because "empty" and "not loaded" look identical from `messages.length` alone.
  const hasLoaded = !!activeChannelId && loadedChannelIds.includes(activeChannelId);
  const days = useMemo(() => groupIntoDays(messages), [messages]);
  const myProfile = currentUserId ? membersById.get(currentUserId) ?? null : null;

  useEffect(() => {
    if (activeChannelId) fetchMessages(activeChannelId);
    setReplyTarget(null);
    clearAttachments();
  }, [activeChannelId, fetchMessages, clearAttachments]);

  const onRealtimeSignal = useCallback(() => {
    if (activeChannelId) fetchMessages(activeChannelId);
  }, [activeChannelId, fetchMessages]);
  const { typingUsers, notifyTyping } = useChatChannelConnection(
    activeChannelId,
    onRealtimeSignal,
    myProfile ? { id: myProfile.id, name: myProfile.name } : null
  );
  // Throttled, not one ping per keystroke — Slack/Discord-style "still actively typing" pings
  // roughly every couple seconds while composing, not a flood. Each recipient's own
  // TYPING_EXPIRY_MS (useChatChannelConnection.ts) clears the indicator if pings actually stop.
  const lastTypingPingRef = useRef(0);
  // Called by the editor for every change. Nothing here re-renders the panel except the Send button
  // switching between having something to send and not.
  const handleDraftChange = (value: string) => {
    draftRef.current = value;
    setHasDraft(!!value.trim());
    const now = Date.now();
    if (value.trim() && now - lastTypingPingRef.current > 2000) {
      lastTypingPingRef.current = now;
      notifyTyping();
    }
  };

  const handleFileInputChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files ?? []);
    e.target.value = ''; // lets picking the exact same file again re-fire onChange
    addAttachments(files);
  };

  // Drag-and-drop over the whole panel. preventDefault on dragOver is required for onDrop to ever
  // fire at all — without it the browser's default behavior (navigate to/open the dropped file)
  // wins instead. The `types.includes('Files')` check keeps this from lighting up for a dragged
  // text selection or a browser-internal drag (e.g. dragging a tab), which also fire these events.
  const handleDragEnter = (e: React.DragEvent) => {
    if (!e.dataTransfer.types.includes('Files')) return;
    e.preventDefault();
    dragCounterRef.current += 1;
    setDragActive(true);
  };
  const handleDragLeave = (e: React.DragEvent) => {
    if (!e.dataTransfer.types.includes('Files')) return;
    e.preventDefault();
    dragCounterRef.current = Math.max(0, dragCounterRef.current - 1);
    if (dragCounterRef.current === 0) setDragActive(false);
  };
  const handleDragOver = (e: React.DragEvent) => {
    if (e.dataTransfer.types.includes('Files')) e.preventDefault();
  };
  const handleDrop = (e: React.DragEvent) => {
    if (!e.dataTransfer.types.includes('Files')) return;
    e.preventDefault();
    dragCounterRef.current = 0;
    setDragActive(false);
    addAttachments(Array.from(e.dataTransfer.files ?? []));
  };

  // The image currently being marked up, if any. Held here because what comes out of the editor
  // goes into this panel's own composer.
  const [annotating, setAnnotating] = useState<PreviewFile | null>(null);

  // Sending. The message goes into the list the moment Send is pressed and the request follows
  // (store postMessage) — it used to appear, and the text box to empty, only when the server had
  // answered: "sender den meldingen etter en delay" (2026-12-05). Text alone is handed over at once;
  // with files, the files are uploaded first (that wait is real and shows on the Send button), then
  // the same. A send that fails stays in the list marked "Not sent", with Retry and Discard.
  const handleSend = async () => {
    const trimmed = draftRef.current.trim();
    const hasFiles = attachments.items.length > 0;
    if ((!trimmed && !hasFiles) || !activeChannelId || sending || attachments.uploading) return;
    const channelId = activeChannelId;
    const quotedMessageId = replyTarget?.id;
    const author = myProfile ? { id: myProfile.id, name: myProfile.name, initials: myProfile.initials, color: myProfile.color } : null;
    const clearComposer = () => {
      setDraftText('');
      delete chatDrafts[channelId];
      setReplyTarget(null);
    };

    if (author && !hasFiles) {
      clearComposer();
      void postMessage(channelId, { body: trimmed, quotedMessageId, author });
      jumpToBottom();
      return;
    }

    setSending(true);
    try {
      const uploaded = await attachments.uploadAll();
      if (author) {
        clearComposer();
        clearAttachments();
        void postMessage(channelId, { body: trimmed, quotedMessageId, attachments: uploaded, author });
        jumpToBottom();
        return;
      }
      // No profile of my own to show the message under (the member list has not loaded): the old
      // way, wait for the server.
      const sent = await postMessage(channelId, { body: trimmed, quotedMessageId, attachments: uploaded });
      if (sent) {
        jumpToBottom();
        clearComposer();
        clearAttachments();
      } else {
        // What was uploaded is remembered, so pressing Send again does not send the files twice.
        attachments.setError('Could not send — try again');
      }
    } catch (err) {
      attachments.setError(err instanceof Error ? err.message : 'Upload failed');
    } finally {
      setSending(false);
    }
  };

  const handleDelete = (messageId: string) => {
    if (!activeChannelId) return;
    if (!window.confirm('Delete this message? This cannot be undone.')) return;
    deleteMessage(activeChannelId, messageId);
  };

  const handleToggleReaction = (messageId: string, emoji: string) => {
    if (!activeChannelId || !myProfile) return;
    toggleReaction(activeChannelId, messageId, emoji, myProfile);
  };

  // What the message rows call, as one object that never changes, so a row is not re-rendered
  // because the panel was (see MessageRun). Each entry goes through `latestRowActions`, which is
  // pointed at this render's functions after every render — the rows always reach the current
  // conversation and state without being handed new props.
  const rowActionsNow: RowActions = {
    holdStart: startMessageLongPress,
    holdMove: moveMessageLongPress,
    holdEnd: endMessageLongPress,
    annotate: setAnnotating,
    react: handleToggleReaction,
    openThread: setActiveThreadRootId,
    reply: (m) => setReplyTarget({ id: m.id, authorName: m.author?.name ?? 'Unknown', body: m.body }),
    remove: handleDelete,
    retry: (id) => {
      if (activeChannelId) void retryMessage(activeChannelId, id);
    },
    discard: (id) => {
      if (activeChannelId) discardFailedMessage(activeChannelId, id);
    },
  };
  const latestRowActions = useRef(rowActionsNow);
  useEffect(() => {
    latestRowActions.current = rowActionsNow;
  });
  const rowActions = useMemo<RowActions>(
    () => ({
      holdStart: (id) => (e) => latestRowActions.current.holdStart(id)(e),
      holdMove: (e) => latestRowActions.current.holdMove(e),
      holdEnd: () => latestRowActions.current.holdEnd(),
      annotate: (f) => latestRowActions.current.annotate(f),
      react: (id, emoji) => latestRowActions.current.react(id, emoji),
      openThread: (id) => latestRowActions.current.openThread(id),
      reply: (m) => latestRowActions.current.reply(m),
      remove: (id) => latestRowActions.current.remove(id),
      retry: (id) => latestRowActions.current.retry(id),
      discard: (id) => latestRowActions.current.discard(id),
    }),
    []
  );
  // The conversation itself. Built again only when a message, the held message, or who is in the
  // conversation changes — not when the composer grows, the keyboard moves or someone starts typing.
  const messageList = useMemo(
    () =>
      days.map((day, dayIdx) => (
        <div
          key={dayIdx}
          className="space-y-3"
          // Days above the last two are laid out and painted only when scrolled to. Opening a
          // conversation for the first time on a phone measured at frames of 90–100ms with no script
          // in them (2026-10-19) — the browser laying out and painting the whole history while the
          // conversation slid in — when what you see is its last few messages. `auto` in the
          // intrinsic size keeps each day's real height once it has been shown, so scrolling back up
          // does not jump.
          style={dayIdx < days.length - 2 ? { contentVisibility: 'auto', containIntrinsicSize: 'auto 480px' } : undefined}
        >
          {/* A left-aligned label over a full-width hairline, matching the reference the user
              pointed at. The previous centred pill floated in the middle of the column and read
              as a chip rather than as a break in the conversation — a rule that spans the whole
              width is what actually divides one day from the next. */}
          <div className="pt-1">
            <div className="text-[11px] md:text-[10px] font-medium text-neutral-500 mb-1.5">{day.label}</div>
            <div className="h-px bg-neutral-800" />
          </div>
          {day.runs.map((run) => (
            <MessageRun
              key={run.messages[0].id}
              messages={run.messages}
              heldId={heldMessageId && run.messages.some((m) => m.id === heldMessageId) ? heldMessageId : null}
              currentUserId={currentUserId}
              members={membersById}
              actions={rowActions}
            />
          ))}
        </div>
      )),
    [days, heldMessageId, currentUserId, membersById, rowActions]
  );

  const sendDisabled = (!hasDraft && attachments.items.length === 0) || sending || attachments.uploading;

  if (!activeChannelId) {
    // Mobile with nothing picked never actually reaches this branch any more — app/page.tsx
    // renders ChatSidebar inline instead of this component at all in that state (see its own
    // comment). Desktop can still land here (the sidebar is its own always-visible <aside>, so
    // "nothing picked yet" is a real, ordinary state there).
    return (
      <div className="flex h-full flex-col items-center justify-center gap-3 text-[12px] text-neutral-500">
        <span>{isMobile ? 'Pick a channel or DM to get started.' : 'Pick a channel from the sidebar, or create a new one.'}</span>
      </div>
    );
  }

  return (
    <div
      // pb-[env(safe-area-inset-bottom)]: an open conversation is now a genuine full-screen mobile
      // destination (the floating bottom nav hides entirely while one's open — see app/page.tsx's
      // MobileBottomNav mount), so this composer is the literal last thing on screen and needs its
      // own safe-area clearance instead of borrowing the nav's. Resolves to 0 wherever there's no
      // inset (desktop, non-notched devices), so it's harmless to always apply.
      // min-w-0: this is a flex child, and a flex item defaults to min-width:auto — it refuses to
      // shrink below its own content, so anything unexpectedly wide inside (a long unbroken link,
      // a wide code block, an attachment) can push the whole column past the viewport instead of
      // being constrained by it. That widens the composer along with everything else, which is the
      // leading suspect behind "må scrolle til siden på ios for å trykke send" — the Send button
      // isn't mispositioned, the entire panel is simply wider than the screen. Same class of bug
      // as the desktop sidebar's missing min-h-0, one axis over.
      className={`relative flex flex-col h-full min-w-0 ${isMobile ? '' : 'pb-[env(safe-area-inset-bottom)]'}`}
      onDragEnter={handleDragEnter}
      onDragLeave={handleDragLeave}
      onDragOver={handleDragOver}
      onDrop={handleDrop}
    >
      {dragActive && (
        <div className="absolute inset-0 z-10 flex items-center justify-center bg-scrim/85 border-2 border-dashed border-blue-500 rounded-xl pointer-events-none">
          <div className="flex flex-col items-center gap-2 text-blue-400">
            <UploadCloud className="w-8 h-8" />
            <span className="text-sm font-medium">Drop to attach</span>
          </div>
        </div>
      )}
      {/* overflow-x-hidden alongside the existing overflow-y-auto: safe to add here specifically
          because this element already establishes a scroll container on one axis (CSS forces the
          other to auto anyway once either is non-visible), so it can't introduce a surprise second
          scrollbar the way it would on the panel root. Stops the message list from being
          sideways-scrollable at all — which on iOS is not just cosmetic: a horizontal drag near the
          screen edge gets interpreted as the browser's back gesture, which pops history and closes
          the conversation. That is very likely the same report as "når jeg scroller havner jeg
          ut". Genuinely wide content keeps its own escape hatch — code blocks carry their own
          overflow-x-auto (lib/chatFormat.tsx), so they scroll within themselves rather than
          widening the page. */}
      {/* Two elements, not one: the outer is the scroll viewport, the inner is the content whose
          height the ResizeObserver above watches. A ResizeObserver reports the box it observes, so
          watching the scroll container itself would only report the window changing size — never
          the messages inside it growing, which is the thing that matters here. The padding and
          spacing live on the inner one so they count as part of that measured height. */}
      <div
        ref={scrollRef}
        onScroll={handleMessagesScroll}
        // overscroll-contain: without it, scrolling past the top or bottom of the messages chains
        // the scroll to the page behind, and on a phone that drags the whole conversation — composer
        // included — out of view. The composer is anchored to the panel, not to the list, so it
        // cannot scroll away on its own; what moves is everything at once. Reported as the composer
        // disappearing when scrolling up.
        className={`${isMobile ? 'absolute inset-0' : 'flex-1'} overflow-y-auto overflow-x-hidden overscroll-contain`}
        onClick={() => setHeldMessageId(null)}
      >
      <div
        ref={contentRef}
        // max-w-3xl on desktop. The conversation ran the full width of a wide monitor, which does
        // two things badly: a line of chat becomes a line of prose nobody wants to read, and the
        // hover actions — pinned to the right of each row — end up a hand's width away from the
        // message they belong to. Reported as the second of those. Capping the column fixes both at
        // once, and is what every chat client does for the same reason.
        className={`pt-3 space-y-4 md:max-w-3xl ${
          // px-1 left the avatars almost against the screen edge — 4px here plus each row's own
          // px-2. Reported on iPhone, where the rounded display makes the last few pixels of the
          // left edge unusable in a way a flat screenshot does not show.
          isMobile ? 'px-3' : 'px-1'
        } ${isMobile ? '' : 'pb-3'}`}
        // Clears the composer AND the keyboard. Padding on the CONTENT, not the viewport: the
        // ResizeObserver above measures this element, and a scroll container whose content stops
        // short of its own bottom cannot scroll the last message out from under the bar.
        //
        // The composer's own bottom offset is keyboardOverlap (see its style below) and its own
        // padding already carries the safe-area inset, so its measured height plus that offset is
        // exactly the band it occupies. 8px on top of it so the last line is clear of the bar rather
        // than touching it.
        style={isMobile ? { paddingBottom: composerHeight + keyboardOverlap + 8 } : undefined}
      >
        {/* Only once we actually know. Previously this rendered during the first load of every
            conversation, telling the user it was empty before the messages had arrived — which is
            most of what "det tar litt tid før chatten vises" was describing: not the wait itself,
            but the app asserting something false while waiting. */}
        {messages.length === 0 && hasLoaded && (
          <p className="text-[11px] text-neutral-500 px-2">
            No messages yet {isDM ? `with ${activeChannelLabel}` : `in #${activeChannelLabel}`} — say hello.
          </p>
        )}
        {messageList}
      </div>
      </div>

      {annotating && (
        <ImageAnnotator
          src={annotating.url}
          fileName={annotating.fileName}
          onCancel={() => setAnnotating(null)}
          onSave={(file) => {
            // Into the composer, not straight out as a message. The marked-up copy is a new
            // attachment like any other, so the text box, the reply quote and Send all behave the
            // way they already do — and "med kommentar om man ønsker" is simply typing before
            // pressing Send, with no second idea of what a message is.
            attachments.add([file]);
            setAnnotating(null);
          }}
        />
      )}

      {/* The composer, and on mobile it FLOATS over the conversation rather than sitting below it.
          
          Two complaints, one cause: the panel was a column of [messages | composer], so the message
          list ended exactly where the composer began and the last line was cropped against it —
          "de flatene på topp og bunn kropper vekk teksten... ser ut som så mye areal som ikke er
          brukt". Making the list full height and letting it run underneath gives that area back,
          and text passing behind a translucent bar reads as depth rather than as a missing strip.
          
          The gradient above the blur matters as much as the blur: text sliding under a hard edge
          looks clipped no matter how transparent the bar is, while text fading into one reads as
          continuing. Desktop keeps the plain column — it has the room, and a floating bar over a
          wide panel is just a bar with a gap behind it. */}
      {newBelow > 0 && (
        <button
          onClick={jumpToBottom}
          className="absolute left-1/2 -translate-x-1/2 z-20 flex items-center gap-1.5 rounded-full bg-blue-600 hover:bg-blue-500 text-white text-[12px] font-medium px-3 py-1.5 shadow-lg cursor-pointer"
          style={{ bottom: composerHeight + (isMobile ? keyboardOverlap : 0) + 12 }}
        >
          <ArrowDown className="w-3.5 h-3.5" />
          {newBelow === 1 ? '1 ny melding' : `${newBelow} nye meldinger`}
        </button>
      )}
      <div
        ref={composerRef}
        className={
          isMobile
            ? `absolute inset-x-0 z-10 px-3 pt-6 bg-gradient-to-t from-neutral-950 via-neutral-950/95 to-transparent ${
                keyboardOpen ? 'pb-2' : 'pb-[calc(env(safe-area-inset-bottom)+10px)]'
              }`
            : undefined
        }
        // bottom is the measured keyboard overlap, so the composer sits just above the keyboard
        // rather than underneath it. 0 when the viewport resizes instead of being covered.
        style={isMobile ? { bottom: keyboardOverlap } : undefined}
      >
      {typingUsers.length > 0 && (
        <div className="px-1 pt-1 text-[11px] text-neutral-500 italic truncate">
          {typingUsers.length === 1
            ? `${typingUsers[0].name} is typing…`
            : typingUsers.length === 2
              ? `${typingUsers[0].name} and ${typingUsers[1].name} are typing…`
              : `${typingUsers.length} people are typing…`}
        </div>
      )}

      {replyTarget && (
        <div className="flex items-center gap-2 mt-2 px-2.5 py-1.5 rounded-t-xl border border-b-0 border-neutral-800 bg-neutral-900/80">
          <Reply className="w-3 h-3 shrink-0 text-neutral-500" />
          <span className="min-w-0 flex-1 truncate text-[11px] text-neutral-400">
            Replying to <span className="text-neutral-300 font-medium">{replyTarget.authorName}</span> — {replyTarget.body}
          </span>
          <button onClick={() => setReplyTarget(null)} title="Cancel reply" className="shrink-0 text-neutral-500 hover:text-neutral-200 cursor-pointer">
            <X className="w-3 h-3" />
          </button>
        </div>
      )}
      <PendingAttachmentsBar
        items={attachments.items}
        onRemove={attachments.remove}
        busy={attachments.uploading}
        className={`px-2.5 py-2 border border-b-0 border-neutral-800 bg-neutral-900/80 ${replyTarget ? '' : 'rounded-t-xl mt-2'}`}
      />
      {attachments.error && <p className="text-[11px] text-red-400 mt-2 px-1">{attachments.error}</p>}
      <div
        className={`flex items-end gap-2 border border-neutral-800 bg-neutral-900/80 focus-within:border-blue-500/60 transition ${
          isMobile ? 'px-3 py-2.5 backdrop-blur-sm' : 'px-2.5 py-2'
        } ${
          replyTarget || attachments.items.length > 0
            ? isMobile
              ? 'rounded-b-[26px]'
              : 'rounded-b-xl'
            : isMobile
              // Matched to the phone's own corner radius rather than to the app's smaller controls —
              // it is the last element before the screen edge, and a tighter corner there reads as a
              // box sitting on the screen instead of part of it.
              ? 'rounded-[26px]'
              : 'rounded-xl mt-2'
        }`}
      >
        <input ref={fileInputRef} type="file" multiple onChange={handleFileInputChange} className="hidden" />
        {!isMobile && (
          <div className="relative shrink-0">
            {emojiOpen && (
              <EmojiPicker
                triggerRef={emojiButtonRef}
                onClose={() => setEmojiOpen(false)}
                onPick={(emoji) => {
                  // Through the editor when it is mounted, so the emoji lands at the caret. The
                  // append is the fallback for the frame before the editor exists, which is the only
                  // case where the end of the message is the right answer anyway.
                  if (insertIntoComposer.current) insertIntoComposer.current(emoji);
                  else setDraftText(draftRef.current + emoji);
                }}
              />
            )}
            <button
              ref={emojiButtonRef}
              onClick={() => setEmojiOpen((v) => !v)}
              title="Emoji"
              className={`w-7 h-7 rounded-lg flex items-center justify-center hover:bg-neutral-800/60 cursor-pointer transition ${
                emojiOpen ? 'text-blue-400 bg-neutral-800/60' : 'text-neutral-500 hover:text-blue-400'
              }`}
            >
              <Smile className="w-4 h-4" />
            </button>
          </div>
        )}
        <button
          onClick={() => fileInputRef.current?.click()}
          title="Attach files or images"
          className="shrink-0 w-7 h-7 rounded-lg flex items-center justify-center text-neutral-500 hover:text-blue-400 hover:bg-neutral-800/60 cursor-pointer transition"
        >
          <Paperclip className="w-4 h-4" />
        </button>
        {/* MentionTextarea, not a bare textarea: it forwards every prop through and only intercepts
            keys while its own dropdown is open, so Enter-to-send below is untouched the rest of the
            time. workspaceId scopes what can be mentioned — in a channel that is its workspace; in a
            DM it is the workspace the two people share, resolved by the caller. */}
        {/* A real editor, so a picked mention is a chip while you type rather than its raw
            `@[Label](task:uuid)` token. What it stores is unchanged — see lib/collab/chatDoc.ts for
            why the wire format stayed plain text. */}
        <ChatComposerInput
          value={composerSeed.text}
          resetToken={composerSeed.n}
          focusRef={focusComposer}
          onChange={handleDraftChange}
          onSubmit={handleSend}
          placeholder={activeChannel ? `Message ${isDM ? activeChannelLabel : `#${activeChannel.name}`}` : 'Message...'}
          // A getter, not the value: this editor is created once and the conversation changes under
          // it, so a captured id would scope every later mention to the first DM you opened.
          getWorkspaceId={() => mentionScope.workspaceId}
          getGroupMentions={() => mentionScope.groups}
          maxHeight={COMPOSER_MAX_HEIGHT_PX}
          insertRef={insertIntoComposer}
          onPasteFiles={addAttachments}
        />
        {/* Pressing Send must not take the caret out of the composer: on a phone that closes the
            keyboard, and it then has to come back up for the next message — "når jeg tar og sender,
            så går liksom tastaturet ned" (2026-12-05). A press moves focus to what was pressed
            unless its pointerdown/mousedown is cancelled, so both are; the click still arrives.
            aria-disabled rather than disabled for the same reason: a press on a disabled button
            takes focus away from the composer and gives it to nothing. */}
        <button
          onPointerDown={(e) => e.preventDefault()}
          onMouseDown={(e) => e.preventDefault()}
          onClick={() => {
            // Whether the keyboard was up is read before anything changes, and put back if sending
            // lost it anyway.
            const typing = !!composerRef.current?.contains(document.activeElement);
            void handleSend();
            if (typing && !composerRef.current?.contains(document.activeElement)) focusComposer.current?.();
          }}
          aria-disabled={sendDisabled}
          title="Send"
          className={`shrink-0 w-7 h-7 rounded-lg flex items-center justify-center bg-blue-600 text-white transition ${
            sendDisabled ? 'opacity-30 cursor-not-allowed' : 'hover:bg-blue-500 cursor-pointer'
          }`}
        >
          <Send className="w-3.5 h-3.5" />
        </button>
      </div>
    </div>
      </div>
  );
}

// Rendered below a message's body whenever it carries attachments, in the order they were attached.
// An image renders as a capped thumbnail that opens in the app's own preview (it was a new browser
// tab, which in the Android app is a different browser altogether), stepping through the message's
// other images from there; a non-image
// "file" renders as a small card (icon, filename, size) that downloads on click instead. Several
// images in one message get smaller tiles, so two sit side by side on a phone rather than each
// taking a screen's width of scrolling.
export function AttachmentGrid({
  attachments,
  onAnnotate,
}: {
  attachments: ChatAttachment[];
  // Threaded down from the panel rather than handled here: marking up an image ends in the
  // composer, and a message's attachment row knows nothing about the composer.
  onAnnotate?: (file: PreviewFile) => void;
}) {
  // Which of this message's images is open, by its place among them.
  const [openImage, setOpenImage] = useState<number | null>(null);
  if (attachments.length === 0) return null;
  const images = attachments.filter((a) => a.kind !== 'file');
  const severalImages = images.length > 1;
  return (
    <div className="flex flex-wrap gap-1.5 mt-1">
      {openImage !== null && (
        <AttachmentLightbox
          files={images.map((a) => ({ url: a.url, fileName: a.fileName, kind: 'image', byteSize: a.byteSize }))}
          index={openImage}
          onIndex={setOpenImage}
          onClose={() => setOpenImage(null)}
          onAnnotate={onAnnotate}
        />
      )}
      {attachments.map((a) =>
        a.kind === 'file' ? (
          <a
            key={a.id}
            href={a.url}
            download={a.fileName ?? undefined}
            className="flex items-center gap-2 px-2.5 py-2 rounded-lg border border-neutral-800 bg-neutral-900/60 hover:border-neutral-700 transition max-w-[240px]"
          >
            <span className="w-8 h-8 rounded bg-neutral-800 shrink-0 flex items-center justify-center text-neutral-400">
              <FileText className="w-4 h-4" />
            </span>
            <span className="min-w-0 flex-1">
              <span className="block text-[12px] text-neutral-200 truncate">{a.fileName ?? 'File'}</span>
              {a.byteSize != null && <span className="block text-[10px] text-neutral-500">{formatBytes(a.byteSize)}</span>}
            </span>
            <Download className="w-3.5 h-3.5 text-neutral-500 shrink-0" />
          </a>
        ) : (
          // Still a link, so Ctrl/Cmd-click, middle-click and "copy link address" keep working; a
          // plain click or tap opens it here instead.
          <a
            key={a.id}
            href={a.url}
            title={a.fileName ?? undefined}
            onClick={(e) => {
              if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button !== 0) return;
              e.preventDefault();
              // Out of the composer: with the caret still there, the arrow keys would move it and
              // Enter would send the draft from behind the preview.
              if (document.activeElement instanceof HTMLElement) document.activeElement.blur();
              setOpenImage(images.indexOf(a));
            }}
          >
            {/* Decoded off the main thread, and only fetched near the screen. */}
            <img src={a.url} alt={a.fileName ?? ''} loading="lazy" decoding="async" className={`rounded-lg border border-neutral-800 object-cover ${severalImages ? 'w-[150px] h-[150px]' : 'max-w-[240px] max-h-[240px]'}`} />
          </a>
        )
      )}
    </div>
  );
}

// Rendered below a message's body/attachments whenever it carries reactions — server sends flat
// (user, emoji) rows, grouped here by emoji for the pill display (same "server sends raw rows,
// client shapes them" split the day/run grouping above uses for messages themselves). A pill
// shows a highlighted border when the caller is one of the reactors; clicking any pill toggles
// the caller's own reaction with that emoji (adds if absent, removes if present — same click
// re-toggles either direction, no separate remove affordance needed).
export function ReactionBar({
  reactions,
  currentUserId,
  onToggle,
}: {
  reactions: ChatReaction[];
  currentUserId: string | null;
  onToggle: (emoji: string) => void;
}) {
  if (reactions.length === 0) return null;
  const groups = new Map<string, ChatReaction[]>();
  for (const r of reactions) {
    const list = groups.get(r.emoji) ?? [];
    list.push(r);
    groups.set(r.emoji, list);
  }
  return (
    <div className="flex flex-wrap gap-1 mt-1">
      {[...groups.entries()].map(([emoji, group]) => {
        const mine = group.some((r) => r.userId === currentUserId);
        return (
          <button
            key={emoji}
            onClick={() => onToggle(emoji)}
            title={group.map((r) => r.user.name).join(', ')}
            className={`text-[11px] px-1.5 py-0.5 rounded-full border flex items-center gap-1 cursor-pointer transition ${
              mine ? 'bg-blue-500/20 border-blue-500/60 text-blue-300' : 'bg-neutral-900 border-neutral-800 text-neutral-400 hover:border-neutral-700'
            }`}
          >
            <span>{emoji}</span>
            <span>{group.length}</span>
          </button>
        );
      })}
    </div>
  );
}

// Rendered above a message's own body whenever it carries a quote snapshot — deliberately reads
// only quotedBodySnapshot/the resolved author name, never the live quotedMessageId lookup, so it
// keeps showing what was actually quoted even after the original message is hard-deleted
// (quotedMessageId itself goes null then, via onDelete: SetNull; the snapshot columns don't).
export function QuotedPreview({ authorName, body }: { authorName: string; body: string }) {
  return (
    <div className="mb-0.5 pl-2 border-l-2 border-neutral-700 text-[12px] md:text-[11px] text-neutral-500 truncate">
      <span className="font-medium text-neutral-400">{authorName}</span> {body}
    </div>
  );
}

// Hover-reveal action icons, absolutely positioned over the top-right of a message row (both the
// "first in run" and "rest of run" row shapes use this identically). Delete only shows for the
// caller's own messages — the DELETE route itself also enforces this server-side. "Reply" here is
// the inline quote-reply (Phase 4); "Reply in thread" (Phase 5) is a separate, orthogonal action —
// a message can be both a thread reply and a quote-reply at once, per the roadmap's own "done
// when" bar, so these two intentionally aren't merged into one button.
export function MessageActions({
  isOwn,
  onReply,
  onDelete,
  onOpenThread,
  onReact,
  forceVisible,
}: {
  isOwn: boolean;
  onReply: () => void;
  onDelete: () => void;
  // Omitted inside ChatThreadPanel itself — a thread reply can't start a *second*-level thread,
  // the schema has no concept of nesting one.
  onOpenThread?: () => void;
  // Optional — omitted when the caller couldn't resolve its own member profile (see ChatPanel's
  // myProfile), which shouldn't happen in practice but degrades to "no react button" rather than
  // a broken click instead of crashing.
  onReact?: (emoji: string) => void;
  // Mobile has no :hover at all — the caller (ChatPanel/ChatThreadPanel) tracks which message is
  // currently "held" via long-press and passes true for that one message only, standing in for
  // the group-hover CSS that never triggers on touch.
  forceVisible?: boolean;
}) {
  const [pickerOpen, setPickerOpen] = useState(false);
  const isMobile = useIsMobile();
  // ~20px targets (p-1 around a 12px icon) are fine under a mouse and far below any touch
  // guideline — and this row only ever appears on touch after a deliberate long press, so the one
  // moment it is on screen is the moment it is hardest to hit. 40px targets with 18px icons on
  // mobile; the desktop hover row is untouched.
  const btn = isMobile
    ? 'w-10 h-10 rounded-xl flex items-center justify-center text-neutral-400 active:bg-neutral-800 cursor-pointer'
    : 'p-1 rounded text-neutral-500 hover:text-blue-400 hover:bg-neutral-800 cursor-pointer';
  const icon = isMobile ? 'w-[18px] h-[18px]' : 'w-3 h-3';
  return (
    <div
      onClick={(e) => e.stopPropagation()}
      className={`absolute items-center bg-neutral-900 border border-neutral-800 shadow-sm ${
        isMobile ? 'right-2 top-1 gap-1 rounded-2xl px-1 py-1' : 'right-1 top-1 gap-0.5 rounded px-0.5 py-0.5'
      } ${forceVisible ? 'flex' : 'hidden group-hover:flex'}`}
    >
      {onReact && (
        <FloatingPopover
          open={pickerOpen}
          onClose={() => setPickerOpen(false)}
          align="right"
          panelClassName="bg-neutral-900 border border-neutral-800 rounded-xl shadow-xl p-1 flex gap-0.5"
          anchor={
            <button onClick={() => setPickerOpen((o) => !o)} title="Add reaction" className={btn}>
              <SmilePlus className={icon} />
            </button>
          }
        >
          {QUICK_REACTIONS.map((emoji) => (
            <button
              key={emoji}
              onClick={() => {
                onReact(emoji);
                setPickerOpen(false);
              }}
              className={`rounded flex items-center justify-center hover:bg-neutral-800 cursor-pointer ${
                isMobile ? 'w-11 h-11 text-2xl' : 'w-7 h-7 text-base'
              }`}
            >
              {emoji}
            </button>
          ))}
        </FloatingPopover>
      )}
      {onOpenThread && (
        <button onClick={onOpenThread} title="Reply in thread" className={btn}>
          <MessagesSquare className={icon} />
        </button>
      )}
      <button onClick={onReply} title="Quote reply" className={btn}>
        <Reply className={icon} />
      </button>
      {isOwn && (
        <button onClick={onDelete} title="Delete" className={`${btn} ${isMobile ? 'text-red-400' : 'hover:text-red-400'}`}>
          <Trash2 className={icon} />
        </button>
      )}
    </div>
  );
}
