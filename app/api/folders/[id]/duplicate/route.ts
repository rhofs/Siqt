import { NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import { getCurrentUserId } from '@/lib/auth/session';
import { ensureFolderAccess } from '@/lib/auth/resourceAccess';
import { COPY_SUFFIX, COPY_TX_OPTIONS, copyFolderTree, finishDocs, newCopyRun, nextSidebarOrderTx } from '@/lib/duplicate';

// Duplicate a Folder with everything in it — sub-folders, Lists with their tasks, Docs ("duplisere
// mapper, som da dupliserer alt som er inni, tasks, docs etc", 2026-12-16). What a copy brings along
// is decided in lib/duplicate.ts, shared with the List, Doc and Task duplicates. The copy lands last
// at the same level as the original, named "<name> (copy)"; what is inside keeps its names.
export async function POST(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const userId = await getCurrentUserId();
  if (!userId) return NextResponse.json({ error: 'Not authenticated' }, { status: 401 });
  if (!(await ensureFolderAccess(id, userId))) return NextResponse.json({ error: 'Not authorized for this folder' }, { status: 403 });

  const source = await prisma.folder.findUnique({ where: { id }, select: { name: true, spaceId: true, parentId: true, deletedAt: true } });
  if (!source || source.deletedAt) return NextResponse.json({ error: 'Not found' }, { status: 404 });

  const created = await prisma.$transaction(async (tx) => {
    const run = newCopyRun(userId);
    const folder = await copyFolderTree(tx, run, id, {
      spaceId: source.spaceId,
      parentId: source.parentId,
      name: `${source.name}${COPY_SUFFIX}`,
      order: await nextSidebarOrderTx(tx, source.spaceId, source.parentId),
    });
    await finishDocs(tx, run);
    return folder;
  }, COPY_TX_OPTIONS);

  return NextResponse.json(created);
}
