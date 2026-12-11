import type { Metadata } from 'next';
import { SettingsForm } from '@/components/SettingsForm';
import { Panel } from '@/components/ui';
import { requirePage, workbook } from '@/lib/server/app';

export const metadata: Metadata = { title: 'Settings' };

export default async function SettingsPage() {
  await requirePage('settings.edit');
  const settings = await workbook().settings();
  return (
    <>
      <div>
        <h1 className="text-3xl font-semibold">Settings</h1>
        <p className="text-muted">
          Saved in the Settings tab of the Google Sheet. Every change is written to the Audit log
          tab.
        </p>
      </div>
      <Panel>
        <SettingsForm initial={settings} />
      </Panel>
    </>
  );
}
