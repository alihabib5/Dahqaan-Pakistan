import { redirect } from 'next/navigation';
import { AuthCard } from '@/components/AuthCard';
import { buttonLinkClass, ErrorText } from '@/components/ui';
import { getMe } from '@/lib/session';
import { PasswordSignIn } from './PasswordSignIn';

const MESSAGES: Record<string, string> = {
  SIGN_IN_FAILED:
    'Google sign-in did not finish. If this email has a password account, use the email form below. Otherwise try again, or ask an admin to check your account.',
  RATE_LIMITED:
    'Too many sign-in attempts from this connection. Please wait a minute and try again.',
};

export default async function SignInPage({
  searchParams,
}: {
  searchParams: Promise<{ error?: string; returnTo?: string }>;
}) {
  const { error, returnTo } = await searchParams;
  if (await getMe()) redirect('/');
  const start = `/api/v1/auth/google/start${returnTo ? `?returnTo=${encodeURIComponent(returnTo)}` : ''}`;
  return (
    <AuthCard title="Sign in to the portal">
      <p>New accounts can see nothing until an admin approves them.</p>
      {error && <ErrorText>{MESSAGES[error] ?? MESSAGES.SIGN_IN_FAILED}</ErrorText>}
      {/* A plain link: sign-in is a full-page redirect to Google and back. */}
      <a href={start} className={buttonLinkClass}>
        Sign in with Google
      </a>
      <p className="text-center text-sm text-muted">or with your email</p>
      <PasswordSignIn returnTo={returnTo} />
      <p className="text-sm">
        New here?{' '}
        <a href="/sign-up" className="font-semibold text-primary underline underline-offset-4">
          Create an account
        </a>
      </p>
    </AuthCard>
  );
}
