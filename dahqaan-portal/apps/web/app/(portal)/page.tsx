import { Panel } from '@/components/ui';
import { requirePortalAccess } from '@/lib/session';

export default async function DashboardPage() {
  const me = await requirePortalAccess('/');
  return (
    <div className="flex flex-col gap-6">
      <h1 className="text-[1.75rem] font-semibold">Dashboard</h1>
      <Panel>
        <h2 className="text-lg font-semibold">No projects to show yet</h2>
        <p className="mt-2 max-w-prose">
          {me.user.grants.length === 0
            ? 'Your account is approved but has no role yet. An admin can give you one under Users and roles.'
            : 'Projects, money and reports are being added to the portal in the next phases. Figures will appear here once projects are set up.'}
        </p>
      </Panel>
    </div>
  );
}
