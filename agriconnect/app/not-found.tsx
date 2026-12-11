import { AuthCard } from '@/components/AuthCard';
import { BRAND_DEFAULTS } from '@/lib/shared/schemas';

export default function NotFound() {
  return (
    <AuthCard brand={BRAND_DEFAULTS} title="Page not found">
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
