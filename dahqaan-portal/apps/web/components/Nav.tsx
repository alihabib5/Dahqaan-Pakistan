import { can, type Action, type Actor } from '@dahqaan/shared';
import Link from 'next/link';

interface Item {
  href: string;
  label: string;
  /** Shown when the policy allows this; undefined means every signed-in person. */
  action?: Action;
}

// Destinations arrive with their phases; only pages that exist are listed.
const ITEMS: Item[] = [
  { href: '/', label: 'Dashboard' },
  { href: '/projects', label: 'Projects' },
  { href: '/users', label: 'Users and roles', action: 'user.manage' },
  { href: '/audit', label: 'Audit log', action: 'audit.view' },
  { href: '/settings', label: 'Settings', action: 'org.settings.edit' },
  { href: '/sessions', label: 'Your sessions' },
];

export function navFor(actor: Actor): Item[] {
  return ITEMS.filter((i) => !i.action || can(actor, i.action));
}

export function NavLinks({ actor, current }: { actor: Actor; current: string }) {
  return (
    <ul className="flex flex-col gap-1">
      {navFor(actor).map((item) => {
        const active = item.href === '/' ? current === '/' : current.startsWith(item.href);
        return (
          <li key={item.href}>
            <Link
              href={item.href}
              aria-current={active ? 'page' : undefined}
              className={`flex min-h-11 items-center rounded-control px-3 text-[0.9375rem] transition-colors duration-150 hover:bg-white/10 ${active ? 'bg-white/15 font-semibold' : ''}`}
            >
              {item.label}
            </Link>
          </li>
        );
      })}
    </ul>
  );
}
