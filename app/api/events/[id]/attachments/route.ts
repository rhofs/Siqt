import { NextResponse } from 'next/server';
import { prisma, publicUserSelect } from '@/lib/prisma';
import { getCurrentUserId } from '@/lib/auth/session';
import { ensureEventAccess } from '@/lib/auth/resourceAccess';
import { signalWorkspaceChanged } from '@/lib/collab/broadcastWorkspaceChange';

// Files on a calendar Event (2026-12-01). The same split as a task's attachments
// (app/api/tasks/[id]/attachments): the file is already on disk through POST /api/uploads/image
// (context=event), and this only records that it belongs to the event — the upload route stays the
// one place that decides what may be written into public/.
export async function POST(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const userId = await getCurrentUserId();
  if (!userId) return NextResponse.json({ error: 'Not authenticated' }, { status: 401 });
  const access = await ensureEventAccess(id, userId);
  if (!access) return NextResponse.json({ error: 'Not authorized for this event' }, { status: 403 });

  const body = await req.json().catch(() => ({}));
  // Only a url in the shape this app's own upload route produces (see the task route for why).
  if (typeof body.url !== 'string' || !/^\/uploads\/[a-z]+\/[A-Za-z0-9._-]+$/.test(body.url)) {
    return NextResponse.json({ error: 'Invalid attachment url' }, { status: 400 });
  }

  const attachment = await prisma.eventAttachment.create({
    data: {
      eventId: id,
      url: body.url,
      kind: body.kind === 'image' ? 'image' : 'file',
      fileName: typeof body.fileName === 'string' ? body.fileName.slice(0, 200) : null,
      byteSize: typeof body.byteSize === 'number' ? body.byteSize : null,
      uploadedById: userId,
    },
    include: { uploadedBy: { select: publicUserSelect } },
  });
  await prisma.comment.create({
    data: { eventId: id, body: `Fil lastet opp: «${attachment.fileName ?? 'fil'}»`, type: 'activity', activityKind: 'fileAdded', authorId: userId },
  });
  signalWorkspaceChanged(access.event.workspaceId);
  return NextResponse.json(attachment);
}

export async function DELETE(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const userId = await getCurrentUserId();
  if (!userId) return NextResponse.json({ error: 'Not authenticated' }, { status: 401 });
  const access = await ensureEventAccess(id, userId);
  if (!access) return NextResponse.json({ error: 'Not authorized for this event' }, { status: 403 });

  const attachmentId = new URL(req.url).searchParams.get('attachmentId');
  if (!attachmentId) return NextResponse.json({ error: 'attachmentId required' }, { status: 400 });

  // eventId in the where clause: an id alone must not reach an attachment on an event you cannot see.
  const removed = await prisma.eventAttachment.findFirst({ where: { id: attachmentId, eventId: id }, select: { fileName: true } });
  await prisma.eventAttachment.deleteMany({ where: { id: attachmentId, eventId: id } });
  if (removed) {
    await prisma.comment.create({
      data: { eventId: id, body: `Fil fjernet: «${removed.fileName ?? 'fil'}»`, type: 'activity', activityKind: 'fileRemoved', authorId: userId },
    });
    signalWorkspaceChanged(access.event.workspaceId);
  }
  // The file on disk is left alone, as for tasks: it may be referenced elsewhere.
  return NextResponse.json({ ok: true });
}
