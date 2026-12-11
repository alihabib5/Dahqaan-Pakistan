import type { ReactNode } from 'react';
import { Logo } from './ui';

export function AuthCard({ title, children }: { title: string; children: ReactNode }) {
  return (
    <main id="main" className="grid min-h-dvh place-items-center p-4">
      <div className="w-full max-w-md space-y-4 rounded-panel border border-rule bg-surface p-6 shadow-[0_1px_2px_rgb(23_33_27/0.06)] sm:p-8">
        <Logo />
        <h1 className="text-2xl font-semibold">{title}</h1>
        {children}
      </div>
    </main>
  );
}
