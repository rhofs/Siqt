import { NextResponse } from 'next/server';
import { normalizeRecurrence } from '@/lib/recurrence';
import { prisma, publicUserSelect } from '@/lib/prisma';
import { getCurrentUserId } from '@/lib/auth/session';
import { ensureEventAccess } from '@/lib/auth/resourceAccess';
import { getAccessContext, keepWorkspaceMembers } from '@/lib/auth/access';
import { syncEventForAllRelevantUsers, deleteEventGoogleSyncs } from '@/lib/google/calendarSync';
import { signalWorkspaceChanged } from '@/lib/collab/broadcastWorkspaceChange';

// Event itself has no isPrivate of its own (workspace-scoped only), so a plain membership check
// is the whole story here — no canSee/ancestor-chain needed the way Task/Space/List/Folder/Doc
// need. It does now have nested Comments (see /comments), but those cascade-delete with the row
// itself (schema's onDelete: Cascade), so soft-delete/restore here are still a single-row update.
export async function PATCH(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const body = await req.json();

  const userId = await getCurrentUserId();
  if (!userId) return NextResponse.json({ error: 'Not authenticated' }, { status: 401 });
  const access = await ensureEventAccess(id, userId);
  if (!access) return NextResponse.json({ error: 'Not authorized for this event' }, { status: 403 });

  if (body.restore === true) {
    const event = await prisma.event.update({
      where: { id },
      data: { deletedAt: null },
      include: { attachments: { include: { uploadedBy: { select: publicUserSelect } }, orderBy: { createdAt: 'asc' } }, assignees: { select: publicUserSelect } },
    });
    // Best-effort re-create on Google for every current assignee (the delete below removed
    // their copies too) — if a stored googleEventId is now stale for some other reason,
    // syncEventForUser's own 404 handling clears it, and the *next* sync (any future edit) will
    // create a fresh one; not retried inline here.
    syncEventForAllRelevantUsers(event.id).catch(() => {});
    signalWorkspaceChanged(event.workspaceId);
    return NextResponse.json(event);
  }

  const existing = await prisma.event.findUnique({ where: { id }, include: { assignees: true } });
  if (!existing) return NextResponse.json({ error: 'Event not found' }, { status: 404 });

  // Where the event belongs ("Belongs to" in the event window). An event with a Space always lives in
  // that Space's workspace — the two used to be set independently (the workspace silently from
  // whichever one happened to be active, the Space from any workspace), which filed events from one
  // workspace's Space under another workspace, and made "private" (the Personal workspace) an
  // accident of where you were standing. Without a Space, body.workspaceId moves it.
  let targetWorkspaceId = existing.workspaceId;
  if (body.spaceId !== undefined || body.workspaceId !== undefined) {
    const spaceId: string | null = body.spaceId !== undefined ? body.spaceId : existing.spaceId;
    if (spaceId) {
      const space = await prisma.space.findUnique({ where: { id: spaceId }, select: { workspaceId: true } });
      if (!space) return NextResponse.json({ error: 'Space not found' }, { status: 400 });
      targetWorkspaceId = space.workspaceId;
    } else if (typeof body.workspaceId === 'string' && body.workspaceId) {
      targetWorkspaceId = body.workspaceId;
    }
  }
  const moving = targetWorkspaceId !== existing.workspaceId;
  if (moving && !(await getAccessContext(targetWorkspaceId, userId)).isMember) {
    return NextResponse.json({ error: 'Not a member of that workspace' }, { status: 403 });
  }

  const data: any = {};
  if (body.title !== undefined) data.title = body.title;
  if (body.description !== undefined) data.description = body.description;
  if (body.location !== undefined) data.location = body.location;
  if (body.startDate !== undefined) data.startDate = new Date(body.startDate);
  if (body.endDate !== undefined) data.endDate = new Date(body.endDate);
  if (body.allDay !== undefined) data.allDay = body.allDay;
  if (body.color !== undefined) data.color = body.color;
  if (body.spaceId !== undefined) data.spaceId = body.spaceId;
  // Repeating (lib/recurrence.ts): a rule, or null to stop; and the days left out of it.
  if (body.recurrence !== undefined) data.recurrence = normalizeRecurrence(body.recurrence);
  if (Array.isArray(body.recurrenceExceptions)) {
    data.recurrenceExceptions = JSON.stringify(
      [...new Set(body.recurrenceExceptions.filter((k: unknown) => typeof k === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(k as string)))].sort()
    );
  }
  if (moving) {
    data.workspaceId = targetWorkspaceId;
    // Attendees come from the event's workspace; whoever is not in the new one comes off (the window
    // warns before the move). Their Google copies live on the old workspace's calendars, so those are
    // taken down now and made afresh on the new ones by the sync below.
    body.assigneeIds = await keepWorkspaceMembers(targetWorkspaceId, body.assigneeIds ?? existing.assignees.map((a) => a.id));
    data.assignees = { set: body.assigneeIds.map((uid: string) => ({ id: uid })) };
    await deleteEventGoogleSyncs(id);
    await prisma.eventGoogleSync.deleteMany({ where: { eventId: id } });
  } else if (body.assigneeIds !== undefined) {
    // Same workspace-membership rule as a task's assignees — see keepWorkspaceMembers.
    body.assigneeIds = await keepWorkspaceMembers(access.event.workspaceId, body.assigneeIds, existing?.assignees.map((a) => a.id));
    data.assignees = { set: body.assigneeIds.map((uid: string) => ({ id: uid })) };
  }

  const event = await prisma.event.update({
    where: { id },
    data,
    include: { attachments: { include: { uploadedBy: { select: publicUserSelect } }, orderBy: { createdAt: 'asc' } }, assignees: { select: publicUserSelect } },
  });

  // Same "diff old vs. new, log what actually changed" shape as PATCH /api/tasks/[id]/route.ts —
  // scoped to the fields that actually apply to an Event (no status/archived/parentId/listId
  // concept here). Was previously missing entirely (Comment couldn't reference an Event at all
  // until this session's schema change), which is what backlog #12 flagged: stretching an
  // Event's date range in Planner had nowhere to log to.
  const activities: { body: string; kind: string }[] = [];
  if (moving) {
    const ws = await prisma.workspace.findUnique({ where: { id: targetWorkspaceId }, select: { name: true, isPersonal: true } });
    activities.push({ body: ws?.isPersonal ? 'Flyttet til Privat' : `Flyttet til ${ws?.name ?? 'et annet workspace'}`, kind: 'moved' });
  }
  if (!body.skipActivityLog && existing) {
    if (body.title !== undefined && body.title !== existing.title) {
      activities.push({ body: `Tittel endret til «${body.title}»`, kind: 'title' });
    }
    if (body.startDate !== undefined || body.endDate !== undefined) {
      const oldStart = existing.startDate.toISOString().slice(0, 10);
      const oldEnd = existing.endDate.toISOString().slice(0, 10);
      const newStart = (data.startDate as Date | undefined)?.toISOString().slice(0, 10) ?? oldStart;
      const newEnd = (data.endDate as Date | undefined)?.toISOString().slice(0, 10) ?? oldEnd;
      if (newStart !== oldStart || newEnd !== oldEnd) {
        const range = newStart === newEnd ? newStart : `${newStart} – ${newEnd}`;
        activities.push({ body: `Dato endret til ${range}`, kind: 'datesChanged' });
      }
    }
    if (body.assigneeIds !== undefined) {
      const oldIds = new Set(existing.assignees.map((a) => a.id));
      const newIds = new Set<string>(body.assigneeIds);
      const addedIds = [...newIds].filter((uid) => !oldIds.has(uid));
      const removedIds = [...oldIds].filter((uid) => !newIds.has(uid));
      if (addedIds.length > 0 || removedIds.length > 0) {
        const affectedUsers = await prisma.user.findMany({ where: { id: { in: [...addedIds, ...removedIds] } } });
        const nameById = new Map(affectedUsers.map((u) => [u.id, u.name]));
        if (addedIds.length > 0) {
          activities.push({ body: `Tildelt: ${addedIds.map((uid) => nameById.get(uid) ?? 'Ukjent bruker').join(', ')}`, kind: 'assigned' });
        }
        if (removedIds.length > 0) {
          activities.push({ body: `Fjernet fra eventet: ${removedIds.map((uid) => nameById.get(uid) ?? 'Ukjent bruker').join(', ')}`, kind: 'unassigned' });
        }
      }
    }
  }
  if (activities.length > 0) {
    await prisma.comment.createMany({
      data: activities.map((a) => ({ eventId: id, body: a.body, type: 'activity', activityKind: a.kind, authorId: userId })),
    });
  }

  // Fire-and-forget sync of the event's now-current state, for every relevant assignee —
  // cheaper to just always re-sync rather than work out which specific field changes are
  // calendar-relevant.
  syncEventForAllRelevantUsers(event.id).catch(() => {});

  signalWorkspaceChanged(event.workspaceId);
  if (moving) signalWorkspaceChanged(existing.workspaceId);
  return NextResponse.json(event);
}

export async function DELETE(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const userId = await getCurrentUserId();
  if (!userId) return NextResponse.json({ error: 'Not authenticated' }, { status: 401 });
  const access = await ensureEventAccess(id, userId);
  if (!access) return NextResponse.json({ error: 'Not authorized for this event' }, { status: 403 });

  // Remove every assignee's Google-side copy before the row goes away — whether this is a soft
  // (trash) or permanent delete, a trashed Event shouldn't linger on anyone's calendar any more
  // than a permanently-deleted one does. Read/removed before a permanent delete's cascade would
  // otherwise wipe the sync rows with nothing left to look up.
  await deleteEventGoogleSyncs(id);

  const permanent = new URL(req.url).searchParams.get('permanent') === 'true';
  if (permanent) {
    await prisma.event.delete({ where: { id } });
  } else {
    await prisma.event.update({ where: { id }, data: { deletedAt: new Date() } });
  }

  signalWorkspaceChanged(access.event.workspaceId);
  return NextResponse.json({ ok: true });
}
