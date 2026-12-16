import { NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import { getCurrentUserId } from '@/lib/auth/session';
import { ensureListAccess, ensureSpaceAccess } from '@/lib/auth/resourceAccess';
import { COPY_SUFFIX, COPY_TX_OPTIONS, copyList, finishDocs, newCopyRun, nextSidebarOrderTx } from '@/lib/duplicate';

// Duplicate a List, with `targetSpaceId` doubling as paste-into-another-Space. Same one-route,
// two-meanings shape as the Task duplicate — see that file for why this is server-side.
//
// What comes along is decided in lib/duplicate.ts (shared with the Folder, Doc and Task copies):
// the List's settings, view config, own statuses and custom fields, and every live task with its
// subtasks, attachments and docs. Archived and trashed tasks are left behind.

export async function POST(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const userId = await getCurrentUserId();
  if (!userId) return NextResponse.json({ error: 'Not authenticated' }, { status: 401 });
  if (!(await ensureListAccess(id, userId))) return NextResponse.json({ error: 'Not authorized for this list' }, { status: 403 });

  const body = await req.json().catch(() => ({}));
  const source = await prisma.list.findUnique({
    where: { id },
    select: {
      id: true, name: true, color: true, textColor: true, icon: true, folderId: true,
      spaceId: true, isPrivate: true, accessJson: true,
    },
  });
  if (!source) return NextResponse.json({ error: 'Not found' }, { status: 404 });

  const targetSpaceId = typeof body.targetSpaceId === 'string' && body.targetSpaceId ? body.targetSpaceId : source.spaceId;
  if (targetSpaceId !== source.spaceId && !(await ensureSpaceAccess(targetSpaceId, userId))) {
    return NextResponse.json({ error: 'Not authorized for the destination space' }, { status: 403 });
  }
  // A folder belongs to one Space, so a copy landing in a different Space can't stay in it.
  const folderId = targetSpaceId === source.spaceId ? source.folderId : null;

  const created = await prisma.$transaction(async (tx) => {
    const run = newCopyRun(userId);
    // Last at its level of the sidebar, not next to the original — `order` is a plain integer and
    // shifting every sibling to make room is a much larger write for no real gain.
    const list = await copyList(tx, run, id, {
      spaceId: targetSpaceId,
      folderId,
      name: `${source.name}${COPY_SUFFIX}`,
      order: await nextSidebarOrderTx(tx, targetSpaceId, folderId),
    });
    await finishDocs(tx, run);
    return tx.list.findUniqueOrThrow({ where: { id: list.id } });
  }, COPY_TX_OPTIONS);

  return NextResponse.json(created);
}
