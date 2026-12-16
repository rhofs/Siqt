import { NextResponse } from 'next/server';
import { prisma, publicUserSelect } from '@/lib/prisma';
import { COPY_SUFFIX, COPY_TX_OPTIONS, copyTaskTree, finishDocs, newCopyRun } from '@/lib/duplicate';
import { getCurrentUserId } from '@/lib/auth/session';
import { ensureTaskAccess, ensureListAccess } from '@/lib/auth/resourceAccess';
import { syncTaskForAllRelevantUsers } from '@/lib/google/calendarSync';
import { reconcileParent, withChangedTasks } from '@/lib/autoCompleteParent';

// Duplicate a Task — and, with `targetListId`, the paste half of copy/paste too. They're the same
// operation with a different destination, so they share one route rather than drifting apart as
// two implementations of "copy everything that matters about a task."
//
// Done server-side deliberately. A client-side copy would need a create call per task plus one per
// subtask, each able to fail independently and leave a half-built tree behind; here the whole
// thing is one transaction that either lands or doesn't.
//
// What comes along is decided in lib/duplicate.ts (shared with the Folder, List and Doc copies):
// fields, assignees, custom field values, privacy, attachments, the description doc, the task's
// Documents and the full subtask tree. What doesn't: comments and the activity log (those describe
// what happened to the *original*), chat channels, and Google sync rows (the copy earns its own on
// first sync). Archived/deleted state is dropped — a duplicate starts live.
export async function POST(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const userId = await getCurrentUserId();
  if (!userId) return NextResponse.json({ error: 'Not authenticated' }, { status: 401 });
  if (!(await ensureTaskAccess(id, userId))) return NextResponse.json({ error: 'Not authorized for this task' }, { status: 403 });

  const body = await req.json().catch(() => ({}));
  const source = await prisma.task.findUnique({
    where: { id },
    select: {
      id: true, title: true, description: true, status: true, priority: true, startDate: true,
      dueDate: true, calendarLane: true, showInPlanner: true, customFieldValues: true, isPrivate: true, accessJson: true,
      listId: true, parentId: true, order: true, assignees: { select: { id: true } },
    },
  });
  if (!source || (await prisma.task.findUnique({ where: { id }, select: { deletedAt: true } }))?.deletedAt) {
    return NextResponse.json({ error: 'Not found' }, { status: 404 });
  }

  // Pasting into a different list must be authorized against THAT list, not just the source task —
  // otherwise read access to a task would be enough to write into any list whose id you could
  // guess.
  const targetListId = typeof body.targetListId === 'string' && body.targetListId ? body.targetListId : source.listId;
  if (targetListId !== source.listId && !(await ensureListAccess(targetListId, userId))) {
    return NextResponse.json({ error: 'Not authorized for the destination list' }, { status: 403 });
  }

  // A copy landing in a different list can't keep its parent — the parent lives in the old list,
  // and a subtask whose parent is elsewhere isn't a shape the rest of the app expects.
  const parentId = targetListId === source.listId ? source.parentId : null;

  // Only the top-level copy gets the suffix; renaming every nested subtask "(copy)" is noise.
  const rename = body.keepName === true ? source.title : `${source.title}${COPY_SUFFIX}`;

  const created = await prisma.$transaction(async (tx) => {
    const run = newCopyRun(userId);
    const copy = await copyTaskTree(tx, run, id, { listId: targetListId, parentId, title: rename });
    await finishDocs(tx, run);
    return copy;
  }, COPY_TX_OPTIONS);

  const full = await prisma.task.findUnique({ where: { id: created.id }, include: { assignees: { select: publicUserSelect } } });

  // The copy keeps the original's assignees and dates, so it belongs on their calendars too.
  syncTaskForAllRelevantUsers(created.id).catch(() => {});

  // A copy of an open subtask is one more open subtask under the same parent.
  const parentsChanged = await reconcileParent(full?.parentId, userId);
  return withChangedTasks(NextResponse.json(full), parentsChanged);
}
