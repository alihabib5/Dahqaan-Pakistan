import type { ReactNode } from 'react';
import logo from '@/public/brand/dahqaan-full-green.png';

/** Centred card for the signed-out and in-between steps. */
export function AuthCard({ title, children }: { title: string; children: ReactNode }) {
  return (
    <main
      id="main"
      className="mx-auto flex min-h-dvh w-full max-w-md flex-col justify-center gap-6 px-5 py-10"
    >
      {/* A plain img: next/image adds an inline style that our strict CSP blocks. */}
      <img
        src={logo.src}
        width={logo.width}
        height={logo.height}
        alt="Dahqaan Pakistan"
        className="h-auto w-40"
      />
      <div className="flex flex-col gap-4 rounded-panel border border-rule bg-surface p-6">
        <h1 className="text-[1.75rem] leading-tight font-semibold">{title}</h1>
        {children}
      </div>
    </main>
  );
}
