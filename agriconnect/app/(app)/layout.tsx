import { headers } from 'next/headers';
import type { ReactNode } from 'react';
import { Logo } from '@/components/ui';
import { requirePage } from '@/lib/server/app';
import { type Action, can } from '@/lib/shared/access';
import { ROLE_LABELS } from '@/lib/shared/schemas';

const NAV: { href: string; label: string; need: Action }[] = [
  { href: '/', label: 'Dashboard', need: 'dashboard.view' },
  { href: '/donations', label: 'Donations', need: 'dashboard.view' },
  { href: '/expenses', label: 'Expenses', need: 'dashboard.view' },
  { href: '/users', label: 'People', need: 'users.manage' },
  { href: '/settings', label: 'Settings', need: 'settings.edit' },
];

export default async function AppLayout({ children }: { children: ReactNode }) {
  const who = await requirePage('dashboard.view');
  const path = (await headers()).get('x-pathname') ?? '/';
  return (
    <div className="min-h-dvh md:grid md:grid-cols-[15rem_1fr]">
      <header className="bg-primary text-white md:min-h-dvh">
        <div className="flex items-center justify-between gap-3 p-4 md:block">
          <Logo white />
          <p className="font-heading text-lg font-semibold md:mt-3">AgriConnect</p>
        </div>
        <nav aria-label="Main" className="overflow-x-auto px-2 pb-3 md:px-3">
          <ul className="flex gap-1 md:flex-col">
            {NAV.filter((n) => can(who, n.need)).map((n) => {
              const active = n.href === '/' ? path === '/' : path.startsWith(n.href);
              return (
                <li key={n.href}>
                  <a
                    href={n.href}
                    aria-current={active ? 'page' : undefined}
                    className={`block whitespace-nowrap rounded-control px-3 py-2 font-semibold ${active ? 'bg-white text-primary' : 'text-white hover:bg-white/10'}`}
                  >
                    {n.label}
                  </a>
                </li>
              );
            })}
            <li>
              <a
                href="/transparency"
                className="block whitespace-nowrap rounded-control px-3 py-2 text-white/90 hover:bg-white/10"
              >
                Public page ↗
              </a>
            </li>
          </ul>
        </nav>
        <div className="hidden border-t border-white/15 p-4 text-sm md:block">
          <p className="truncate font-semibold">{who.name || who.email}</p>
          <p className="text-white/80">{ROLE_LABELS[who.role]}</p>
          <form action="/api/auth/sign-out" method="post" className="mt-3">
            <button className="min-h-11 rounded-control border border-white/60 px-3 font-semibold hover:bg-white/10">
              Sign out
            </button>
          </form>
        </div>
      </header>
      <main id="main" className="mx-auto w-full max-w-6xl space-y-6 p-4 sm:p-6">
        {children}
        <form action="/api/auth/sign-out" method="post" className="md:hidden">
          <p className="text-sm text-muted">
            Signed in as {who.email} ({ROLE_LABELS[who.role]})
          </p>
          <button className="mt-2 min-h-11 rounded-control border border-rule px-3 font-semibold text-primary">
            Sign out
          </button>
        </form>
      </main>
    </div>
  );
}
