import type { ButtonHTMLAttributes, ReactNode } from 'react';

type Variant = 'primary' | 'secondary' | 'danger' | 'onPrimary';

const VARIANTS: Record<Variant, string> = {
  primary: 'bg-primary text-white hover:brightness-110 active:brightness-95',
  secondary: 'border border-primary text-primary bg-surface hover:bg-ground',
  danger: 'border border-danger text-danger bg-surface hover:bg-ground',
  /** For use on the green sidebar. */
  onPrimary: 'border border-white/70 text-white hover:bg-white/10',
};

/** The one button: 40 px tall, 44 px touch target, all states styled. */
export function Button({
  variant = 'primary',
  className = '',
  ...props
}: ButtonHTMLAttributes<HTMLButtonElement> & { variant?: Variant }) {
  return (
    <button
      {...props}
      className={`inline-flex min-h-10 min-w-11 items-center justify-center gap-2 rounded-control px-4 text-sm font-semibold transition-[filter,background-color] duration-150 disabled:cursor-not-allowed disabled:opacity-50 ${VARIANTS[variant]} ${className}`}
    />
  );
}

export const buttonLinkClass =
  'inline-flex min-h-10 items-center justify-center rounded-control bg-primary px-4 text-sm font-semibold text-white transition-[filter] duration-150 hover:brightness-110';

export function Panel({ children, className = '' }: { children: ReactNode; className?: string }) {
  return (
    <section className={`rounded-panel border border-rule bg-surface p-5 ${className}`}>
      {children}
    </section>
  );
}

/** Errors are announced to screen readers as they appear. */
export function ErrorText({ children }: { children: ReactNode }) {
  return (
    <p role="alert" className="text-sm text-danger">
      {children}
    </p>
  );
}
