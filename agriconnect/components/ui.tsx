import type { ReactNode } from 'react';

export const buttonClass =
  'inline-flex min-h-11 items-center justify-center gap-2 rounded-control bg-primary px-4 font-semibold text-white transition-[background-color,transform] duration-150 hover:bg-primary/90 active:scale-[0.97] disabled:opacity-60';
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
    <section className="rounded-panel border border-rule bg-surface p-4 shadow-panel sm:p-6">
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

/** One figure in a stat strip: label, value, a plain note. Lives inside <StatStrip>. */
export function Stat({
  label,
  value,
  note,
  strong,
  children,
}: {
  label: string;
  value: string;
  note?: string;
  strong?: boolean;
  children?: ReactNode;
}) {
  return (
    <div className="min-w-0 border-rule p-4 max-sm:not-first:border-t sm:p-5 sm:nth-[n+3]:border-t sm:even:border-l lg:nth-[n+3]:border-t-0 lg:not-first:border-l">
      <dt className="text-sm text-muted">{label}</dt>
      <dd
        className={`mt-1 font-heading font-semibold break-words text-primary ${strong ? 'text-3xl' : 'text-2xl'}`}
      >
        {value}
      </dd>
      {note && <dd className="mt-1 text-sm text-muted">{note}</dd>}
      {children}
    </div>
  );
}

export function StatStrip({ children }: { children: ReactNode }) {
  return (
    <dl className="grid rounded-panel border border-rule bg-surface shadow-panel sm:grid-cols-2 lg:grid-cols-4">
      {children}
    </dl>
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
  onDark = false,
}: {
  percent: number;
  label?: string;
  tall?: boolean;
  onDark?: boolean;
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
      <rect width="100%" height="100%" rx="4" className={onDark ? 'fill-white/20' : 'fill-rule'} />
      <rect
        width={`${String(p)}%`}
        height="100%"
        rx="4"
        className={onDark ? 'fill-highlight' : 'fill-primary'}
      />
    </svg>
  );
}

/** A screen's title, one line on what it holds, and its main action. */
export function PageHead({
  title,
  lede,
  action,
}: {
  title: string;
  lede: string;
  action?: ReactNode;
}) {
  return (
    <div className="flex flex-wrap items-end justify-between gap-x-6 gap-y-3">
      <div className="min-w-0 max-w-2xl">
        <h1 className="text-[1.75rem] leading-tight font-semibold sm:text-3xl">{title}</h1>
        <p className="mt-1 text-muted">{lede}</p>
      </div>
      {action}
    </div>
  );
}

/** A note that needs attention, tinted, not shouting. */
export function Callout({
  children,
  tone = 'notice',
}: {
  children: ReactNode;
  tone?: 'notice' | 'danger';
}) {
  return (
    <p
      role={tone === 'danger' ? 'alert' : undefined}
      className={`rounded-control px-4 py-3 ${tone === 'danger' ? 'bg-danger/10 font-semibold text-danger' : 'bg-highlight/25 text-ink'}`}
    >
      {children}
    </p>
  );
}

/**
 * A ledger: a real table on wide screens; under 48rem each row stacks as a labelled card
 * (cells carry data-label, shown before the value).
 */
export const ledger = {
  table: 'w-full border-collapse text-left max-md:block',
  head: 'text-sm text-muted max-md:sr-only',
  th: 'py-2 pr-4 font-semibold whitespace-nowrap last:pr-0',
  body: 'max-md:block',
  row: 'border-t border-rule align-top max-md:grid max-md:grid-cols-2 max-md:gap-x-4 max-md:gap-y-3 max-md:py-4',
  cell: 'py-3 pr-4 last:pr-0 max-md:p-0 max-md:before:block max-md:before:text-sm max-md:before:text-muted max-md:before:content-[attr(data-label)]',
  wide: 'max-md:col-span-2',
};
