import { redirect } from 'next/navigation';
import { AuthCard } from '@/components/AuthCard';
import { SignOutButton } from '@/components/SignOutButton';
import { getMe } from '@/lib/session';

export default async function PendingPage() {
  const me = await getMe();
  if (!me) redirect('/sign-in');
  if (me.user.status === 'approved') redirect('/');
  const suspended = me.user.status === 'suspended';
  return (
    <AuthCard title={suspended ? 'This account is suspended' : 'Waiting for approval'}>
      <p>
        {suspended
          ? 'Ask an admin at Dahqaan Pakistan if you think this is a mistake.'
          : `You are signed in as ${me.user.email}. An admin needs to approve your account and give you a role before you can see any project. You can close this page; sign in again later.`}
      </p>
      <SignOutButton csrfToken={me.csrfToken} />
    </AuthCard>
  );
}
