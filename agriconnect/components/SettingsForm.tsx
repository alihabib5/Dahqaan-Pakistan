'use client';

import { useRouter } from 'next/navigation';
import { type SyntheticEvent, useState } from 'react';
import { send, text } from '@/lib/client';
import type { Settings } from '@/lib/shared/schemas';
import { buttonClass, Field, inputClass } from './ui';

const items = (v: string) =>
  v
    .split(/[\n,]/)
    .map((x) => x.trim())
    .filter(Boolean);

export function SettingsForm({ initial }: { initial: Settings }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [fields, setFields] = useState<Record<string, string>>({});
  const [done, setDone] = useState(false);

  async function submit(e: SyntheticEvent<HTMLFormElement>) {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    const goal = text(f, 'goal').trim();
    setBusy(true);
    const r = await send('PUT', '/api/settings', {
      goal: goal === '' ? null : Number(goal),
      paymentMethods: items(text(f, 'paymentMethods')),
      expenseCategories: items(text(f, 'expenseCategories')),
    });
    setBusy(false);
    setDone(r.ok);
    if (!r.ok) {
      setError(r.message);
      setFields(r.fields);
      return;
    }
    setError('');
    setFields({});
    router.refresh();
  }

  return (
    <form onSubmit={submit} className="grid max-w-xl gap-4" noValidate>
      <Field
        label="Funding goal (whole rupees)"
        error={fields.goal}
        hint="Leave empty if not decided yet"
      >
        <input
          name="goal"
          type="number"
          inputMode="numeric"
          min={1}
          step={1}
          defaultValue={initial.goal ?? ''}
          className={inputClass}
        />
      </Field>
      <Field
        label="Payment methods"
        error={fields.paymentMethods}
        hint="One per line. Cash gets a receipt number automatically."
      >
        <textarea
          name="paymentMethods"
          rows={5}
          defaultValue={initial.paymentMethods.join('\n')}
          className={`${inputClass} py-2`}
        />
      </Field>
      <Field label="Expense categories" error={fields.expenseCategories} hint="One per line">
        <textarea
          name="expenseCategories"
          rows={8}
          defaultValue={initial.expenseCategories.join('\n')}
          className={`${inputClass} py-2`}
        />
      </Field>
      <div className="flex flex-wrap items-center gap-3" aria-live="polite">
        <button className={buttonClass} disabled={busy}>
          {busy ? 'Saving…' : 'Save settings'}
        </button>
        {error && <p className="font-semibold text-danger">{error}</p>}
        {done && <p className="font-semibold text-primary">Saved.</p>}
      </div>
    </form>
  );
}
