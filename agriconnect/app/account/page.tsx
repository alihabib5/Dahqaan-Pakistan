import type { Metadata } from 'next';
import { redirect } from 'next/navigation';
import { AuthCard } from '@/components/AuthCard';
import { PasswordChangeForm } from '@/components/PasswordChangeForm';
import { Callout, quietButtonClass } from '@/components/ui';
import { brand, currentUser } from '@/lib/server/app';
import { ROLE_LABELS } from '@/lib/shared/schemas';

export const metadata: Metadata = { title: 'Your account' };

/** Outside the app shell on purpose: someone who must change a one-time password lands here first. */
export default async function Account() {
  const who = await currentUser();
  if (!who) redirect('/sign-in?returnTo=%2Faccount');
  if (!who.approved) redirect('/waiting');
  return (
    <AuthCard
      brand={await brand()}
      title={who.mustChangePassword ? 'Choose your own password' : 'Your account'}
    >
      {who.mustChangePassword && (
        <Callout>An admin gave you a one-time password. Choose your own to continue.</Callout>
      )}
      <p>
        <strong>{who.name || who.email}</strong>
        <br />
        {who.email}, {ROLE_LABELS[who.role]}
      </p>
      <p className="text-sm text-muted">
        {who.passwordHash
          ? 'You can sign in with this email and your password, or with Google if this is a Google account.'
          : 'You sign in with Google. Set a password to also sign in with your email.'}
      </p>
      <PasswordChangeForm
        hasPassword={who.passwordHash !== ''}
        next={who.mustChangePassword ? '/' : ''}
      />
      {!who.mustChangePassword && (
        <a href="/" className={`${quietButtonClass} w-full`}>
          Back to the dashboard
        </a>
      )}
    </AuthCard>
  );
}
