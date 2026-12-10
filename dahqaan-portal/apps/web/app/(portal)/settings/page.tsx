import { can, SettingsDtoSchema } from '@dahqaan/shared';
import { ErrorText, Panel } from '@/components/ui';
import { apiGet } from '@/lib/api';
import { requirePortalAccess } from '@/lib/session';
import { SettingsForm } from './SettingsForm';

export default async function SettingsPage() {
  const me = await requirePortalAccess('/settings');
  if (!can({ status: me.user.status, grants: me.user.grants }, 'org.settings.edit')) {
    return (
      <Panel>
        <p>Only a Super Admin or Org Admin can change settings.</p>
      </Panel>
    );
  }
  const res = await apiGet('/settings', SettingsDtoSchema);
  return (
    <div className="flex flex-col gap-6">
      <h1 className="text-[1.75rem] font-semibold">Settings</h1>
      {res.ok ? (
        <>
          <SettingsForm settings={res.data} csrfToken={me.csrfToken} />
          <Panel className="max-w-2xl">
            <h2 className="text-lg font-semibold">Fixed for now</h2>
            <p className="mt-2 text-sm">
              Currency {res.data.currency.code} ({res.data.currency.prefix}). Language: English.
              Brand colours and fonts follow the brand guide, which is still a proposal; they change
              once the team approves it.
            </p>
          </Panel>
        </>
      ) : (
        <ErrorText>Settings could not be loaded. Try again in a minute.</ErrorText>
      )}
    </div>
  );
}
