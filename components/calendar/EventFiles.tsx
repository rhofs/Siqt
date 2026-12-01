'use client';

import { useEffect, useRef, useState } from 'react';
import { Paperclip, FileText, Trash2 } from 'lucide-react';
import { useTaskStore } from '../../store/useTaskStore';
import { formatBytes } from '../../lib/formatBytes';
import AttachmentPreview, { type PreviewFile } from '../AttachmentPreview';

// The Files section of an event — "Kan du fikse så det går an å legge ved filer i events også? I
// planner?" (2026-12-01). The task window's Files section (app/page.tsx), for an Event: attach with
// the button or by dropping files on the section, open one in the same preview, remove on hover.
// Read from the store by id, so a file added here shows at once whichever copy of the event (a
// repeating one's occurrence) the modal was opened with.
export default function EventFiles({ eventId }: { eventId: string }) {
  const attachments = useTaskStore((s) => s.events.find((e) => e.id === eventId)?.attachments) ?? [];
  const addEventAttachment = useTaskStore((s) => s.addEventAttachment);
  const removeEventAttachment = useTaskStore((s) => s.removeEventAttachment);
  const inputRef = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [dragging, setDragging] = useState(false);
  const [preview, setPreview] = useState<PreviewFile | null>(null);

  // One after another, so a failure names the file it was about and the rest still go up.
  const attach = async (files: File[]) => {
    if (files.length === 0) return;
    setError(null);
    setBusy(true);
    const failed: string[] = [];
    for (const file of files) {
      try {
        await addEventAttachment(eventId, file);
      } catch (err) {
        failed.push(`${file.name}: ${err instanceof Error ? err.message : 'could not attach'}`);
      }
    }
    setBusy(false);
    if (failed.length) setError(failed.join(' · '));
  };

  // Pasting a picture anywhere in the event window — the description included — attaches it.
  // "kan vi også ha at vi kan copy paste inn i beskrivelsen på events i planner? Bilder altså"
  // (2026-12-01). The description stays plain text on purpose: it is what Google Calendar syncs, and
  // Google's description cannot carry an image. So the picture becomes one of the event's files and
  // shows as a thumbnail right under the description, instead of being dropped silently as before.
  // Text pastes are left alone; only a paste that carries files is taken.
  const attachRef = useRef(attach);
  useEffect(() => {
    attachRef.current = attach;
  });
  useEffect(() => {
    const onPaste = (e: ClipboardEvent) => {
      const files = Array.from(e.clipboardData?.files ?? []);
      if (files.length === 0) return;
      e.preventDefault();
      const stamp = new Date().toLocaleString('nb-NO', { dateStyle: 'short', timeStyle: 'short' }).replace(/[/:]/g, '.');
      // A screenshot pastes as "image.png" every time; give it a name you can tell apart.
      const named = files.map((f, i) =>
        /^image\.(png|jpe?g|gif|webp)$/i.test(f.name)
          ? new File([f], `Innlimt bilde ${stamp}${files.length > 1 ? ` (${i + 1})` : ''}.${f.name.split('.').pop()}`, { type: f.type })
          : f
      );
      void attachRef.current(named);
    };
    document.addEventListener('paste', onPaste);
    return () => document.removeEventListener('paste', onPaste);
  }, []);

  const images = attachments.filter((a) => a.kind === 'image');
  const others = attachments.filter((a) => a.kind !== 'image');

  return (
    <div
      className={`space-y-1.5 rounded-lg ${dragging ? 'ring-2 ring-blue-500/60 ring-offset-4 ring-offset-neutral-900' : ''}`}
      onDragOver={(e) => {
        if (!e.dataTransfer.types.includes('Files')) return;
        e.preventDefault();
        setDragging(true);
      }}
      onDragLeave={() => setDragging(false)}
      onDrop={(e) => {
        if (!e.dataTransfer.types.includes('Files')) return;
        e.preventDefault();
        setDragging(false);
        void attach(Array.from(e.dataTransfer.files ?? []));
      }}
    >
      <div className="flex items-center justify-between">
        <label className="text-[10px] uppercase tracking-wide text-neutral-500 font-semibold flex items-center gap-1">
          <Paperclip className="w-3 h-3" /> Files
        </label>
        <button
          onClick={() => inputRef.current?.click()}
          disabled={busy}
          className="text-[11px] text-blue-400 hover:text-blue-300 disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer"
        >
          {busy ? 'Uploading…' : '+ Attach'}
        </button>
      </div>
      <input
        ref={inputRef}
        type="file"
        multiple
        className="hidden"
        onChange={(e) => {
          const files = Array.from(e.target.files ?? []);
          // Cleared so picking the same file again (a retry) still fires.
          e.target.value = '';
          void attach(files);
        }}
      />
      {error && <p className="text-[11px] text-red-400">{error}</p>}
      {attachments.length === 0 && !busy && <p className="text-[11px] text-neutral-500">No files yet — attach, drop or paste them here.</p>}
      {images.length > 0 && (
        // Pictures as pictures: a pasted screenshot is something to look at, not a file name.
        <div className="grid grid-cols-3 gap-1.5">
          {images.map((a) => (
            <div key={a.id} className="group relative aspect-[4/3] rounded-lg overflow-hidden bg-neutral-800">
              <button
                onClick={() => setPreview({ url: a.url, fileName: a.fileName, kind: a.kind, byteSize: a.byteSize })}
                title={a.fileName || 'Image'}
                className="absolute inset-0 cursor-zoom-in"
              >
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={a.url} alt={a.fileName || ''} className="w-full h-full object-cover" />
              </button>
              <button
                onClick={() => void removeEventAttachment(eventId, a.id)}
                title="Remove"
                className="absolute top-1 right-1 w-6 h-6 rounded-md bg-black/60 text-white/80 hover:text-red-300 flex items-center justify-center cursor-pointer md:opacity-0 md:group-hover:opacity-100 transition"
              >
                <Trash2 className="w-3.5 h-3.5" />
              </button>
            </div>
          ))}
        </div>
      )}
      {others.length > 0 && (
        <div className="space-y-0.5">
          {others.map((a) => (
            <div key={a.id} className="group flex items-center gap-2.5 px-1.5 py-1.5 rounded-lg hover:bg-neutral-800/50 transition">
              {a.kind === 'image' ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={a.url} alt="" className="w-8 h-8 rounded object-cover shrink-0" />
              ) : (
                <span className="w-8 h-8 rounded bg-neutral-800 shrink-0 flex items-center justify-center text-neutral-400">
                  <FileText className="w-4 h-4" />
                </span>
              )}
              <button
                onClick={() => setPreview({ url: a.url, fileName: a.fileName, kind: a.kind, byteSize: a.byteSize })}
                className="min-w-0 flex-1 text-left cursor-pointer"
              >
                <span className="block text-xs text-neutral-200 truncate hover:underline">{a.fileName || 'File'}</span>
                <span className="block text-[10px] text-neutral-500">
                  {a.byteSize ? formatBytes(a.byteSize) : ''}
                  {a.uploadedBy ? ` · ${a.uploadedBy.name}` : ''}
                </span>
              </button>
              <button
                onClick={() => void removeEventAttachment(eventId, a.id)}
                title="Remove"
                className="shrink-0 w-7 h-7 rounded flex items-center justify-center text-neutral-600 hover:text-red-400 hover:bg-neutral-800 cursor-pointer md:opacity-0 md:group-hover:opacity-100 transition"
              >
                <Trash2 className="w-3.5 h-3.5" />
              </button>
            </div>
          ))}
        </div>
      )}
      {preview && <AttachmentPreview file={preview} onClose={() => setPreview(null)} />}
    </div>
  );
}
