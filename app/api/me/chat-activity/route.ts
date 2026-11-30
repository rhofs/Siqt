import { NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import { getCurrentUserId } from '@/lib/auth/session';
import { mentionsToPlainText } from '@/lib/mentions';
import { chatUrl } from '@/lib/pushTargets';

// Messages for me since `since` — what components/ChatNotifier.tsx polls so the open app notices a
// new message on its own, without depending on push. "det er flere ganger vi ikke har fått
// notifikasjon" (2026-11-30): until this, the app learned of a message only through a push (which
// needs a working subscription in that very browser) or the 30 s unread-count poll (a number in a
// corner, nothing that catches the eye).
//
// The same people the push goes to (app/api/channels/[id]/messages POST): members of the channel or
// DM, not muted, not the author. Thread replies count when they are in a thread you started or
// replied in — the same people the thread route now pushes to.
//
// `now` is the server's clock and the client sends it back as the next `since`, so a phone whose
// clock is off neither misses messages nor sees old ones again. A `since` older than ten minutes is
// clamped: a laptop waking from sleep should not replay an afternoon of banners.
export async function GET(req: Request) {
  const userId = await getCurrentUserId();
  if (!userId) return NextResponse.json({ error: 'Not authenticated' }, { status: 401 });

  const now = new Date();
  const param = new URL(req.url).searchParams.get('since');
  const parsed = param ? new Date(param) : null;
  const floor = new Date(now.getTime() - 10 * 60 * 1000);
  // No `since` (the first poll after loading) returns nothing, only the clock to start from.
  if (!parsed || Number.isNaN(parsed.getTime())) return NextResponse.json({ now: now.toISOString(), items: [] });
  const since = parsed < floor ? floor : parsed;

  const memberships = await prisma.chatChannelMember.findMany({ where: { userId, muted: false }, select: { channelId: true } });
  if (memberships.length === 0) return NextResponse.json({ now: now.toISOString(), items: [] });

  const messages = await prisma.chatMessage.findMany({
    where: {
      channelId: { in: memberships.map((m) => m.channelId) },
      createdAt: { gt: since, lte: now },
      NOT: { authorId: userId },
      OR: [
        { threadRootId: null },
        { threadRoot: { authorId: userId } },
        { threadRoot: { threadReplies: { some: { authorId: userId } } } },
      ],
    },
    select: {
      id: true,
      body: true,
      channelId: true,
      threadRootId: true,
      createdAt: true,
      author: { select: { name: true } },
      channel: { select: { type: true, name: true } },
      _count: { select: { attachments: true } },
    },
    orderBy: { createdAt: 'asc' },
    take: 20,
  });

  const items = messages.map((m) => {
    const isDm = m.channel.type === 'dm' || m.channel.type === 'group_dm';
    const who = m.author?.name ?? 'Someone';
    // Same title and text the push uses, so a banner from here and one from a push read the same.
    const title = isDm ? who : `#${m.channel.name}`;
    const text =
      mentionsToPlainText(m.body ?? '').trim() ||
      (m._count.attachments > 1 ? `📎 ${m._count.attachments} attachments` : m._count.attachments ? '📎 Attachment' : '');
    return {
      id: m.id,
      channelId: m.channelId,
      title: m.threadRootId ? `${title} · tråd` : title,
      body: isDm ? text : `${who}: ${text}`,
      url: chatUrl(m.channelId),
      createdAt: m.createdAt.toISOString(),
    };
  });
  return NextResponse.json({ now: now.toISOString(), items });
}
