import type { Metadata } from 'next';
import { redirect } from 'next/navigation';
import { AuthCard } from '@/components/AuthCard';
import { PasswordForms } from '@/components/PasswordForms';
import { Callout, quietButtonClass } from '@/components/ui';
import { brand, currentUser, previewMode } from '@/lib/server/app';
import { safeReturnTo } from '@/lib/server/tokens';

export const metadata: Metadata = { title: 'Sign in' };

const MESSAGES: Record<string, string> = {
  SIGN_IN_FAILED: 'Google sign-in did not finish. Please try again.',
  RATE_LIMITED: 'Too many sign-in attempts. Please wait a minute and try again.',
};

function GoogleMark() {
  // Google's "G" as Google publishes it; its colours are tokens in globals.css.
  return (
    <svg viewBox="0 0 48 48" aria-hidden="true" className="size-5">
      <path
        className="fill-g-red"
        d="M24 9.5c3.5 0 6.6 1.2 9.1 3.6l6.8-6.8C35.8 2.4 30.3 0 24 0 14.6 0 6.6 5.4 2.7 13.3l7.9 6.1C12.5 13.6 17.8 9.5 24 9.5z"
      />
      <path
        className="fill-g-blue"
        d="M46.1 24.5c0-1.6-.1-3.1-.4-4.5H24v9h12.4c-.5 2.9-2.2 5.3-4.6 6.9l7.4 5.7c4.3-4 6.9-9.9 6.9-17.1z"
      />
      <path
        className="fill-g-yellow"
        d="M10.6 28.6c-.5-1.4-.8-3-.8-4.6s.3-3.2.8-4.6l-7.9-6.1C1 16.6 0 20.2 0 24s1 7.4 2.7 10.7l7.9-6.1z"
      />
      <path
        className="fill-g-green"
        d="M24 48c6.5 0 11.9-2.1 15.9-5.8l-7.4-5.7c-2.1 1.4-4.8 2.3-8.5 2.3-6.2 0-11.5-4.1-13.4-9.9l-7.9 6.1C6.6 42.6 14.6 48 24 48z"
      />
    </svg>
  );
}

export default async function SignIn({
  searchParams,
}: {
  searchParams: Promise<{ error?: string; returnTo?: string }>;
}) {
  const { error, returnTo } = await searchParams;
  if (await currentUser()) redirect('/');
  const back = safeReturnTo(returnTo);
  return (
    <AuthCard brand={await brand()} title="Sign in to AgriConnect">
      {error && <Callout tone="danger">{MESSAGES[error] ?? MESSAGES.SIGN_IN_FAILED}</Callout>}
      <a
        href={`/api/auth/start${back !== '/' ? `?returnTo=${encodeURIComponent(back)}` : ''}`}
        className={`${quietButtonClass} w-full gap-3`}
      >
        <GoogleMark />
        Continue with Google
      </a>
      <p className="flex items-center gap-3 text-sm text-muted before:h-px before:flex-1 before:bg-rule after:h-px after:flex-1 after:bg-rule">
        or with email
      </p>
      <PasswordForms returnTo={back} />
      {previewMode() && (
        <p className="text-sm text-muted">
          Preview:{' '}
          <a className="underline" href="/api/auth/preview?email=admin@example.org">
            sign in as a test admin
          </a>
        </p>
      )}
    </AuthCard>
  );
}
