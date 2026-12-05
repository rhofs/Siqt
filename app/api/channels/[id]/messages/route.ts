import { NextResponse } from 'next/server';
import { prisma, publicUserSelect } from '@/lib/prisma';
import { getCurrentUserId } from '@/lib/auth/session';
import { ensureChannelAccess } from '@/lib/auth/chatAccess';
import { broadcastChatSignal } from '@/lib/collab/broadcastChatSignal';
import { validateChatAttachments, chatAttachmentRows, CHAT_ATTACHMENTS_IN_ORDER } from '@/lib/chatAttachment';
import { sendPushToUser } from '@/lib/push';
import { mentionsToPlainText } from '@/lib/mentions';
import { notifyChatMentions } from '@/lib/mentionRecipients';
import { chatUrl } from '@/lib/pushTargets';

export async function GET(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id: channelId } = await params;
  // ?peek=1 fetches the messages WITHOUT marking them read. The sidebar prefetches the few most
  // recent conversations so opening one feels instant, and that prefetch was silently clearing the
  // unread badge — reported as "det røde varselikonet forsvinner i det man trykker på chat, noen
  // ganger før også". The "sometimes before" is the giveaway: nothing was being read, the prefetch
  // was just running early. A prefetch has to be invisible, and marking a conversation read is the
  // opposite of invisible.
  const peek = new URL(req.url).searchParams.get('peek') === '1';
  const userId = await getCurrentUserId();
  if (!userId) return NextResponse.json([]);

  const channel = await ensureChannelAccess(channelId, userId);
  if (!channel) return NextResponse.json({ error: 'Not authorized for this channel' }, { status: 403 });

  // Lazy-join-on-open, per PLANNING.md — a public channel never needs an explicit "Join" click.
  await prisma.chatChannelMember.upsert({
    where: { channelId_userId: { channelId, userId } },
    update: {},
    create: { channelId, userId },
  });

  const messages = await prisma.chatMessage.findMany({
    where: { channelId, threadRootId: null },
    include: { author: { select: publicUserSelect }, attachments: CHAT_ATTACHMENTS_IN_ORDER, reactions: { include: { user: { select: publicUserSelect } } } },
    orderBy: { createdAt: 'asc' },
  });

  // Mark-as-read: opening a channel's message list IS "reading" it, client-side — catch the
  // caller up to the latest message that existed at fetch time (Phase 8, unread badges). A
  // message that arrives a moment after this response is correctly still unread until the next
  // open. The membership row is guaranteed to exist from the upsert just above, plain update.
  if (!peek) {
    const latest = messages[messages.length - 1];
    await prisma.chatChannelMember.update({
      where: { channelId_userId: { channelId, userId } },
      data: { lastReadAt: new Date(), lastReadMessageId: latest?.id ?? null },
    });
  }

  return NextResponse.json(messages);
}

export async function POST(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id: channelId } = await params;
  const userId = await getCurrentUserId();
  if (!userId) return NextResponse.json({ error: 'Not authenticated' }, { status: 401 });

  const channel = await ensureChannelAccess(channelId, userId);
  if (!channel) return NextResponse.json({ error: 'Not authorized for this channel' }, { status: 403 });

  const body = await req.json();
  const attachments = validateChatAttachments(body);
  if ('error' in attachments) return NextResponse.json({ error: attachments.error }, { status: 400 });
  // An image-only message (no text) is valid, same as Discord/Slack — only reject when there's
  // neither a real body nor an attachment to send.
  if ((!body.body || !body.body.trim()) && attachments.length === 0) {
    return NextResponse.json({ error: 'Message cannot be empty' }, { status: 400 });
  }

  await prisma.chatChannelMember.upsert({
    where: { channelId_userId: { channelId, userId } },
    update: {},
    create: { channelId, userId },
  });

  // Quote-reply: the snapshot is captured here, server-side, from the quoted message's *current*
  // row — never trusted from the client — so it can't be spoofed and so it keeps showing what was
  // actually quoted even after the original is later edited or hard-deleted (quotedMessageId
  // itself goes null on delete via onDelete: SetNull; the snapshot columns are untouched by that
  // relation, so they survive independently). Only a message already in this same channel can be
  // quoted — silently ignored (not an error) if the id is missing/wrong-channel, since a stale
  // quote target (e.g. a race with someone else deleting it a moment earlier) shouldn't block
  // sending the reply itself.
  let quoteData: { quotedMessageId?: string; quotedBodySnapshot?: string; quotedAuthorId?: string | null } = {};
  if (typeof body.quotedMessageId === 'string') {
    const quoted = await prisma.chatMessage.findFirst({ where: { id: body.quotedMessageId, channelId } });
    if (quoted) {
      quoteData = { quotedMessageId: quoted.id, quotedBodySnapshot: quoted.body, quotedAuthorId: quoted.authorId };
    }
  }

  // The client chooses the id (store/useChatStore.ts postMessage shows the message before this
  // answers), and sends it again when it never heard back. A message it already stored here is
  // answered with that message rather than failing on the duplicate id — otherwise a send that got
  // through on a bad connection showed as "not sent", and Retry could never succeed.
  const include = { author: { select: publicUserSelect }, attachments: CHAT_ATTACHMENTS_IN_ORDER, reactions: { include: { user: { select: publicUserSelect } } } };
  if (typeof body.id === 'string' && body.id) {
    const existing = await prisma.chatMessage.findUnique({ where: { id: body.id }, include });
    if (existing) {
      if (existing.channelId === channelId && existing.authorId === userId) return NextResponse.json(existing);
      return NextResponse.json({ error: 'Message id already in use' }, { status: 409 });
    }
  }

  const message = await prisma.chatMessage.create({
    data: {
      ...(typeof body.id === 'string' && body.id ? { id: body.id } : {}),
      channelId,
      authorId: userId,
      body: body.body || '',
      ...quoteData,
      ...(attachments.length ? { attachments: { create: chatAttachmentRows(attachments) } } : {}),
    },
    include,
  });

  // Denormalized recency for the DM/group-chat list's sort order (GET /api/dms) — a real channel
  // also has this field but nothing currently reads it for channels, so bumping it unconditionally
  // here is harmless.
  await prisma.chatChannel.update({ where: { id: channelId }, data: { lastMessageAt: message.createdAt } });

  // Fire-and-forget — never block the response on the sidecar broadcast (see broadcastChatSignal's
  // own comment). The message is already durably committed above regardless of whether this lands.
  broadcastChatSignal(channelId);

  // Everything from here on happens after the sender has their answer. The message is stored and
  // the conversation's own signal is out; who gets a notification is not something the person who
  // pressed Send should wait for — it was part of "sender den meldingen etter en delay" (2026-12-05).
  // Neither step can fail the request any more, and both swallow their own errors.
  void (async () => {
    // Being named is not the same as being in the room, so it gets its own record rather than riding
    // the unread badge: a mention is addressed to you personally, survives being marked read, and is
    // still findable in the bell tomorrow. Who that reaches — including @everyone and roles — is worked
    // out server-side in lib/mentionRecipients.ts. Awaited before the ordinary push below so the people
    // it reached can be left out of that one; a mention is already a push of its own.
    const mentioned = await notifyChatMentions({
      channel,
      body: message.body ?? '',
      actorId: userId,
      actorName: message.author?.name ?? 'Someone',
    }).catch(() => new Set<string>());

    // Real push notifications (deferred until HTTPS existed, unblocked by the siqt.no deploy) —
    // every other member of this channel/DM (DMs are ChatChannel rows too, same route), not just
    // whoever's currently looking at ChatPanel. sendPushToUser is a no-op if VAPID isn't configured
    // and never throws, so this can't affect the response either way.
    const members = await prisma.chatChannelMember.findMany({ where: { channelId, userId: { not: userId } }, select: { userId: true, muted: true } });
    const title = channel.type === 'dm' || channel.type === 'group_dm' ? (message.author?.name ?? 'Someone') : `#${channel.name}`;
    const text = mentionsToPlainText(message.body ?? '').trim() || (attachments.length > 1 ? `📎 ${attachments.length} attachments` : attachments.length ? '📎 Attachment' : '');
    for (const m of members) {
      // Muted (backlog #6) — the message still lands and stores normally, this member just
      // doesn't get pinged about it. Matches the unread-badge skip in lib/chatUnread.ts.
      if (m.muted || mentioned.has(m.userId)) continue;
      sendPushToUser(m.userId, { title, body: text, url: chatUrl(channelId) }).catch(() => {});
    }
  })().catch(() => {});

  return NextResponse.json(message);
}
