import { redirect } from 'next/navigation';
import { AuthCard } from '@/components/AuthCard';
import { getMe } from '@/lib/session';
import { SignUpForm } from './SignUpForm';

export default async function SignUpPage() {
  if (await getMe()) redirect('/');
  return (
    <AuthCard title="Create an account">
      <p>
        An admin approves every new account before it can see any project. A long phrase you can
        remember makes a good password.
      </p>
      <SignUpForm />
      <p className="text-sm">
        Already have an account?{' '}
        <a href="/sign-in" className="font-semibold text-primary underline underline-offset-4">
          Sign in
        </a>
      </p>
    </AuthCard>
  );
}
