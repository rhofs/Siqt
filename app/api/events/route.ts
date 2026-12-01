import { NextResponse } from 'next/server';
import { normalizeRecurrence } from '@/lib/recurrence';
import { includeArchivedSpaces } from '@/lib/archivedSpaces';
import { prisma, publicUserSelect } from '@/lib/prisma';
import { getCurrentUserId } from '@/lib/auth/session';
import { getAccessContext, keepWorkspaceMembers } from '@/lib/auth/access';
import { syncEventForAllRelevantUsers } from '@/lib/google/calendarSync';
import { signalWorkspaceChanged } from '@/lib/collab/broadcastWorkspaceChange';

// No isPrivate/accessJson concept on Event (unlike Task/Space/Folder/List) — not asked for, and
// an Event has no natural "owning" hierarchy level to inherit privacy from the way a Task does
// via its List. Visibility is just "any workspace this identity is a member of." Identity comes
// from the real session (getCurrentUserId), not a client-supplied query param — same rule
// GET /api/tasks and GET /api/workspaces already enforce, since trusting a client-passed userId
// here would let anyone read anyone else's events just by changing the query string.
export async function GET(req: Request) {
  const userId = await getCurrentUserId();
  if (!userId) return NextResponse.json([]);

  const events = await prisma.event.findMany({
    where: {
      deletedAt: null,
      workspace: { memberships: { some: { userId } } },
      // An event filed under an archived Space is put away with it; one with no Space is the
      // workspace's own and always shows.
      ...(includeArchivedSpaces(req) ? {} : { OR: [{ spaceId: null }, { space: { archived: false } }] }),
    },
    include: { attachments: { include: { uploadedBy: { select: publicUserSelect } }, orderBy: { createdAt: 'asc' } }, assignees: { select: publicUserSelect }, googleSyncs: { select: { userId: true } } },
    orderBy: { startDate: 'asc' },
  });

  const mapped = events.map(({ googleSyncs, ...e }) => ({ ...e, googleSyncedUserIds: googleSyncs.map((s) => s.userId) }));

  return NextResponse.json(mapped);
}

export async function POST(req: Request) {
  const body = await req.json();
  const userId = await getCurrentUserId();
  if (!userId) return NextResponse.json({ error: 'Not authenticated' }, { status: 401 });
  // An event with a Space belongs to that Space's workspace, whatever workspace it was created from
  // (see PATCH in [id]/route.ts).
  if (body.spaceId) {
    const space = await prisma.space.findUnique({ where: { id: body.spaceId }, select: { workspaceId: true } });
    if (!space) return NextResponse.json({ error: 'Space not found' }, { status: 400 });
    body.workspaceId = space.workspaceId;
  }
  const ctx = await getAccessContext(body.workspaceId, userId);
  if (!ctx.isMember) return NextResponse.json({ error: 'Not a workspace member' }, { status: 403 });
  // Attendees from this workspace only — see keepWorkspaceMembers.
  const assigneeIds = await keepWorkspaceMembers(body.workspaceId, body.assigneeIds);

  const event = await prisma.event.create({
    data: {
      ...(body.id ? { id: body.id } : {}),
      title: body.title,
      description: body.description ?? null,
      location: body.location ?? null,
      startDate: new Date(body.startDate),
      endDate: new Date(body.endDate),
      allDay: body.allDay ?? true,
      color: body.color ?? null,
      spaceId: body.spaceId ?? null,
      workspaceId: body.workspaceId,
      recurrence: normalizeRecurrence(body.recurrence),
      ...(assigneeIds.length ? { assignees: { connect: assigneeIds.map((id) => ({ id })) } } : {}),
    },
    include: { attachments: { include: { uploadedBy: { select: publicUserSelect } }, orderBy: { createdAt: 'asc' } }, assignees: { select: publicUserSelect } },
  });

  // Fire-and-forget — never blocks the response, and is a silent no-op for any assignee who
  // hasn't connected Google (see syncEventForUser's own comment). Not reflected in this
  // response's own googleSyncedUserIds (empty at creation, populated moments later) — the
  // client picks it up on the next refetch, same as every other async side effect here.
  syncEventForAllRelevantUsers(event.id).catch(() => {});

  signalWorkspaceChanged(event.workspaceId);
  return NextResponse.json({ ...event, googleSyncedUserIds: [] });
}
