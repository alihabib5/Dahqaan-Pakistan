import type { ReactNode } from 'react';
import type { Brand } from './AuthCard';
import { Logo } from './ui';

const link = 'font-semibold text-primary underline underline-offset-4';

/** The contact from Settings, or the organisation's public pages when none is set. */
export function Contact({ brand: { orgName, contact } }: { brand: Brand }) {
  if (contact.startsWith('https://'))
    return (
      <a className={link} href={contact} rel="noopener noreferrer">
        {orgName}
      </a>
    );
  if (contact)
    return (
      <>
        {orgName} at{' '}
        <a className={link} href={`mailto:${contact}`}>
          {contact}
        </a>
      </>
    );
  return (
    <>
      {orgName} on{' '}
      <a
        className={link}
        href="https://www.linkedin.com/company/dahqaanpakistan/"
        rel="noopener noreferrer"
      >
        LinkedIn
      </a>{' '}
      or{' '}
      <a
        className={link}
        href="https://www.instagram.com/dahqaanpakistan/"
        rel="noopener noreferrer"
      >
        Instagram
      </a>
    </>
  );
}

export function LegalPage({
  title,
  updated,
  children,
}: {
  title: string;
  updated: string;
  children: ReactNode;
}) {
  return (
    <main id="main" className="mx-auto max-w-3xl space-y-6 p-4 sm:p-8">
      <a href="/transparency" aria-label="AgriConnect public page">
        <Logo />
      </a>
      <div>
        <h1 className="text-3xl font-semibold">{title}</h1>
        <p className="text-muted">AgriConnect by Dahqaan Pakistan. Last updated {updated}.</p>
      </div>
      <div className="space-y-5 rounded-panel border border-rule bg-surface p-4 sm:p-8 [&_h2]:mt-2 [&_h2]:text-xl [&_h2]:font-semibold [&_li]:ml-5 [&_li]:list-disc [&_ul]:space-y-1">
        {children}
      </div>
      <footer className="flex flex-wrap gap-4 text-sm">
        <a className="text-primary underline" href="/transparency">
          Public figures
        </a>
        <a className="text-primary underline" href="/privacy">
          Privacy policy
        </a>
        <a className="text-primary underline" href="/terms">
          Terms of use
        </a>
        <a className="text-primary underline" href="/sign-in">
          Team sign-in
        </a>
      </footer>
    </main>
  );
}
