'use client';

import { useEffect, useRef, useState } from 'react';
import { uploadReceipt } from '@/lib/client';
import { AlertIcon, CheckIcon, FileIcon, UploadIcon } from './icons';
import { inputClass } from './ui';

const MAX = 4 * 1024 * 1024;
const TYPES = ['application/pdf', 'image/jpeg', 'image/png', 'image/webp'];
const kb = (n: number) =>
  n < 1024 * 1024 ? `${String(Math.ceil(n / 1024))} KB` : `${(n / 1048576).toFixed(1)} MB`;

/**
 * A receipt: a photo or PDF uploaded to the organisation's Google Drive, or a pasted https link.
 * Posts its result as the hidden field "receiptLink". Pattern after Watermelon's file-upload blocks,
 * rebuilt on this app's tokens with no extra libraries.
 */
export function ReceiptField({
  uploads,
  error,
  onBusy,
}: {
  /** False until an admin connects Google Drive: then only a link can be pasted. */
  uploads: boolean;
  error?: string | undefined;
  onBusy: (busy: boolean) => void;
}) {
  const input = useRef<HTMLInputElement>(null);
  const [link, setLink] = useState('');
  const [file, setFile] = useState<{ name: string; size: number; preview: string | null } | null>(
    null,
  );
  const [state, setState] = useState<'idle' | 'uploading' | 'done' | 'failed'>('idle');
  const [message, setMessage] = useState('');
  const [drag, setDrag] = useState(false);
  const [paste, setPaste] = useState(!uploads);

  useEffect(
    () => () => {
      if (file?.preview) URL.revokeObjectURL(file.preview);
    },
    [file],
  );

  async function take(f: File | undefined) {
    if (!f) return;
    if (!TYPES.includes(f.type)) return fail('Use a photo (JPG, PNG, WebP) or a PDF.');
    if (f.size > MAX) return fail('That file is over 4 MB. Take a smaller photo or a PDF.');
    setFile({
      name: f.name,
      size: f.size,
      preview: f.type.startsWith('image/') ? URL.createObjectURL(f) : null,
    });
    setState('uploading');
    setMessage('');
    onBusy(true);
    const r = await uploadReceipt(f);
    onBusy(false);
    if (!r.ok) return fail(r.message);
    setLink(r.data.link);
    setState('done');
  }

  function fail(m: string) {
    setState('failed');
    setMessage(m);
    setLink('');
  }

  function clear() {
    setFile(null);
    setLink('');
    setState('idle');
    setMessage('');
    if (input.current) input.current.value = '';
  }

  return (
    <fieldset className="grid gap-2">
      <legend className="mb-1 text-sm font-semibold">Receipt (optional)</legend>
      <input type="hidden" name="receiptLink" value={link} />

      {!paste && !file && (
        <button
          type="button"
          onClick={() => input.current?.click()}
          onDragEnter={(e) => {
            e.preventDefault();
            setDrag(true);
          }}
          onDragOver={(e) => e.preventDefault()}
          onDragLeave={() => setDrag(false)}
          onDrop={(e) => {
            e.preventDefault();
            setDrag(false);
            void take(e.dataTransfer.files[0]);
          }}
          className={`flex min-h-28 w-full flex-col items-center justify-center gap-1 rounded-control border border-dashed px-4 py-5 text-center transition-[background-color,border-color] duration-150 ${drag ? 'border-primary bg-primary/8' : 'border-rule bg-ground/60 hover:border-primary/60 hover:bg-ground'}`}
        >
          <UploadIcon className="size-6 text-primary" />
          <span className="font-semibold text-primary">Upload a photo or PDF</span>
          <span className="text-sm text-muted">Tap to choose or take a photo. Up to 4 MB.</span>
        </button>
      )}
      <input
        ref={input}
        type="file"
        accept="image/jpeg,image/png,image/webp,application/pdf"
        className="sr-only"
        tabIndex={-1}
        aria-hidden="true"
        onChange={(e) => void take(e.target.files?.[0])}
      />

      {file && (
        <div
          className="flex items-center gap-3 rounded-control border border-rule bg-surface p-2"
          aria-live="polite"
        >
          {file.preview ? (
            <img
              src={file.preview}
              alt=""
              className="size-14 rounded-[4px] object-cover outline outline-1 -outline-offset-1 outline-ink/10"
            />
          ) : (
            <span className="grid size-14 place-items-center rounded-[4px] bg-ground text-primary">
              <FileIcon className="size-6" />
            </span>
          )}
          <div className="min-w-0 flex-1">
            <p className="truncate font-semibold">{file.name}</p>
            <p className="flex items-center gap-1 text-sm text-muted">
              {state === 'uploading' && <>Uploading to Google Drive…</>}
              {state === 'done' && (
                <>
                  <CheckIcon className="size-4 text-primary" /> Saved to Google Drive,{' '}
                  {kb(file.size)}
                </>
              )}
              {state === 'failed' && <>Not uploaded</>}
            </p>
          </div>
          <button
            type="button"
            onClick={clear}
            disabled={state === 'uploading'}
            className="min-h-11 rounded-control px-3 font-semibold text-primary hover:bg-ground disabled:opacity-60"
          >
            {state === 'done' ? 'Remove' : 'Change'}
          </button>
        </div>
      )}

      {paste && (
        <input
          type="url"
          inputMode="url"
          aria-label="Receipt link"
          placeholder="https://"
          value={link}
          onChange={(e) => setLink(e.target.value.trim())}
          className={inputClass}
        />
      )}

      {(message || error) && (
        <p role="alert" className="flex items-start gap-1 text-sm font-semibold text-danger">
          <AlertIcon className="mt-0.5 size-4" />
          {message || error}
        </p>
      )}
      {uploads && !file && (
        <button
          type="button"
          onClick={() => {
            setPaste(!paste);
            setLink('');
          }}
          className="justify-self-start text-sm font-semibold text-primary underline underline-offset-4"
        >
          {paste ? 'Upload a file instead' : 'Paste a link instead'}
        </button>
      )}
      {!uploads && (
        <p className="text-sm text-muted">
          File uploads start once an admin connects Google Drive in Settings.
        </p>
      )}
    </fieldset>
  );
}
