import { create } from 'zustand';
import { useHistoryStore } from './useHistoryStore';

export type ChatDMMember = { id: string; name: string; initials: string; color: string };

export type ChatChannel = {
  id: string;
  // Nullable — non-null only for type: 'channel'. dm/group_dm rows can span people who share no
  // Workspace at all (Connections), so they're never tied to one.
  workspaceId: string | null;
  type: string;
  name: string | null;
  topic: string | null;
  taskId: string | null;
  spaceId: string | null;
  isPrivate: boolean;
  accessJson: string;
  createdById: string | null;
  // Denormalized recency — bumped server-side on every new top-level message or thread reply,
  // used to sort the flat `dms` list newest-activity-first (see fetchDMs/postMessage below).
  lastMessageAt: string;
  createdAt: string;
  // Present on every row now (channels included, via GET/POST /api/workspaces/[id]/channels'
  // `include`) — a DM has no meaningful `name` of its own (name: null always), it's rendered
  // client-side from whichever *other* members are in this list, per viewer, same as Slack/Discord.
  members?: { userId: string; user: ChatDMMember }[];
  // Only present on GET /api/workspaces/[id]/channels and GET /api/dms's own responses (Phase 8,
  // unread badges) — POST create-channel/create-DM responses don't compute it (a freshly created
  // channel has nothing unread yet), so those call sites set it to 0 locally instead.
  unreadCount?: number;
  // Caller's own mute state (backlog #6) — same "only present on the GET list responses" caveat
  // as unreadCount above (a freshly created channel/DM is never muted, so create responses default
  // it to false locally instead of expecting the server to compute it).
  muted?: boolean;
};

export type Connection = ChatDMMember & { source: 'connection' | 'workspace' };
export type ConnectionSearchResult = ChatDMMember & { username: string | null; status: 'connected' | 'requested-by-me' | 'requested-by-them' | 'none' };
export type ConnectionInvite = { id: string; createdAt: string };
export type ConnectionRequest = { id: string; createdAt: string; user: ChatDMMember };

export type ChatAttachment = { id: string; url: string; kind: string; fileName: string | null; byteSize: number | null };
export type ChatReaction = { id: string; emoji: string; userId: string; user: ChatDMMember };

export type ChatMessage = {
  id: string;
  channelId: string;
  authorId: string | null;
  author: { id: string; name: string; initials: string; color: string } | null;
  body: string;
  createdAt: string;
  // Quote-reply (Phase 4). quotedMessageId goes null the moment the original is hard-deleted
  // (onDelete: SetNull) — the two snapshot fields are plain columns, untouched by that relation,
  // so a reply keeps showing what was actually quoted even after the original is gone. Render
  // from the snapshot always, never by re-looking-up quotedMessageId in the live message list.
  quotedMessageId: string | null;
  quotedBodySnapshot: string | null;
  quotedAuthorId: string | null;
  // Threads (Phase 5). threadRootId is set only on a reply, never on the root itself — the main
  // feed (GET /api/channels/[id]/messages) only ever returns threadRootId: null rows, so replies
  // never leak into it structurally, not just by UI convention. threadReplyCount lives on the
  // root and is denormalized (kept in sync server-side on every thread reply create/delete)
  // specifically so the "N replies" affordance never needs its own COUNT(*) per rendered message.
  threadRootId: string | null;
  threadReplyCount: number;
  // Media (Phase 6). One image per message in v1 (matches the composer's own single-pending-image
  // UI), but plural/array since the schema itself is a genuine one-to-many relation.
  attachments: ChatAttachment[];
  // Reactions (Phase 7). Flat list of individual (user, emoji) rows, not pre-grouped — grouping by
  // emoji for the pill display happens client-side (see ChatPanel.tsx's groupReactions), same
  // "server sends raw rows, client shapes them for display" split the day/run grouping above
  // already uses for messages themselves.
  reactions: ChatReaction[];
  // Client-only, never from the server. `_pending`: shown the moment Send is pressed, before the
  // server has it. `_failed`: the server refused it or could not be reached — it stays in the list
  // with Retry and Discard rather than vanishing (see postMessage).
  _pending?: boolean;
  _failed?: boolean;
};

// What postMessage/postThreadReply accept for each pending image or file — already-uploaded (POST
// /api/uploads/image?context=chat happens in the composer, before this is ever called), so this
// is just the resulting url/fileName/byteSize to attach server-side. A message takes several.
export type PendingChatAttachment = { url: string; fileName?: string; byteSize?: number; kind?: 'image' | 'file' };

interface ChatStore {
  channelsByWorkspace: Record<string, ChatChannel[]>;
  // Flat, not workspace-keyed — a DM/group-DM never belongs to one Workspace (Connections work).
  // Sorted newest-activity-first by the server (GET /api/dms orders by lastMessageAt desc);
  // postMessage/postThreadReply re-sort client-side after an optimistic patch so the list reorders
  // immediately without waiting on a refetch.
  dms: ChatChannel[];
  connections: Connection[];
  connectionInvite: ConnectionInvite | null;
  // Pending connection requests, both directions — see app/api/connections/requests/route.ts.
  // incoming: someone opened my link, waiting on me. outgoing: I opened someone else's, waiting
  // on them. `user` on each row is always the *other* person, never the caller.
  connectionRequestsIncoming: ConnectionRequest[];
  connectionRequestsOutgoing: ConnectionRequest[];
  messagesByChannel: Record<string, ChatMessage[]>;
  threadsByRootId: Record<string, ChatMessage[]>;
  // Shared between the channel-picker sidebar and the message-feed panel, which are now two
  // separate components (sidebar swaps in for the Space/List tree while activeView === 'chat') —
  // lives here rather than as local component state so both stay in sync without prop drilling
  // through app/page.tsx.
  activeChannelId: string | null;
  setActiveChannelId: (id: string | null) => void;
  // Which thread's side panel (if any) is open — a message's own id doubles as the thread id,
  // there's no separate Thread model. Cleared whenever the active channel changes (a thread
  // panel open for a channel you've navigated away from doesn't make sense to leave hanging).
  activeThreadRootId: string | null;
  setActiveThreadRootId: (id: string | null) => void;
  // Which of the Direct Messages Me-zone destination's two sub-views is showing — Chats (DM/group
  // Which half of the unified Chat sidebar (components/ChatSidebar.tsx) is showing — Channels or
  // Direct Messages sit in one sidebar now, not two separate top-level destinations (see
  // PLANNING.md's 2026-08-25 Chat/Connections unification). Lives in the store, not local
  // component state, for the same reason activeChannelId does: ManageableAvatar's "Send DM"
  // (app/page.tsx's handleStartDMFromOffice) needs to switch this from outside the sidebar itself.
  activeChatSidebarTab: 'channels' | 'dms';
  setActiveChatSidebarTab: (tab: 'channels' | 'dms') => void;
  fetchChannels: (workspaceId: string) => Promise<void>;
  createChannel: (
    workspaceId: string,
    opts: { name: string; topic?: string; isPrivate?: boolean; accessEntries?: { type: 'user' | 'role'; id: string }[]; taskId?: string; spaceId?: string }
  ) => Promise<ChatChannel | null>;
  renameChannel: (workspaceId: string, channelId: string, name: string) => Promise<void>;
  // Works for both a real channel (patches channelsByWorkspace) and a DM/group (patches the flat
  // dms list) — same shared-route shape as ensureChannelAccess itself, one PATCH regardless of
  // which kind of ChatChannel this id resolves to server-side.
  toggleChannelMute: (channelId: string, muted: boolean) => Promise<void>;
  fetchDMs: () => Promise<void>;
  // Find-or-create — one other person reopens the same 1:1 conversation every time (server-side
  // dmKey dedupe); two or more always makes a genuinely new group, never deduped.
  createOrOpenDM: (memberIds: string[]) => Promise<ChatChannel | null>;
  fetchConnections: () => Promise<void>;
  fetchConnectionInvite: () => Promise<void>;
  regenerateConnectionInvite: () => Promise<void>;
  fetchConnectionRequests: () => Promise<void>;
  // Accept refetches connections (a new one just landed) + requests (mine own list shrank) rather
  // than optimistically patching three separate pieces of local state for one action — this isn't
  // a hot-path/high-frequency action like a reaction toggle, a plain re-fetch pair is simpler and
  // correct by construction.
  acceptConnectionRequest: (id: string) => Promise<void>;
  declineConnectionRequest: (id: string) => Promise<void>;
  // Removes an established Connection (app/api/connections/[userId]/route.ts DELETE) — only ever
  // meaningful for a `source: 'connection'` entry; a `source: 'workspace'` one has no underlying
  // Connection row to delete at all (see getConnectedUserIds), so the UI should only ever offer
  // this for the former. Sharing a workspace still counts as connected either way — this can't
  // "un-coworker" two people, only remove an *explicit* connection between them.
  removeConnection: (userId: string) => Promise<void>;
  // Exact lookup by username *or* email (app/api/connections/lookup/route.ts) — replaced the old
  // free-text name search across every user, which the user later flagged as a real privacy
  // problem ("random people cannot search you"). Returns 0 or 1 results, never a browsable list;
  // the personal connect-link (fetchConnectionInvite/regenerateConnectionInvite above) remains the
  // other way in. Not cached in store state (a transient lookup-box result), just returned to the
  // caller.
  lookupUser: (query: string) => Promise<ConnectionSearchResult[]>;
  sendConnectionRequestTo: (userId: string) => Promise<{ status: string } | null>;
  // `peek` loads a conversation's messages without marking it read — for prefetching only. Reading
  // is a thing a person does, not a thing a cache warmer does.
  fetchMessages: (channelId: string, opts?: { peek?: boolean }) => Promise<void>;
  // Which channels have completed at least one message fetch. Without this, an unopened channel and
  // an genuinely empty one are indistinguishable — both are `messagesByChannel[id] === undefined` —
  // so ChatPanel confidently rendered "No messages yet, say hello" during the first load of every
  // conversation, asserting something it could not yet know. Reported as chat taking a moment to
  // appear; the wait is real, but claiming the conversation is empty while waiting is the part that
  // actually looked broken.
  loadedChannelIds: string[];
  // With `author` (the sender's own profile) the message is put in the list at once, marked
  // `_pending`, and the request follows — what ChatPanel does. Without it (redo) it appears when the
  // server answers, as before.
  postMessage: (
    channelId: string,
    opts: { id?: string; body: string; quotedMessageId?: string; attachments?: PendingChatAttachment[]; author?: ChatMessage['author'] }
  ) => Promise<ChatMessage | null>;
  // A message that failed to send: try again, or take it out of the list.
  retryMessage: (channelId: string, messageId: string) => Promise<void>;
  discardFailedMessage: (channelId: string, messageId: string) => void;
  // Hard delete (v1 decision, no soft-delete/Trash for individual messages) — mirrors
  // deleteDocComment's own shape: no history push of its own, it's purely the undo *target*
  // postMessage's own history entry calls. A direct user-initiated delete isn't itself
  // Ctrl+Z-able, same as deleting a Doc comment isn't. `threadRootId` is only needed when
  // deleting a *reply* (the caller already knows this, since it's rendering that thread) — lets
  // the optimistic update also pull the reply out of threadsByRootId and decrement the cached
  // root's threadReplyCount without waiting on the DELETE response first.
  deleteMessage: (channelId: string, messageId: string, threadRootId?: string) => Promise<void>;
  fetchThread: (rootId: string) => Promise<void>;
  postThreadReply: (
    rootId: string,
    channelId: string,
    opts: { id?: string; body: string; quotedMessageId?: string; attachments?: PendingChatAttachment[] }
  ) => Promise<ChatMessage | null>;
  // Immediate optimistic local patch + fire-and-forget POST, no history push — mirrors
  // resolveDocComment's own shape (low-stakes, instantly reversible by clicking again, not the
  // kind of action this app tracks in undo/redo). `currentUser` is the caller's own resolved
  // profile (from the active channel's own `.members`, same source every author-name lookup
  // already uses) — needed to render the optimistic reaction immediately, before the server
  // response (which carries the real row id) comes back. `threadRootId` only needed when
  // reacting to a thread reply, same convention as deleteMessage's own optional third param.
  toggleReaction: (channelId: string, messageId: string, emoji: string, currentUser: ChatDMMember, threadRootId?: string) => Promise<void>;
}

// Bumps a channel's lastMessageAt in the flat `dms` list and re-sorts newest-first — shared by
// postMessage/postThreadReply's optimistic patches. Harmless no-op when channelId isn't a
// currently-loaded DM/group (e.g. a real channel), same "harmless no-op" convention deleteMessage
// already uses for threadRootId.
function bumpDmRecency(dms: ChatChannel[], channelId: string, at: string): ChatChannel[] {
  if (!dms.some((d) => d.id === channelId)) return dms;
  return [...dms]
    .map((d) => (d.id === channelId ? { ...d, lastMessageAt: at } : d))
    .sort((a, b) => +new Date(b.lastMessageAt) - +new Date(a.lastMessageAt));
}

// Opening a channel (fetchMessages) is also the mark-as-read trigger server-side — zero the badge
// locally right away instead of waiting for the next poll to pick up the server's own update.
// The same array back when there is nothing to zero: every fetch of an open conversation runs this,
// and a new array each time re-rendered everything that lists conversations (the page itself among
// them) once per message sent or received.
function zeroUnread(channels: ChatChannel[], channelId: string): ChatChannel[] {
  if (!channels.some((c) => c.id === channelId && c.unreadCount)) return channels;
  return channels.map((c) => (c.id === channelId ? { ...c, unreadCount: 0 } : c));
}

// ---- Sending, made to feel immediate (2026-12-05) -------------------------------------------------
// "når jeg tar og sender, så går liksom tastaturet ned. Og så sender den meldingen etter en delay …
// alt føles veldig hakkete" (Android app, a DM). The message used to appear only when the server had
// answered, and every fetch replaced every message object, so the whole history re-rendered for each
// message sent or received. Three pieces here:
//   - postMessage puts the message in the list at once (`_pending`) under an id chosen here, and
//     the server stores it under that same id, so the row never changes key;
//   - sends in one conversation go out one at a time, in the order they were written;
//   - mergeFetched keeps the object already in the list for a message that has not changed, so
//     components that take a message (ChatPanel's memoised runs) skip it.

// crypto.randomUUID needs a secure context; the local test instance is plain http.
function newMessageId(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') return crypto.randomUUID();
  const b = Array.from({ length: 16 }, () => Math.floor(Math.random() * 256));
  b[6] = (b[6] & 0x0f) | 0x40;
  b[8] = (b[8] & 0x3f) | 0x80;
  const h = b.map((x) => x.toString(16).padStart(2, '0'));
  return `${h.slice(0, 4).join('')}-${h.slice(4, 6).join('')}-${h.slice(6, 8).join('')}-${h.slice(8, 10).join('')}-${h.slice(10).join('')}`;
}

type SendPayload = { id: string; body: string; quotedMessageId?: string; attachments?: PendingChatAttachment[] };
// What to send again for a message that failed, by message id.
const unsentPayloads = new Map<string, SendPayload>();
// The tail of each conversation's send queue.
const sendQueues = new Map<string, Promise<unknown>>();

async function sendToServer(channelId: string, payload: SendPayload): Promise<ChatMessage | null> {
  const run = async (): Promise<ChatMessage | null> => {
    try {
      const res = await fetch(`/api/channels/${channelId}/messages`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      return res.ok ? ((await res.json()) as ChatMessage) : null;
    } catch {
      return null;
    }
  };
  const queued = (sendQueues.get(channelId) ?? Promise.resolve()).then(run, run);
  sendQueues.set(channelId, queued);
  return queued;
}

// Whether two copies of a message would render the same. Field by field rather than JSON.stringify:
// this runs for every message of the conversation on every fetch.
function sameMessage(a: ChatMessage, b: ChatMessage): boolean {
  if (
    a.body !== b.body ||
    a.createdAt !== b.createdAt ||
    a.authorId !== b.authorId ||
    a.threadReplyCount !== b.threadReplyCount ||
    a.quotedMessageId !== b.quotedMessageId ||
    a.quotedBodySnapshot !== b.quotedBodySnapshot ||
    a.quotedAuthorId !== b.quotedAuthorId ||
    a.author?.name !== b.author?.name ||
    a.author?.color !== b.author?.color ||
    a.author?.initials !== b.author?.initials ||
    a.attachments.length !== b.attachments.length ||
    a.reactions.length !== b.reactions.length
  ) {
    return false;
  }
  for (let i = 0; i < a.attachments.length; i++) {
    if (a.attachments[i].id !== b.attachments[i].id || a.attachments[i].url !== b.attachments[i].url) return false;
  }
  for (let i = 0; i < a.reactions.length; i++) {
    if (a.reactions[i].id !== b.reactions[i].id || a.reactions[i].emoji !== b.reactions[i].emoji || a.reactions[i].userId !== b.reactions[i].userId) return false;
  }
  return true;
}

// The server's list, with (a) the object already held for every message that has not changed, and
// (b) this device's own messages the server does not have yet — still on their way, or failed —
// kept at the end. Returns `current` itself when nothing changed at all. Exported for its test.
export function mergeFetched(current: ChatMessage[], fetched: ChatMessage[]): ChatMessage[] {
  const held = new Map(current.map((m) => [m.id, m]));
  const fetchedIds = new Set(fetched.map((m) => m.id));
  const merged = fetched.map((m) => {
    const old = held.get(m.id);
    return old && !old._pending && !old._failed && sameMessage(old, m) ? old : m;
  });
  for (const m of current) if ((m._pending || m._failed) && !fetchedIds.has(m.id)) merged.push(m);
  return merged.length === current.length && merged.every((m, i) => m === current[i]) ? current : merged;
}

// For lists that are polled (DMs, channels): the list already held when the fetched one says the same.
function unlessSame<T>(current: T, fetched: T): T {
  try {
    return JSON.stringify(current) === JSON.stringify(fetched) ? current : fetched;
  } catch {
    return fetched;
  }
}

// While a screen is sliding (opening or closing a conversation, a push to or from Home/Office), fetched
// chat data waits to be applied until the slide has finished. Each of those updates re-renders the
// page around the chat — the DM list, unread counts, Home's Messages — and three of them landing in the
// middle of a 520ms slide were measured on the phone as the stutter behind it ("det bak hakker",
// 2026-10-19: frames of 50–60ms made of `Response.json.then` handlers, ~200ms into the slide). The data
// is no less fresh for arriving a quarter of a second later; the motion just gets the frames.
let holdUntil = 0;
export function holdChatUpdates(ms: number) {
  holdUntil = Math.max(holdUntil, performance.now() + ms);
}
const afterHold = () => {
  const wait = holdUntil - performance.now();
  return wait > 0 ? new Promise<void>((r) => setTimeout(r, wait)) : Promise.resolve();
};

export const useChatStore = create<ChatStore>((set, get) => ({
  channelsByWorkspace: {},
  dms: [],
  connections: [],
  connectionInvite: null,
  connectionRequestsIncoming: [],
  connectionRequestsOutgoing: [],
  messagesByChannel: {},
  loadedChannelIds: [],
  threadsByRootId: {},
  activeChannelId: null,
  activeThreadRootId: null,
  activeChatSidebarTab: 'channels',

  setActiveChannelId: (id) => set({ activeChannelId: id, activeThreadRootId: null }),
  setActiveThreadRootId: (id) => set({ activeThreadRootId: id }),
  setActiveChatSidebarTab: (tab) => set({ activeChatSidebarTab: tab }),

  fetchChannels: async (workspaceId) => {
    const res = await fetch(`/api/workspaces/${workspaceId}/channels`);
    if (!res.ok) return;
    const channels = await res.json();
    await afterHold();
    // Polled every 30 s: nothing is set when nothing changed, so nothing re-renders.
    const held = get().channelsByWorkspace[workspaceId];
    if (held && unlessSame(held, channels) === held) return;
    set((state) => ({ channelsByWorkspace: { ...state.channelsByWorkspace, [workspaceId]: channels } }));
  },

  createChannel: async (workspaceId, opts) => {
    const res = await fetch(`/api/workspaces/${workspaceId}/channels`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(opts),
    });
    if (!res.ok) return null;
    const channel: ChatChannel = { ...(await res.json()), unreadCount: 0, muted: false };
    set((state) => ({
      channelsByWorkspace: {
        ...state.channelsByWorkspace,
        [workspaceId]: [...(state.channelsByWorkspace[workspaceId] || []), channel],
      },
    }));
    return channel;
  },

  renameChannel: async (workspaceId, channelId, name) => {
    set((state) => ({
      channelsByWorkspace: {
        ...state.channelsByWorkspace,
        [workspaceId]: (state.channelsByWorkspace[workspaceId] || []).map((c) => (c.id === channelId ? { ...c, name } : c)),
      },
    }));
    await fetch(`/api/channels/${channelId}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ name }),
    });
  },

  toggleChannelMute: async (channelId, muted) => {
    // Optimistic — patch whichever list actually has this id (a real channel lives in
    // channelsByWorkspace, a DM/group in the flat dms list; harmless no-op map on the other one).
    set((state) => ({
      channelsByWorkspace: Object.fromEntries(
        Object.entries(state.channelsByWorkspace).map(([wsId, channels]) => [
          wsId,
          channels.map((c) => (c.id === channelId ? { ...c, muted } : c)),
        ])
      ),
      dms: state.dms.map((d) => (d.id === channelId ? { ...d, muted } : d)),
    }));
    await fetch(`/api/channels/${channelId}/mute`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ muted }),
    });
  },

  fetchDMs: async () => {
    const res = await fetch('/api/dms');
    if (!res.ok) return;
    const dms = await res.json();
    await afterHold();
    if (unlessSame(get().dms, dms) !== dms) return;
    set({ dms });
  },

  createOrOpenDM: async (memberIds) => {
    const res = await fetch('/api/dms', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ memberIds }),
    });
    if (!res.ok) return null;
    const dm = await res.json();
    set((state) => {
      // A 1:1 re-open returns the same id as one already in the list — replace it in place
      // (picks up any member changes) rather than appending a duplicate row. This route's own
      // response never computes unreadCount/muted (unlike GET /api/dms), so a re-open keeps
      // whatever the existing local entry already had (real, possibly nonzero/muted) rather than
      // resetting it — only a genuinely brand-new DM defaults to unmuted/0 unread.
      const existing = state.dms.find((d) => d.id === dm.id);
      const merged: ChatChannel = { ...dm, unreadCount: existing?.unreadCount ?? 0, muted: existing?.muted ?? false };
      const next = existing ? state.dms.map((d) => (d.id === dm.id ? merged : d)) : [merged, ...state.dms];
      return { dms: next };
    });
    return dm;
  },

  fetchConnections: async () => {
    const res = await fetch('/api/connections');
    if (!res.ok) return;
    const connections = await res.json();
    await afterHold();
    set({ connections });
  },

  fetchConnectionInvite: async () => {
    const res = await fetch('/api/connections/invite');
    if (!res.ok) return;
    set({ connectionInvite: await res.json() });
  },

  regenerateConnectionInvite: async () => {
    const res = await fetch('/api/connections/invite', { method: 'POST' });
    if (!res.ok) return;
    set({ connectionInvite: await res.json() });
  },

  fetchConnectionRequests: async () => {
    const res = await fetch('/api/connections/requests');
    if (!res.ok) return;
    const { incoming, outgoing } = await res.json();
    set({ connectionRequestsIncoming: incoming, connectionRequestsOutgoing: outgoing });
  },

  acceptConnectionRequest: async (id) => {
    const res = await fetch(`/api/connections/requests/${id}/accept`, { method: 'POST' });
    if (!res.ok) return;
    await Promise.all([get().fetchConnections(), get().fetchConnectionRequests()]);
  },

  declineConnectionRequest: async (id) => {
    const res = await fetch(`/api/connections/requests/${id}/decline`, { method: 'POST' });
    if (!res.ok) return;
    // Works for both an incoming request (removed from connectionRequestsIncoming) and my own
    // canceled outgoing one (removed from connectionRequestsOutgoing) — filtering both lists by
    // id is a harmless no-op on whichever one the request wasn't actually in.
    set((state) => ({
      connectionRequestsIncoming: state.connectionRequestsIncoming.filter((r) => r.id !== id),
      connectionRequestsOutgoing: state.connectionRequestsOutgoing.filter((r) => r.id !== id),
    }));
  },

  removeConnection: async (userId) => {
    set((state) => ({ connections: state.connections.filter((c) => c.id !== userId) }));
    await fetch(`/api/connections/${userId}`, { method: 'DELETE' });
  },

  lookupUser: async (query) => {
    const res = await fetch(`/api/connections/lookup?q=${encodeURIComponent(query)}`);
    if (!res.ok) return [];
    return res.json();
  },

  sendConnectionRequestTo: async (userId) => {
    const res = await fetch('/api/connections/requests', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ toUserId: userId }),
    });
    if (!res.ok) return null;
    const result = await res.json();
    // A mutual-accept lands us straight in 'connected'; either way the request lists may have
    // changed (outgoing gained one, or an incoming one that mutually resolved just disappeared).
    await Promise.all([get().fetchConnections(), get().fetchConnectionRequests()]);
    return result;
  },

  fetchMessages: async (channelId, opts) => {
    const peek = opts?.peek === true;
    const res = await fetch(`/api/channels/${channelId}/messages${peek ? '?peek=1' : ''}`);
    if (!res.ok) return;
    const messages = await res.json();
    // Not held when this conversation has nothing on screen yet: its first messages are what the
    // slide is bringing in, and an empty pane is worse than one frame of work.
    if (get().loadedChannelIds.includes(channelId)) await afterHold();
    set((state) => {
      const current = state.messagesByChannel[channelId];
      const merged = current ? mergeFetched(current, messages) : messages;
      const loaded = state.loadedChannelIds.includes(channelId);
      // A peek leaves the badges exactly as they were, matching what the server did (or rather,
      // did not do). Zeroing locally while the server still considers them unread would clear the
      // badge until the next poll put it straight back — a flicker rather than a fix.
      const dms = peek ? state.dms : zeroUnread(state.dms, channelId);
      let channelsByWorkspace = state.channelsByWorkspace;
      if (!peek) {
        for (const [wsId, channels] of Object.entries(state.channelsByWorkspace)) {
          const zeroed = zeroUnread(channels, channelId);
          if (zeroed !== channels) channelsByWorkspace = { ...channelsByWorkspace, [wsId]: zeroed };
        }
      }
      // Nothing new at all (the fetch that follows your own message, a 30 s backstop): the state
      // object itself is returned, and zustand then notifies nobody.
      if (merged === current && loaded && dms === state.dms && channelsByWorkspace === state.channelsByWorkspace) return state;
      return {
        messagesByChannel: merged === current ? state.messagesByChannel : { ...state.messagesByChannel, [channelId]: merged },
        loadedChannelIds: loaded ? state.loadedChannelIds : [...state.loadedChannelIds, channelId],
        dms,
        channelsByWorkspace,
      };
    });
  },

  postMessage: async (channelId, opts) => {
    const { author, ...rest } = opts;
    const payload: SendPayload = { ...rest, id: rest.id ?? newMessageId() };
    if (author) {
      // On screen now, under the id the server will store it with. The quote is filled in from the
      // message being replied to, as the server does from its own copy.
      const quoted = payload.quotedMessageId ? (get().messagesByChannel[channelId] || []).find((m) => m.id === payload.quotedMessageId) : undefined;
      const local: ChatMessage = {
        id: payload.id,
        channelId,
        authorId: author.id,
        author,
        body: payload.body,
        createdAt: new Date().toISOString(),
        quotedMessageId: quoted?.id ?? null,
        quotedBodySnapshot: quoted?.body ?? null,
        quotedAuthorId: quoted?.authorId ?? null,
        threadRootId: null,
        threadReplyCount: 0,
        attachments: (payload.attachments ?? []).map((a, i) => ({
          id: `local:${payload.id}:${i}`,
          url: a.url,
          kind: a.kind ?? 'image',
          fileName: a.fileName ?? null,
          byteSize: a.byteSize ?? null,
        })),
        reactions: [],
        _pending: true,
      };
      unsentPayloads.set(payload.id, payload);
      set((state) => ({
        messagesByChannel: { ...state.messagesByChannel, [channelId]: [...(state.messagesByChannel[channelId] || []), local] },
        dms: bumpDmRecency(state.dms, channelId, local.createdAt),
      }));
    }

    const message = await sendToServer(channelId, payload);
    if (!message) {
      // Still in the list, marked, with Retry and Discard — the text is not lost and not silently gone.
      if (author) {
        set((state) => ({
          messagesByChannel: {
            ...state.messagesByChannel,
            [channelId]: (state.messagesByChannel[channelId] || []).map((m) => (m.id === payload.id ? { ...m, _pending: false, _failed: true } : m)),
          },
        }));
      }
      return null;
    }
    unsentPayloads.delete(payload.id);
    set((state) => {
      const list = state.messagesByChannel[channelId] || [];
      const at = list.findIndex((m) => m.id === message.id);
      // Already replaced by a fetch that saw it first: keep that object. Otherwise the server's
      // copy takes the optimistic one's place (same id, so the row stays), or is added.
      const held = at >= 0 ? list[at] : undefined;
      if (held && !held._pending && !held._failed) return state;
      return {
        messagesByChannel: {
          ...state.messagesByChannel,
          [channelId]: at >= 0 ? list.map((m, i) => (i === at ? message : m)) : [...list, message],
        },
        dms: author ? state.dms : bumpDmRecency(state.dms, channelId, message.createdAt),
      };
    });
    useHistoryStore.getState().push({
      label: 'Send message',
      undo: () => get().deleteMessage(channelId, message.id),
      redo: async () => {
        await get().postMessage(channelId, { ...rest, id: message.id });
      },
    });
    return message;
  },

  retryMessage: async (channelId, messageId) => {
    const payload = unsentPayloads.get(messageId);
    const held = (get().messagesByChannel[channelId] || []).find((m) => m.id === messageId);
    if (!payload || !held?._failed) return;
    // Out of the list and sent again as a new attempt, so it lands at the end, where it is being
    // sent now. With the same id: if the first attempt did reach the server after all, the server
    // answers with the message it already has instead of storing a second.
    unsentPayloads.delete(messageId);
    set((state) => ({
      messagesByChannel: { ...state.messagesByChannel, [channelId]: (state.messagesByChannel[channelId] || []).filter((m) => m.id !== messageId) },
    }));
    await get().postMessage(channelId, { ...payload, author: held.author });
  },

  discardFailedMessage: (channelId, messageId) => {
    unsentPayloads.delete(messageId);
    set((state) => ({
      messagesByChannel: { ...state.messagesByChannel, [channelId]: (state.messagesByChannel[channelId] || []).filter((m) => m.id !== messageId) },
    }));
  },

  deleteMessage: async (channelId, messageId, threadRootId) => {
    set((state) => ({
      messagesByChannel: {
        ...state.messagesByChannel,
        // Harmless no-op filter when messageId is actually a thread reply — replies were never
        // in this list to begin with (the main feed route excludes them structurally).
        [channelId]: (state.messagesByChannel[channelId] || [])
          .filter((m) => m.id !== messageId)
          .map((m) => (threadRootId && m.id === threadRootId ? { ...m, threadReplyCount: Math.max(0, m.threadReplyCount - 1) } : m)),
      },
      threadsByRootId: threadRootId
        ? { ...state.threadsByRootId, [threadRootId]: (state.threadsByRootId[threadRootId] || []).filter((m) => m.id !== messageId) }
        : state.threadsByRootId,
    }));
    await fetch(`/api/messages/${messageId}`, { method: 'DELETE' });
  },

  fetchThread: async (rootId) => {
    const res = await fetch(`/api/messages/${rootId}/thread`);
    if (!res.ok) return;
    const replies = await res.json();
    set((state) => ({ threadsByRootId: { ...state.threadsByRootId, [rootId]: replies } }));
  },

  postThreadReply: async (rootId, channelId, opts) => {
    const res = await fetch(`/api/messages/${rootId}/thread`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(opts),
    });
    if (!res.ok) return null;
    const reply = await res.json();
    set((state) => ({
      threadsByRootId: { ...state.threadsByRootId, [rootId]: [...(state.threadsByRootId[rootId] || []), reply] },
      // Keep the root's own cached threadReplyCount in step, same reasoning as deleteMessage's
      // matching decrement — the "N replies" affordance in the main feed reads this, not a
      // recount of threadsByRootId (which may not even be loaded if the panel isn't open).
      messagesByChannel: {
        ...state.messagesByChannel,
        [channelId]: (state.messagesByChannel[channelId] || []).map((m) => (m.id === rootId ? { ...m, threadReplyCount: m.threadReplyCount + 1 } : m)),
      },
      dms: bumpDmRecency(state.dms, channelId, reply.createdAt),
    }));
    useHistoryStore.getState().push({
      label: 'Reply in thread',
      undo: () => get().deleteMessage(channelId, reply.id, rootId),
      redo: async () => {
        await get().postThreadReply(rootId, channelId, { ...opts, id: reply.id });
      },
    });
    return reply;
  },

  toggleReaction: async (channelId, messageId, emoji, currentUser, threadRootId) => {
    const patch = (m: ChatMessage): ChatMessage => {
      if (m.id !== messageId) return m;
      const existing = m.reactions.find((r) => r.userId === currentUser.id && r.emoji === emoji);
      return {
        ...m,
        reactions: existing
          ? m.reactions.filter((r) => r.id !== existing.id)
          // Deterministic id (not a random one) — the real-time signal this POST also fires
          // triggers a refetch shortly after, which replaces this placeholder with the server's
          // real row without a visible flash/duplicate.
          : [...m.reactions, { id: `optimistic:${currentUser.id}:${emoji}`, emoji, userId: currentUser.id, user: currentUser }],
      };
    };
    set((state) => ({
      // Harmless no-op map when messageId isn't in a given bucket (e.g. reacting to a thread
      // reply only ever touches threadsByRootId, never messagesByChannel), same "harmless no-op"
      // convention deleteMessage already uses for threadRootId.
      messagesByChannel: { ...state.messagesByChannel, [channelId]: (state.messagesByChannel[channelId] || []).map(patch) },
      threadsByRootId: threadRootId
        ? { ...state.threadsByRootId, [threadRootId]: (state.threadsByRootId[threadRootId] || []).map(patch) }
        : state.threadsByRootId,
    }));
    await fetch(`/api/messages/${messageId}/reactions`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ emoji }),
    });
  },
}));
