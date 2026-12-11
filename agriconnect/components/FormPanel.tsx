'use client';

import { type ReactNode, useEffect, useRef } from 'react';
import { PlusIcon } from './icons';

/**
 * The "record" form beside a ledger: open on wide screens; on phones it starts closed once there
 * are records, so the ledger is not pushed below a long form. Without scripts it follows startOpen.
 */
export function FormPanel({
  title,
  startOpen,
  children,
}: {
  title: string;
  startOpen: boolean;
  children: ReactNode;
}) {
  const ref = useRef<HTMLDetailsElement>(null);
  useEffect(() => {
    if (ref.current && window.matchMedia('(min-width: 64rem)').matches) ref.current.open = true;
  }, []);
  return (
    <details
      ref={ref}
      open={startOpen}
      className="group rounded-panel border border-rule bg-surface shadow-panel lg:sticky lg:top-24"
    >
      <summary className="flex min-h-14 cursor-pointer list-none items-center gap-3 rounded-panel px-4 font-heading text-lg font-semibold text-primary sm:px-6 [&::-webkit-details-marker]:hidden">
        <span className="grid size-8 place-items-center rounded-full bg-primary text-white transition-transform duration-150 group-open:rotate-45">
          <PlusIcon className="size-4" />
        </span>
        {title}
      </summary>
      <div className="border-t border-rule p-4 sm:p-6">{children}</div>
    </details>
  );
}
