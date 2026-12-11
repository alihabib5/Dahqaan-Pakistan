import type { Metadata } from 'next';
import { redirect } from 'next/navigation';
import { AuthCard } from '@/components/AuthCard';
import { quietButtonClass } from '@/components/ui';
import { brand, currentUser } from '@/lib/server/app';

export const metadata: Metadata = { title: 'Waiting for approval' };

export default async function Waiting() {
  const who = await currentUser();
  if (!who) redirect('/sign-in');
  if (who.approved) redirect('/');
  return (
    <AuthCard brand={await brand()} title="Waiting for approval">
      <p>
        You are signed in as <strong>{who.email}</strong>. An admin has to approve your account
        before you can see anything. Ask them to open People in AgriConnect.
      </p>
      <form action="/api/auth/sign-out" method="post">
        <button className={quietButtonClass}>Sign out</button>
      </form>
    </AuthCard>
  );
}
