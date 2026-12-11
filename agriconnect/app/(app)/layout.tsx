import { headers } from 'next/headers';
import type { ReactNode } from 'react';
import { MenuIcon } from '@/components/icons';
import { Logo } from '@/components/ui';
import { requirePage } from '@/lib/server/app';
import { type Action, can } from '@/lib/shared/access';
import { ROLE_LABELS } from '@/lib/shared/schemas';

const NAV: { href: string; label: string; need: Action }[] = [
  { href: '/', label: 'Dashboard', need: 'dashboard.view' },
  { href: '/donations', label: 'Donations', need: 'dashboard.view' },
  { href: '/expenses', label: 'Expenses', need: 'dashboard.view' },
  { href: '/users', label: 'People', need: 'users.manage' },
  { href: '/audit', label: 'Audit log', need: 'audit.view' },
  { href: '/settings', label: 'Settings', need: 'settings.edit' },
];

const signOut = (wide: boolean) => (
  <form action="/api/auth/sign-out" method="post">
    <button
      className={`min-h-11 rounded-control border border-white/50 px-4 font-semibold whitespace-nowrap text-white transition-[background-color] duration-150 hover:bg-white/10 active:bg-white/15 ${wide ? '' : 'w-full'}`}
    >
      Sign out
    </button>
  </form>
);

export default async function AppLayout({ children }: { children: ReactNode }) {
  const who = await requirePage('dashboard.view');
  const path = (await headers()).get('x-pathname') ?? '/';
  const links = NAV.filter((n) => can(who, n.need)).map((n) => ({
    ...n,
    active: n.href === '/' ? path === '/' : path.startsWith(n.href),
  }));
  const linkClass = (active: boolean) =>
    `flex min-h-11 items-center rounded-control px-3 font-semibold whitespace-nowrap transition-[background-color] duration-150 ${active ? 'bg-white text-primary' : 'text-white hover:bg-white/10'}`;
  const person = (
    <a
      href="/account"
      className="block min-w-0 rounded-control px-2 py-1 text-sm leading-tight hover:bg-white/10"
    >
      <span className="block truncate font-semibold text-white">{who.name || who.email}</span>
      <span className="block text-white/80">{ROLE_LABELS[who.role]}, your account</span>
    </a>
  );

  return (
    <div className="min-h-dvh">
      <header className="sticky top-0 z-20 bg-primary pt-[env(safe-area-inset-top)] text-white shadow-bar">
        <div className="mx-auto flex min-h-16 max-w-6xl items-center gap-4 px-[max(1rem,env(safe-area-inset-left))]">
          <a href="/" className="flex shrink-0 items-center gap-3 rounded-control">
            <Logo white />
            <span className="font-heading text-lg font-semibold">AgriConnect</span>
          </a>

          {/* Wide screens (1280 px and up): every destination in the bar. */}
          <nav aria-label="Main" className="ml-4 hidden xl:block">
            <ul className="flex gap-1">
              {links.map((n) => (
                <li key={n.href}>
                  <a
                    href={n.href}
                    aria-current={n.active ? 'page' : undefined}
                    className={linkClass(n.active)}
                  >
                    {n.label}
                  </a>
                </li>
              ))}
            </ul>
          </nav>
          <div className="ml-auto hidden items-center gap-4 xl:flex">
            {person}
            {signOut(true)}
          </div>

          {/* Phones and tablets: a menu that works without scripts. */}
          <details className="group ml-auto xl:hidden">
            <summary className="flex min-h-11 cursor-pointer list-none items-center gap-2 rounded-control border border-white/50 px-3 font-semibold transition-[background-color] duration-150 hover:bg-white/10 [&::-webkit-details-marker]:hidden">
              <MenuIcon />
              Menu
            </summary>
            <div className="absolute inset-x-0 top-full border-t border-white/15 bg-primary px-4 pt-2 pb-[max(1rem,env(safe-area-inset-bottom))] shadow-drop">
              <nav aria-label="Main">
                <ul className="mx-auto grid max-w-6xl gap-1 sm:grid-cols-2">
                  {links.map((n) => (
                    <li key={n.href}>
                      <a
                        href={n.href}
                        aria-current={n.active ? 'page' : undefined}
                        className={linkClass(n.active)}
                      >
                        {n.label}
                      </a>
                    </li>
                  ))}
                  <li>
                    <a href="/transparency" className={linkClass(false)}>
                      Public page
                    </a>
                  </li>
                </ul>
              </nav>
              <div className="mx-auto mt-3 flex max-w-6xl items-center justify-between gap-4 border-t border-white/15 pt-3">
                {person}
                {signOut(true)}
              </div>
            </div>
          </details>
        </div>
      </header>
      <main
        id="main"
        className="mx-auto w-full max-w-6xl space-y-6 px-[max(1rem,env(safe-area-inset-left))] py-6 sm:space-y-8 sm:py-8"
      >
        {children}
      </main>
      <footer className="mx-auto max-w-6xl px-4 pb-8 text-sm text-muted">
        <a href="/transparency" className="font-semibold text-primary underline underline-offset-4">
          Public page
        </a>
        <span className="mx-2" aria-hidden="true">
          /
        </span>
        <a href="/privacy" className="underline underline-offset-4">
          Privacy
        </a>
        <span className="mx-2" aria-hidden="true">
          /
        </span>
        <a href="/terms" className="underline underline-offset-4">
          Terms
        </a>
      </footer>
    </div>
  );
}
