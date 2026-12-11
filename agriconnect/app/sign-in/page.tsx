import type { Metadata } from 'next';
import { redirect } from 'next/navigation';
import { AuthCard } from '@/components/AuthCard';
import { buttonClass, Callout } from '@/components/ui';
import { currentUser, previewMode } from '@/lib/server/app';

export const metadata: Metadata = { title: 'Sign in' };

const MESSAGES: Record<string, string> = {
  SIGN_IN_FAILED: 'Google sign-in did not finish. Please try again.',
  RATE_LIMITED: 'Too many sign-in attempts. Please wait a minute and try again.',
};

export default async function SignIn({
  searchParams,
}: {
  searchParams: Promise<{ error?: string; returnTo?: string }>;
}) {
  const { error, returnTo } = await searchParams;
  if (await currentUser()) redirect('/');
  return (
    <AuthCard title="Sign in to AgriConnect">
      <p>
        Record and review AgriConnect donations and spending. New accounts see nothing until an
        admin approves them.
      </p>
      {error && <Callout tone="danger">{MESSAGES[error] ?? MESSAGES.SIGN_IN_FAILED}</Callout>}
      <a
        href={`/api/auth/start${returnTo ? `?returnTo=${encodeURIComponent(returnTo)}` : ''}`}
        className={`${buttonClass} w-full`}
      >
        Sign in with Google
      </a>
      {previewMode() && (
        <p className="text-sm text-muted">
          Preview:{' '}
          <a className="underline" href="/api/auth/preview?email=admin@example.org">
            sign in as a test admin
          </a>
        </p>
      )}
      <ul className="flex flex-wrap gap-x-5 gap-y-1 text-sm">
        <li>
          <a
            href="/transparency"
            className="font-semibold text-primary underline underline-offset-4"
          >
            See the public figures
          </a>
        </li>
        <li>
          <a href="/privacy" className="text-primary underline underline-offset-4">
            Privacy
          </a>
        </li>
        <li>
          <a href="/terms" className="text-primary underline underline-offset-4">
            Terms
          </a>
        </li>
      </ul>
    </AuthCard>
  );
}
