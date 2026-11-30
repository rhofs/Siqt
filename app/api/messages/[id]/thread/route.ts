import { NextResponse } from 'next/server';
import { notifyChatMentions } from '@/lib/mentionRecipients';
import { sendPushToUser } from '@/lib/push';
import { mentionsToPlainText } from '@/lib/mentions';
import { chatUrl } from '@/lib/pushTargets';
import { prisma, publicUserSelect } from '@/lib/prisma';
import { getCurrentUserId } from '@/lib/auth/session';
import { ensureChannelAccess } from '@/lib/auth/chatAccess';
import { broadcastChatSignal } from '@/lib/collab/broadcastChatSignal';
import { validateChatAttachments, chatAttachmentRows, CHAT_ATTACHMENTS_IN_ORDER } from '@/lib/chatAttachment';

// Thread replies to one root message — deliberately a *separate* id namespace from
// /api/channels/[id]/messages rather than a query param on it: the main feed route only ever
// returns `threadRootId: null` rows (built that way since Phase 1, so thread replies never leaked
// into the main feed even before this route existed), and this one only ever returns
// `threadRootId: <id>` rows. Access is still gated through the *channel* the root belongs to
// (ensureChannelAccess — same DM-vs-channel membership split as everywhere else in chat), not
// some new thread-level permission concept.
export async function GET(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id: rootId } = await params;
  const userId = await getCurrentUserId();
  if (!userId) return NextResponse.json([]);

  const root = await prisma.chatMessage.findUnique({ where: { id: rootId } });
  if (!root) return NextResponse.json([]);
  const channel = await ensureChannelAccess(root.channelId, userId);
  if (!channel) return NextResponse.json({ error: 'Not authorized for this channel' }, { status: 403 });

  const replies = await prisma.chatMessage.findMany({
    where: { threadRootId: rootId },
    include: { author: { select: publicUserSelect }, attachments: CHAT_ATTACHMENTS_IN_ORDER, reactions: { include: { user: { select: publicUserSelect } } } },
    orderBy: { createdAt: 'asc' },
  });
  return NextResponse.json(replies);
}

export async function POST(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id: rootId } = await params;
  const userId = await getCurrentUserId();
  if (!userId) return NextResponse.json({ error: 'Not authenticated' }, { status: 401 });

  const root = await prisma.chatMessage.findUnique({ where: { id: rootId } });
  if (!root) return NextResponse.json({ error: 'Thread root not found' }, { status: 404 });
  // A reply-to-a-reply would technically create a second-level thread — not a concept this schema
  // supports (threadRootId always points at the real root, never chains); reject rather than
  // silently attaching the wrong root.
  if (root.threadRootId) return NextResponse.json({ error: 'Cannot start a thread on a thread reply' }, { status: 400 });

  const channel = await ensureChannelAccess(root.channelId, userId);
  if (!channel) return NextResponse.json({ error: 'Not authorized for this channel' }, { status: 403 });

  const body = await req.json();
  const attachments = validateChatAttachments(body);
  if ('error' in attachments) return NextResponse.json({ error: attachments.error }, { status: 400 });
  if ((!body.body || !body.body.trim()) && attachments.length === 0) {
    return NextResponse.json({ error: 'Message cannot be empty' }, { status: 400 });
  }

  await prisma.chatChannelMember.upsert({
    where: { channelId_userId: { channelId: root.channelId, userId } },
    update: {},
    create: { channelId: root.channelId, userId },
  });

  // Same server-side-only quote snapshot as the main feed's POST route — a thread reply can also
  // be a quote-reply at once (the schema's threadRootId and quotedMessageId are fully orthogonal
  // columns), quoting anything in the same channel, not just something inside this thread.
  let quoteData: { quotedMessageId?: string; quotedBodySnapshot?: string; quotedAuthorId?: string | null } = {};
  if (typeof body.quotedMessageId === 'string') {
    const quoted = await prisma.chatMessage.findFirst({ where: { id: body.quotedMessageId, channelId: root.channelId } });
    if (quoted) {
      quoteData = { quotedMessageId: quoted.id, quotedBodySnapshot: quoted.body, quotedAuthorId: quoted.authorId };
    }
  }

  const [reply] = await prisma.$transaction([
    prisma.chatMessage.create({
      data: {
        ...(body.id ? { id: body.id } : {}),
        channelId: root.channelId,
        authorId: userId,
        body: body.body || '',
        threadRootId: rootId,
        ...quoteData,
        ...(attachments.length ? { attachments: { create: chatAttachmentRows(attachments) } } : {}),
      },
      include: { author: { select: publicUserSelect }, attachments: CHAT_ATTACHMENTS_IN_ORDER, reactions: { include: { user: { select: publicUserSelect } } } },
    }),
    prisma.chatMessage.update({ where: { id: rootId }, data: { threadReplyCount: { increment: 1 } } }),
    // A thread reply is still activity in that channel — keep GET /api/dms's recency sort in sync.
    prisma.chatChannel.update({ where: { id: root.channelId }, data: { lastMessageAt: new Date() } }),
  ]);

  // Same channel-wide signal a normal message uses — the main feed refetches and picks up the
  // root's now-incremented threadReplyCount; an open thread panel for this same root refetches
  // its own reply list on the identical signal.
  broadcastChatSignal(root.channelId);

  // Threads never notified anyone about anything, mentions included — a thread reply had no mention
  // picker to type one with. It has the main feed's composer now, so it gets the main feed's mention
  // notifications too.
  const mentioned = await notifyChatMentions({
    channel,
    body: reply.body ?? '',
    actorId: userId,
    actorName: reply.author?.name ?? 'Someone',
  }).catch(() => new Set<string>());

  // And a push for a reply to the people in the thread — whoever started it and whoever has replied
  // in it — the way Slack does. Threads had none, so a reply to your message went unnoticed unless
  // you happened to open the thread: part of "det er flere ganger vi ikke har fått notifikasjon"
  // (2026-11-30). Muted members, the author and anyone the mention above already reached are left
  // out, as in the main feed's POST. The in-app poll (app/api/me/chat-activity) uses the same rule.
  void (async () => {
    const earlier = await prisma.chatMessage.findMany({ where: { threadRootId: rootId }, select: { authorId: true }, distinct: ['authorId'] });
    const people = new Set([root.authorId, ...earlier.map((m) => m.authorId)].filter((id): id is string => !!id && id !== userId));
    if (people.size === 0) return;
    const members = await prisma.chatChannelMember.findMany({
      where: { channelId: root.channelId, userId: { in: [...people] }, muted: false },
      select: { userId: true },
    });
    const isDm = channel.type === 'dm' || channel.type === 'group_dm';
    const who = reply.author?.name ?? 'Someone';
    const title = `${isDm ? who : `#${channel.name}`} · tråd`;
    const text = mentionsToPlainText(reply.body ?? '').trim() || (attachments.length ? '📎 Attachment' : '');
    const body = isDm ? text : `${who}: ${text}`;
    for (const m of members) {
      if (mentioned.has(m.userId)) continue;
      sendPushToUser(m.userId, { title, body, url: chatUrl(root.channelId) }).catch(() => {});
    }
  })().catch(() => {});

  return NextResponse.json(reply);
}
