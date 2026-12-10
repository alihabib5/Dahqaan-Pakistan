import { ROLE_LABELS } from '@dahqaan/shared';
import { headers } from 'next/headers';
import type { ReactNode } from 'react';
import { NavLinks } from '@/components/Nav';
import { SignOutButton } from '@/components/SignOutButton';
import { requirePortalAccess } from '@/lib/session';
import logo from '@/public/brand/dahqaan-full-white.png';

export default async function PortalLayout({ children }: { children: ReactNode }) {
  const path = (await headers()).get('x-pathname') ?? '/';
  const me = await requirePortalAccess(path);
  const actor = { status: me.user.status, grants: me.user.grants };
  const roles =
    [...new Set(me.user.grants.map((g) => ROLE_LABELS[g.role]))].join(', ') || 'No role yet';

  const sidebar = (
    <nav aria-label="Main" className="flex h-full flex-col gap-6 bg-primary p-4 text-white">
      <img
        src={logo.src}
        width={logo.width}
        height={logo.height}
        alt="Dahqaan Pakistan"
        className="h-auto w-32"
      />
      <NavLinks actor={actor} current={path} />
      <div className="mt-auto flex flex-col gap-2 border-t border-white/20 pt-4 text-sm">
        <p className="font-semibold break-words">{me.user.name}</p>
        <p className="text-white/80">{roles}</p>
        <SignOutButton csrfToken={me.csrfToken} variant="onPrimary" />
      </div>
    </nav>
  );

  return (
    <div className="min-h-dvh lg:grid lg:grid-cols-[15rem_minmax(0,1fr)]">
      {/* Under 60rem the sidebar folds into a menu; no script needed. */}
      <details className="group bg-primary text-white lg:hidden">
        <summary className="flex min-h-12 cursor-pointer list-none items-center justify-between px-4 font-semibold">
          <span>Dahqaan Pakistan Portal</span>
          <span className="group-open:hidden">Menu</span>
          <span className="hidden group-open:inline">Close</span>
        </summary>
        {sidebar}
      </details>
      <aside className="sticky top-0 hidden h-dvh lg:block">{sidebar}</aside>
      <main id="main" className="mx-auto w-full max-w-6xl px-5 py-8">
        {children}
      </main>
    </div>
  );
}
