'use client';

import { useRouter } from 'next/navigation';
import { type SyntheticEvent, useState } from 'react';
import { send, text } from '@/lib/client';
import { ReceiptField } from './ReceiptField';
import { buttonClass, Field, inputClass } from './ui';

export function ExpenseForm({
  categories,
  today,
  uploads,
}: {
  categories: string[];
  today: string;
  uploads: boolean;
}) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [fields, setFields] = useState<Record<string, string>>({});
  const [done, setDone] = useState('');
  const [uploading, setUploading] = useState(false);
  const [round, setRound] = useState(0);

  async function submit(e: SyntheticEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = e.currentTarget;
    const f = new FormData(form);
    setBusy(true);
    setDone('');
    const r = await send('POST', '/api/expenses', {
      date: text(f, 'date'),
      category: text(f, 'category'),
      description: text(f, 'description'),
      amount: Number(f.get('amount')),
      receiptLink: text(f, 'receiptLink').trim(),
    });
    setBusy(false);
    if (!r.ok) {
      setError(r.message);
      setFields(r.fields);
      return;
    }
    setError('');
    setFields({});
    setDone('Expense saved.');
    form.reset();
    setRound(round + 1);
    router.refresh();
  }

  return (
    <form onSubmit={submit} className="grid gap-4 sm:grid-cols-2 lg:grid-cols-1" noValidate>
      <Field label="Date" error={fields.date}>
        <input name="date" type="date" required defaultValue={today} className={inputClass} />
      </Field>
      <Field label="Amount (whole rupees)" error={fields.amount}>
        <input
          name="amount"
          type="number"
          inputMode="numeric"
          min={1}
          step={1}
          required
          className={inputClass}
        />
      </Field>
      <Field label="Category" error={fields.category}>
        <select name="category" className={inputClass}>
          {categories.map((c) => (
            <option key={c}>{c}</option>
          ))}
        </select>
      </Field>
      <Field label="What it was for" error={fields.description}>
        <input name="description" required maxLength={300} className={inputClass} />
      </Field>
      <div className="sm:col-span-2 lg:col-span-1">
        <ReceiptField
          key={round}
          uploads={uploads}
          error={fields.receiptLink}
          onBusy={setUploading}
        />
      </div>
      <div
        className="flex flex-wrap items-center gap-3 sm:col-span-2 lg:col-span-1"
        aria-live="polite"
      >
        <button className={`${buttonClass} max-sm:w-full lg:w-full`} disabled={busy || uploading}>
          {busy ? 'Saving…' : uploading ? 'Waiting for the receipt…' : 'Save expense'}
        </button>
        {error && <p className="font-semibold text-danger">{error}</p>}
        {done && <p className="font-semibold text-primary">{done}</p>}
      </div>
    </form>
  );
}
