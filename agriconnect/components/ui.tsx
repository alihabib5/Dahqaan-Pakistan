import type { ReactNode } from 'react';

export const buttonClass =
  'inline-flex min-h-11 items-center justify-center gap-2 rounded-control bg-primary px-4 font-semibold text-white transition-[background-color,transform] duration-150 hover:bg-[#0a5c30] active:scale-[0.97] disabled:opacity-60';
export const quietButtonClass =
  'inline-flex min-h-11 items-center justify-center rounded-control border border-rule bg-surface px-4 font-semibold text-primary transition-[background-color,transform] duration-150 hover:bg-ground active:scale-[0.97] disabled:opacity-60';
export const inputClass =
  'min-h-11 w-full rounded-control border border-rule bg-surface px-3 text-ink outline-none focus-visible:border-primary';

export function Panel({
  title,
  children,
  actions,
}: {
  title?: string;
  children: ReactNode;
  actions?: ReactNode;
}) {
  return (
    <section className="rounded-panel border border-rule bg-surface p-4 shadow-[0_1px_2px_rgb(23_33_27/0.06)] sm:p-6">
      {(title ?? actions) && (
        <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
          {title && <h2 className="text-lg font-semibold">{title}</h2>}
          {actions}
        </div>
      )}
      {children}
    </section>
  );
}

export function Stat({
  label,
  value,
  note,
  strong,
}: {
  label: string;
  value: string;
  note?: string;
  strong?: boolean;
}) {
  return (
    <div
      className={`rounded-panel border p-4 ${strong ? 'border-primary bg-primary text-white' : 'border-rule bg-surface'}`}
    >
      <p className={`text-sm ${strong ? 'text-white/85' : 'text-muted'}`}>{label}</p>
      <p
        className={`mt-1 font-heading text-2xl font-semibold ${strong ? 'text-white' : 'text-primary'}`}
      >
        {value}
      </p>
      {note && <p className={`mt-1 text-sm ${strong ? 'text-white/85' : 'text-muted'}`}>{note}</p>}
    </div>
  );
}

export function Empty({ children }: { children: ReactNode }) {
  return (
    <p className="rounded-control border border-dashed border-rule p-6 text-center text-muted">
      {children}
    </p>
  );
}

export function Field({
  label,
  error,
  children,
  hint,
}: {
  label: string;
  error?: string | undefined;
  hint?: string;
  children: ReactNode;
}) {
  return (
    <label className="grid gap-1">
      <span className="text-sm font-semibold">{label}</span>
      {children}
      {hint && !error && <span className="text-sm text-muted">{hint}</span>}
      {error && <span className="text-sm font-semibold text-danger">{error}</span>}
    </label>
  );
}

export function StatusBadge({ status }: { status: string }) {
  const tone =
    status === 'Verified' || status === 'Recorded'
      ? 'bg-primary/10 text-primary'
      : status === 'Pending'
        ? 'bg-highlight/30 text-ink'
        : 'bg-ink/10 text-muted line-through';
  return (
    <span className={`inline-block rounded-full px-2 py-0.5 text-sm font-semibold ${tone}`}>
      {status}
    </span>
  );
}

export function Logo({ white = false }: { white?: boolean }) {
  // The supplied logo file, unaltered (CLAUDE.md).
  return (
    <img
      src={white ? '/brand/dahqaan-full-white.png' : '/brand/dahqaan-full-green.png'}
      alt="Dahqaan Pakistan"
      className="h-10 w-auto"
    />
  );
}

/** A filled bar. SVG attributes, not inline styles, so the strict security policy allows it. */
export function Bar({
  percent,
  label,
  tall = false,
}: {
  percent: number;
  label?: string;
  tall?: boolean;
}) {
  const p = Math.max(0, Math.min(100, percent));
  return (
    <svg
      className={`block w-full ${tall ? 'h-3' : 'h-2'}`}
      role={label ? 'img' : undefined}
      aria-label={label}
      aria-hidden={label ? undefined : true}
      preserveAspectRatio="none"
    >
      <rect width="100%" height="100%" rx="4" className="fill-rule" />
      <rect width={`${String(p)}%`} height="100%" rx="4" className="fill-primary" />
    </svg>
  );
}
