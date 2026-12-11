'use client';

import { useRouter } from 'next/navigation';
import { type SyntheticEvent, useState } from 'react';
import { send, text } from '@/lib/client';
import { ReceiptField } from './ReceiptField';
import { buttonClass, Field, inputClass } from './ui';

export function DonationForm({
  methods,
  today,
  uploads,
}: {
  methods: string[];
  today: string;
  uploads: boolean;
}) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [fields, setFields] = useState<Record<string, string>>({});
  const [done, setDone] = useState('');
  const [method, setMethod] = useState(methods[0] ?? '');
  const [anonymous, setAnonymous] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [round, setRound] = useState(0);
  const cash = method.toLowerCase() === 'cash';

  async function submit(e: SyntheticEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = e.currentTarget;
    const f = new FormData(form);
    setBusy(true);
    setDone('');
    const r = await send<{ transactionId: string }>('POST', '/api/donations', {
      date: text(f, 'date'),
      donor: text(f, 'donor'),
      anonymous,
      amount: Number(f.get('amount')),
      paymentMethod: method,
      transactionId: text(f, 'transactionId'),
      notes: text(f, 'notes'),
      receiptLink: text(f, 'receiptLink'),
    });
    setBusy(false);
    if (!r.ok) {
      setError(r.message);
      setFields(r.fields);
      return;
    }
    setError('');
    setFields({});
    setDone(`Saved as Pending (Transaction ID ${r.data.transactionId}). Someone else verifies it.`);
    form.reset();
    setAnonymous(false);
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
      <Field label="Payment method" error={fields.paymentMethod}>
        <select value={method} onChange={(e) => setMethod(e.target.value)} className={inputClass}>
          {methods.map((m) => (
            <option key={m}>{m}</option>
          ))}
        </select>
      </Field>
      <Field
        label="Transaction ID"
        error={fields.transactionId}
        hint={cash ? 'Leave empty: cash gets a receipt number' : 'From the bank or wallet message'}
      >
        <input name="transactionId" autoComplete="off" required={!cash} className={inputClass} />
      </Field>
      <Field label="Donor name" error={fields.donor}>
        <input name="donor" disabled={anonymous} autoComplete="off" className={inputClass} />
      </Field>
      <label className="flex min-h-11 items-center gap-3 self-end">
        <input
          type="checkbox"
          checked={anonymous}
          onChange={(e) => setAnonymous(e.target.checked)}
          className="size-5 accent-primary"
        />
        <span>Anonymous (the name is not saved)</span>
      </label>
      <div className="sm:col-span-2 lg:col-span-1">
        <ReceiptField
          key={round}
          uploads={uploads}
          error={fields.receiptLink}
          onBusy={setUploading}
        />
      </div>
      <div className="sm:col-span-2 lg:col-span-1">
        <Field label="Notes (optional)" error={fields.notes}>
          <textarea name="notes" rows={2} className={`${inputClass} py-2`} />
        </Field>
      </div>
      <div
        className="flex flex-wrap items-center gap-3 sm:col-span-2 lg:col-span-1"
        aria-live="polite"
      >
        <button className={`${buttonClass} max-sm:w-full lg:w-full`} disabled={busy || uploading}>
          {busy ? 'Saving…' : uploading ? 'Waiting for the receipt…' : 'Save donation'}
        </button>
        {error && <p className="font-semibold text-danger">{error}</p>}
        {done && <p className="font-semibold text-primary">{done}</p>}
      </div>
    </form>
  );
}
