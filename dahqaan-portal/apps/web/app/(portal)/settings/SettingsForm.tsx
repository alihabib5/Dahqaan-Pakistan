'use client';

import { MODULE_KEYS, type SettingsDto } from '@dahqaan/shared';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { formText } from '@/components/fields';
import { Button, ErrorText } from '@/components/ui';
import { send } from '@/lib/client-api';
import { MODULES } from '@/lib/labels';

const input = 'min-h-11 w-full rounded-control border border-rule bg-surface px-3 text-base';
const lines = (text: string) =>
  text
    .split('\n')
    .map((l) => l.trim())
    .filter(Boolean);

/**
 * Edits what the team changes day to day. Brand colours, fonts, currency and languages stay as
 * seeded: the brand guide is still a proposal, and Urdu needs a native speaker's check first.
 */
export function SettingsForm({
  settings,
  csrfToken,
}: {
  settings: SettingsDto;
  csrfToken: string;
}) {
  const router = useRouter();
  const [error, setError] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);
  const [busy, setBusy] = useState(false);

  async function submit(form: FormData) {
    setBusy(true);
    setError(null);
    setSaved(false);
    const res = await send('PUT', '/settings', csrfToken, {
      // updatedAt rides along and is ignored by the server.
      ...settings,
      brand: { ...settings.brand, timeZone: formText(form, 'timeZone').trim() },
      paymentMethods: lines(formText(form, 'paymentMethods')),
      expenseCategories: lines(formText(form, 'expenseCategories')),
      modules: form.getAll('modules').filter((m) => typeof m === 'string'),
      publicTransparency: form.get('publicTransparency') === 'on',
      publicDonationForm: form.get('publicDonationForm') === 'on',
    });
    setBusy(false);
    if (!res.ok) return setError(res.message);
    setSaved(true);
    router.refresh();
  }

  return (
    <form
      // onSubmit, not action: a form action clears the fields, losing what was typed when the server refuses it.
      onSubmit={(e) => {
        e.preventDefault();
        void submit(new FormData(e.currentTarget));
      }}
      className="flex max-w-2xl flex-col gap-5"
    >
      <label className="flex flex-col gap-1 text-sm">
        <span className="font-semibold">Payment methods, one per line</span>
        <textarea
          name="paymentMethods"
          rows={5}
          defaultValue={settings.paymentMethods.join('\n')}
          className={`${input} py-2`}
        />
      </label>
      <label className="flex flex-col gap-1 text-sm">
        <span className="font-semibold">Expense categories, one per line</span>
        <textarea
          name="expenseCategories"
          rows={8}
          defaultValue={settings.expenseCategories.join('\n')}
          className={`${input} py-2`}
        />
      </label>
      <label className="flex flex-col gap-1 text-sm">
        <span className="font-semibold">Time zone</span>
        <input
          name="timeZone"
          defaultValue={settings.brand.timeZone}
          className={`${input} sm:w-64`}
        />
      </label>
      <fieldset className="flex flex-col gap-2">
        <legend className="text-sm font-semibold">Modules projects may use</legend>
        <div className="grid gap-2 sm:grid-cols-2">
          {MODULE_KEYS.map((m) => (
            <label
              key={m}
              className="flex min-h-11 items-center gap-3 rounded-control border border-rule px-3"
            >
              <input
                type="checkbox"
                name="modules"
                value={m}
                defaultChecked={settings.modules.includes(m)}
                className="size-5 accent-primary"
              />
              {MODULES[m].label}
            </label>
          ))}
        </div>
      </fieldset>
      <fieldset className="flex flex-col gap-2">
        <legend className="text-sm font-semibold">Public pages (Phase 7)</legend>
        <label className="flex min-h-11 items-center gap-3">
          <input
            type="checkbox"
            name="publicTransparency"
            defaultChecked={settings.publicTransparency}
            className="size-5 accent-primary"
          />
          Show transparency pages
        </label>
        <label className="flex min-h-11 items-center gap-3">
          <input
            type="checkbox"
            name="publicDonationForm"
            defaultChecked={settings.publicDonationForm}
            className="size-5 accent-primary"
          />
          Accept donation reports from the public
        </label>
      </fieldset>
      {error && <ErrorText>{error}</ErrorText>}
      {saved && (
        <p role="status" className="text-sm font-semibold text-primary">
          Settings saved.
        </p>
      )}
      <div>
        <Button type="submit" disabled={busy}>
          {busy ? 'Saving…' : 'Save settings'}
        </Button>
      </div>
    </form>
  );
}
