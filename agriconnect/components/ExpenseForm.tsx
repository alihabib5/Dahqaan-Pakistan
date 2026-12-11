'use client';

import { useRouter } from 'next/navigation';
import { type SyntheticEvent, useState } from 'react';
import { send, text } from '@/lib/client';
import { buttonClass, Field, inputClass } from './ui';

export function ExpenseForm({ categories, today }: { categories: string[]; today: string }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [fields, setFields] = useState<Record<string, string>>({});
  const [done, setDone] = useState('');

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
    router.refresh();
  }

  return (
    <form onSubmit={submit} className="grid gap-4 sm:grid-cols-2" noValidate>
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
      <Field
        label="Receipt link (optional)"
        error={fields.receiptLink}
        hint="An https:// link, e.g. a photo in Google Drive"
      >
        <input name="receiptLink" type="url" inputMode="url" className={inputClass} />
      </Field>
      <div className="sm:col-span-2">
        <Field label="What it was for" error={fields.description}>
          <input name="description" required maxLength={300} className={inputClass} />
        </Field>
      </div>
      <div className="flex flex-wrap items-center gap-3 sm:col-span-2" aria-live="polite">
        <button className={buttonClass} disabled={busy}>
          {busy ? 'Saving…' : 'Save expense'}
        </button>
        {error && <p className="font-semibold text-danger">{error}</p>}
        {done && <p className="font-semibold text-primary">{done}</p>}
      </div>
    </form>
  );
}
