import type { InputHTMLAttributes } from 'react';

/** A text field's value; files and missing fields read as empty. */
export const formText = (form: FormData, name: string): string => {
  const value = form.get(name);
  return typeof value === 'string' ? value : '';
};

/** Labelled text input used by the sign-in and sign-up forms. */
export function Field({
  label,
  ...props
}: { label: string } & InputHTMLAttributes<HTMLInputElement>) {
  return (
    <label className="flex flex-col gap-1 text-sm">
      <span className="font-semibold">{label}</span>
      <input
        {...props}
        className="min-h-11 w-full rounded-control border border-rule bg-surface px-3 text-base"
      />
    </label>
  );
}
