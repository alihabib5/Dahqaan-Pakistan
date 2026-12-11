import { AuthCard } from '@/components/AuthCard';

export default function NotFound() {
  return (
    <AuthCard title="Page not found">
      <p>
        This page does not exist.{' '}
        <a className="font-semibold text-primary underline" href="/">
          Go to the dashboard
        </a>
        .
      </p>
    </AuthCard>
  );
}
