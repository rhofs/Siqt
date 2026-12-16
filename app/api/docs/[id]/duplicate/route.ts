import { NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import { getCurrentUserId } from '@/lib/auth/session';
import { ensureDocAccess, ensureSpaceAccess } from '@/lib/auth/resourceAccess';
import { COPY_SUFFIX, COPY_TX_OPTIONS, copyDocTree, finishDocs, newCopyRun } from '@/lib/duplicate';

// Duplicate a Doc, with `targetSpaceId` doubling as paste-into-another-Space — same shape as the
// Task and List duplicate routes.
//
// What comes along is decided in lib/duplicate.ts (shared with the Folder, List and Task copies):
// content with its formatting (through a fresh Yjs state, never the original's edit history),
// presentation, subpages, and Lists the doc owns. Comments stay behind.

const DOC_FIELDS = {
  id: true, title: true, content: true, color: true, textColor: true, order: true,
  coverImageUrl: true, subtitle: true, pageWidth: true, showLastModified: true,
  spaceId: true, folderId: true, boardFolderId: true, parentId: true, taskId: true,
  ownerId: true, contributorIdsJson: true,
} as const;

export async function POST(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const userId = await getCurrentUserId();
  if (!userId) return NextResponse.json({ error: 'Not authenticated' }, { status: 401 });
  if (!(await ensureDocAccess(id, userId))) return NextResponse.json({ error: 'Not authorized for this doc' }, { status: 403 });

  const body = await req.json().catch(() => ({}));
  const source = await prisma.doc.findUnique({ where: { id }, select: DOC_FIELDS });
  if (!source) return NextResponse.json({ error: 'Not found' }, { status: 404 });

  const targetSpaceId = typeof body.targetSpaceId === 'string' && body.targetSpaceId ? body.targetSpaceId : source.spaceId;
  if (targetSpaceId && targetSpaceId !== source.spaceId && !(await ensureSpaceAccess(targetSpaceId, userId))) {
    return NextResponse.json({ error: 'Not authorized for the destination space' }, { status: 403 });
  }
  // Both folder axes (the Docs-tab tree and the board's own Folder tree) are Space-scoped, so a
  // copy landing elsewhere starts at that Space's top level rather than pointing at a folder that
  // isn't there. See schema.prisma's own note on folderId vs boardFolderId being independent.
  const movedSpace = targetSpaceId !== source.spaceId;

  const created = await prisma.$transaction(async (tx) => {
    const run = newCopyRun(userId);
    const doc = await copyDocTree(tx, run, id, {
      spaceId: targetSpaceId,
      folderId: movedSpace ? null : source.folderId,
      boardFolderId: movedSpace ? null : source.boardFolderId,
      parentId: movedSpace ? null : source.parentId,
      // A duplicate is always a standalone doc, never re-attached to the original's task.
      taskId: null,
      title: `${source.title}${COPY_SUFFIX}`,
    });
    await finishDocs(tx, run);
    return tx.doc.findUniqueOrThrow({ where: { id: doc.id }, omit: { ydoc: true } });
  }, COPY_TX_OPTIONS);

  return NextResponse.json(created);
}
