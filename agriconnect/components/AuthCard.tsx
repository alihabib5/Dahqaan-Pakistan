import type { ReactNode } from 'react';
import { Logo } from './ui';

/** Sign-in, sign-up, waiting and account screens: the brand on a green band, the task in a card. */
export interface Brand {
  orgName: string;
  tagline: string;
  contact: string;
}

export function AuthCard({
  title,
  brand: b,
  children,
}: {
  title: string;
  brand: Brand;
  children: ReactNode;
}) {
  return (
    <div className="grid min-h-dvh lg:grid-cols-[minmax(0,5fr)_minmax(0,6fr)]">
      <header className="bg-primary px-4 pt-[max(1.5rem,env(safe-area-inset-top))] pb-8 text-white sm:px-8 lg:flex lg:flex-col lg:justify-between lg:p-12">
        <div>
          <a
            href="/transparency"
            aria-label={`${b.orgName} public figures`}
            className="inline-block"
          >
            <Logo white />
          </a>
          <p className="mt-8 font-heading text-3xl font-semibold text-white sm:text-4xl">
            AgriConnect
          </p>
          <p className="mt-2 max-w-sm text-lg text-white/85">
            {b.orgName}
            {b.tagline && (
              <>
                <br />
                {b.tagline}
              </>
            )}
          </p>
        </div>
        <p className="mt-8 max-w-sm text-white/85 max-lg:hidden">
          Every donation and expense for AgriConnect, recorded by the team and open to the public.{' '}
          <a href="/transparency" className="font-semibold text-white underline underline-offset-4">
            See the figures
          </a>
        </p>
      </header>
      <main id="main" className="flex items-start justify-center px-4 py-8 sm:px-8 lg:items-center">
        <div className="w-full max-w-md space-y-5">
          <h1 className="text-3xl font-semibold">{title}</h1>
          {children}
          <ul className="flex flex-wrap gap-x-5 text-sm">
            <li>
              <a
                href="/transparency"
                className="inline-flex min-h-11 items-center text-primary underline underline-offset-4"
              >
                Public figures
              </a>
            </li>
            <li>
              <a
                href="/privacy"
                className="inline-flex min-h-11 items-center text-primary underline underline-offset-4"
              >
                Privacy
              </a>
            </li>
            <li>
              <a
                href="/terms"
                className="inline-flex min-h-11 items-center text-primary underline underline-offset-4"
              >
                Terms
              </a>
            </li>
          </ul>
        </div>
      </main>
    </div>
  );
}
