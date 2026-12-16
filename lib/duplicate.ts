import type { Prisma } from '@prisma/client';
import { copyTaskStatuses } from '@/lib/statusSets';
import { contentFromJSON } from '@/lib/collab/docContent';
import { loadDocJSONForExport } from '@/lib/collab/loadDocForExport';

// Copying a piece of the tree — a Folder with everything in it, a List, a Doc, a Task — in one
// transaction. The duplicate routes (app/api/{folders,lists,docs,tasks}/[id]/duplicate) all go
// through here, so "what a copy brings along" is decided in one place.
//
// "Kan vi fikse så det også går an å duplisere mapper, som da dupliserer alt som er inni, tasks,
// docs etc?" (2026-12-16) is what pulled this together: a Folder copy is the other three copies
// nested, and three routes each with their own idea of a copy would have drifted further.
//
// What comes along:
//   - Folders: sub-folders, Lists and Docs in them (not trashed; archived Lists and Docs are left
//     behind, the same as a List copy leaves archived tasks behind).
//   - Lists: presentation, settings and view config, own statuses, own custom fields (the copied
//     tasks' values and the view config are pointed at the new fields), every live task.
//   - Tasks: fields, assignees, own subtask statuses, attachments (the rows; the files are shared,
//     which is safe because an attachment's file is never deleted — see
//     app/api/tasks/[id]/attachments), the description doc, the task's Documents, the subtask tree.
//   - Docs: the content with its formatting, subpages, and the Lists a Doc owns (its "New List"
//     task-list blocks), with the blocks pointed at the copies.
// What does not: comments, activity, chat channels, Google sync rows, trashed things.
//
// A Doc's content is copied through ProseMirror JSON into a *fresh* Yjs state rather than by
// copying the `ydoc` bytes: two documents sharing one edit history is undefined for CRDT sync. The
// copy used to be made from the plain-text mirror (`content`), which lost every heading, list and
// picture — a duplicated doc came out as bare paragraphs.
//
// Content is written last (finishDocs): a doc may embed a List that is copied later in the same run
// (another folder in the tree), and every embed should point at its copy.

export type Tx = Prisma.TransactionClient;

export const COPY_SUFFIX = ' (copy)';

// Long enough for a big folder; SQLite has one writer, so this only holds up other writes meanwhile.
export const COPY_TX_OPTIONS = { timeout: 60_000, maxWait: 10_000 } as const;

export type CopyRun = {
  userId: string;
  // old id → new id, for Lists and custom fields — used to repoint embeds, field values, view config.
  ids: Map<string, string>;
  docs: { newId: string; json: Record<string, unknown> }[];
};

export function newCopyRun(userId: string): CopyRun {
  return { userId, ids: new Map(), docs: [] };
}

// Replaces every old id with its copy's in a JSON string. Ids are UUIDs, so a plain text replace
// cannot hit anything else.
function remapIds(text: string, ids: Map<string, string>): string {
  let out = text;
  for (const [from, to] of ids) if (out.includes(from)) out = out.split(from).join(to);
  return out;
}
function remapNullable(text: string | null, ids: Map<string, string>): string | null {
  return text == null ? null : remapIds(text, ids);
}

// ───────────────────────────── Tasks ─────────────────────────────

const TASK_FIELDS = {
  id: true, title: true, description: true, status: true, priority: true, startDate: true,
  dueDate: true, calendarLane: true, showInPlanner: true, customFieldValues: true, isPrivate: true,
  accessJson: true, order: true, assignees: { select: { id: true } },
} as const;

export async function copyTaskTree(
  tx: Tx,
  run: CopyRun,
  sourceId: string,
  opts: { listId: string; parentId: string | null; title?: string; skipArchived?: boolean }
): Promise<{ id: string }> {
  const node = await tx.task.findUniqueOrThrow({ where: { id: sourceId }, select: TASK_FIELDS });
  const copy = await tx.task.create({
    data: {
      title: opts.title ?? node.title,
      description: node.description,
      status: node.status,
      priority: node.priority,
      startDate: node.startDate,
      dueDate: node.dueDate,
      calendarLane: node.calendarLane,
      showInPlanner: node.showInPlanner,
      customFieldValues: remapIds(node.customFieldValues, run.ids),
      // Subtasks keep their place: "Det må ligge i akkurat samme rekkefølge som vi har satt opp,
      // fordi det er et system."
      order: node.order,
      isPrivate: node.isPrivate,
      accessJson: node.accessJson,
      listId: opts.listId,
      parentId: opts.parentId,
      assignees: { connect: node.assignees.map((a) => ({ id: a.id })) },
    },
    select: { id: true },
  });
  await copyTaskStatuses(tx, node.id, copy.id);

  const attachments = await tx.taskAttachment.findMany({ where: { taskId: node.id }, orderBy: { createdAt: 'asc' } });
  if (attachments.length) {
    await tx.taskAttachment.createMany({
      data: attachments.map((a) => ({ taskId: copy.id, url: a.url, kind: a.kind, fileName: a.fileName, byteSize: a.byteSize, uploadedById: a.uploadedById })),
    });
  }

  // The description doc, when the task has one: Task.description is only its HTML mirror, and the
  // doc made from that mirror on first open would lose what the mirror lacks.
  const description = await tx.doc.findUnique({ where: { descriptionTaskId: node.id } });
  if (description) {
    const created = await tx.doc.create({
      data: { descriptionTaskId: copy.id, title: description.title, ownerId: run.userId },
      select: { id: true },
    });
    run.docs.push({ newId: created.id, json: loadDocJSONForExport(description) });
  }

  // The task's Documents.
  const taskDocs = await tx.doc.findMany({ where: { taskId: node.id, parentId: null, deletedAt: null }, orderBy: { order: 'asc' }, select: { id: true } });
  for (const d of taskDocs) {
    await copyDocTree(tx, run, d.id, { spaceId: null, folderId: null, boardFolderId: null, parentId: null, taskId: copy.id });
  }

  const children = await tx.task.findMany({
    where: { parentId: node.id, deletedAt: null, ...(opts.skipArchived ? { archived: false } : {}) },
    orderBy: [{ order: 'asc' }, { createdAt: 'asc' }],
    select: { id: true },
  });
  for (const child of children) {
    await copyTaskTree(tx, run, child.id, { listId: opts.listId, parentId: copy.id, skipArchived: opts.skipArchived });
  }
  return copy;
}

// ───────────────────────────── Lists ─────────────────────────────

export async function copyList(
  tx: Tx,
  run: CopyRun,
  sourceId: string,
  opts: { spaceId: string; folderId: string | null; docId?: string | null; name?: string; order?: number }
): Promise<{ id: string }> {
  const source = await tx.list.findUniqueOrThrow({ where: { id: sourceId } });
  const list = await tx.list.create({
    data: {
      name: opts.name ?? source.name,
      color: source.color,
      textColor: source.textColor,
      icon: source.icon,
      spaceId: opts.spaceId,
      folderId: opts.folderId,
      docId: opts.docId ?? null,
      order: opts.order ?? source.order,
      plannerDefault: source.plannerDefault,
      checkMode: source.checkMode,
      strikeDone: source.strikeDone,
      autoCompleteParent: source.autoCompleteParent,
      isPrivate: source.isPrivate,
      accessJson: source.accessJson,
    },
    select: { id: true },
  });
  run.ids.set(source.id, list.id);

  // The List's own statuses come along, so its copied tasks keep meaning the same thing.
  const ownStatuses = await tx.status.findMany({ where: { listId: source.id }, orderBy: { order: 'asc' } });
  if (ownStatuses.length) {
    await tx.status.createMany({
      data: ownStatuses.map((s) => ({ name: s.name, color: s.color, isDone: s.isDone, isClosed: s.isClosed, icon: s.icon, order: s.order, spaceId: opts.spaceId, listId: list.id })),
    });
  }

  // Fields of this List's own (Space-wide fields need nothing: a copy in the same Space sees them).
  // Each gets a copy, and the tasks' values and the view config below are pointed at the copies.
  const fields = await tx.customField.findMany({ where: { listId: source.id }, orderBy: { createdAt: 'asc' } });
  for (const f of fields) {
    const created = await tx.customField.create({
      data: { name: f.name, type: f.type, options: f.options, spaceId: opts.spaceId, listId: list.id, dateKind: f.dateKind, showInPlanner: f.showInPlanner, showInMyTasks: f.showInMyTasks },
      select: { id: true },
    });
    run.ids.set(f.id, created.id);
  }
  // The view config names fields by id, so it is written once the fields above exist.
  await tx.list.update({
    where: { id: list.id },
    data: {
      visibleColumnsJson: remapNullable(source.visibleColumnsJson, run.ids),
      columnWidthsJson: remapNullable(source.columnWidthsJson, run.ids),
      sortJson: remapNullable(source.sortJson, run.ids),
    },
  });

  // Live tasks only: duplicating a list to reuse its structure shouldn't drag old finished work
  // (archived) or trash along.
  const roots = await tx.task.findMany({
    where: { listId: source.id, parentId: null, deletedAt: null, archived: false },
    orderBy: [{ order: 'asc' }, { createdAt: 'asc' }],
    select: { id: true },
  });
  for (const root of roots) await copyTaskTree(tx, run, root.id, { listId: list.id, parentId: null, skipArchived: true });
  return list;
}

// ───────────────────────────── Docs ─────────────────────────────

export async function copyDocTree(
  tx: Tx,
  run: CopyRun,
  sourceId: string,
  opts: { spaceId: string | null; folderId: string | null; boardFolderId: string | null; parentId: string | null; taskId: string | null; title?: string; order?: number }
): Promise<{ id: string }> {
  const source = await tx.doc.findUniqueOrThrow({ where: { id: sourceId } });
  const copy = await tx.doc.create({
    data: {
      title: opts.title ?? source.title,
      color: source.color,
      textColor: source.textColor,
      order: opts.order ?? source.order,
      coverImageUrl: source.coverImageUrl,
      subtitle: source.subtitle,
      pageWidth: source.pageWidth,
      showLastModified: source.showLastModified,
      spaceId: opts.spaceId,
      folderId: opts.folderId,
      boardFolderId: opts.boardFolderId,
      taskId: opts.taskId,
      parentId: opts.parentId,
      // The person copying owns the copy; contributors are a record of who edited the original.
      ownerId: run.userId,
      contributorIdsJson: '[]',
    },
    select: { id: true },
  });
  run.docs.push({ newId: copy.id, json: loadDocJSONForExport(source) });

  // Lists that live inside this doc (its "New List" task-list blocks).
  const owned = await tx.list.findMany({ where: { docId: source.id, deletedAt: null }, select: { id: true, spaceId: true } });
  for (const l of owned) {
    await copyList(tx, run, l.id, { spaceId: opts.spaceId ?? l.spaceId, folderId: null, docId: copy.id });
  }

  const children = await tx.doc.findMany({ where: { parentId: source.id, deletedAt: null }, orderBy: { order: 'asc' }, select: { id: true } });
  for (const child of children) {
    // Subpages sit under their parent only; their own folder fields stay empty (see schema.prisma).
    await copyDocTree(tx, run, child.id, { spaceId: opts.spaceId, folderId: null, boardFolderId: null, parentId: copy.id, taskId: null });
  }
  return copy;
}

// ───────────────────────────── Folders ─────────────────────────────

export async function copyFolderTree(
  tx: Tx,
  run: CopyRun,
  sourceId: string,
  opts: { spaceId: string; parentId: string | null; name?: string; order?: number }
): Promise<{ id: string }> {
  const source = await tx.folder.findUniqueOrThrow({ where: { id: sourceId } });
  const folder = await tx.folder.create({
    data: {
      name: opts.name ?? source.name,
      color: source.color,
      textColor: source.textColor,
      icon: source.icon,
      spaceId: opts.spaceId,
      parentId: opts.parentId,
      order: opts.order ?? source.order,
      isPrivate: source.isPrivate,
      accessJson: source.accessJson,
    },
    select: { id: true },
  });
  const sameSpace = opts.spaceId === source.spaceId;

  const lists = await tx.list.findMany({
    where: { folderId: source.id, docId: null, deletedAt: null, archived: false },
    orderBy: { order: 'asc' },
    select: { id: true },
  });
  for (const l of lists) await copyList(tx, run, l.id, { spaceId: opts.spaceId, folderId: folder.id });

  const docs = await tx.doc.findMany({
    where: { boardFolderId: source.id, parentId: null, deletedAt: null, archived: false },
    orderBy: { order: 'asc' },
    select: { id: true, folderId: true },
  });
  for (const d of docs) {
    // The Docs tab's own folder (DocFolder) belongs to one Space; elsewhere the copy starts at its top.
    await copyDocTree(tx, run, d.id, { spaceId: opts.spaceId, folderId: sameSpace ? d.folderId : null, boardFolderId: folder.id, parentId: null, taskId: null });
  }

  const children = await tx.folder.findMany({ where: { parentId: source.id, deletedAt: null }, orderBy: { order: 'asc' }, select: { id: true } });
  for (const child of children) await copyFolderTree(tx, run, child.id, { spaceId: opts.spaceId, parentId: folder.id });
  return folder;
}

// Writes every copied doc's content, with embeds pointed at the copied Lists. Call once, last.
export async function finishDocs(tx: Tx, run: CopyRun): Promise<void> {
  for (const d of run.docs) {
    const json = JSON.parse(remapIds(JSON.stringify(d.json), run.ids)) as Record<string, unknown>;
    const { ydoc, content } = contentFromJSON(json);
    await tx.doc.update({ where: { id: d.newId }, data: { ydoc, content } });
  }
}

// Last at a level of a Space's sidebar — lib/sidebarOrder.ts's rule, inside a transaction.
export async function nextSidebarOrderTx(tx: Tx, spaceId: string, parentId: string | null): Promise<number> {
  const [lists, folders, docs] = await Promise.all([
    tx.list.aggregate({ where: { spaceId, folderId: parentId, docId: null }, _max: { order: true } }),
    tx.folder.aggregate({ where: { spaceId, parentId }, _max: { order: true } }),
    tx.doc.aggregate({ where: { spaceId, boardFolderId: parentId, parentId: null }, _max: { order: true } }),
  ]);
  return Math.max(lists._max.order ?? -1, folders._max.order ?? -1, docs._max.order ?? -1) + 1;
}
