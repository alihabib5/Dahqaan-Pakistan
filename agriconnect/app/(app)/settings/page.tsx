import type { Metadata } from 'next';
import { SettingsForm } from '@/components/SettingsForm';
import { CheckIcon } from '@/components/icons';
import { buttonClass, Callout, PageHead, Panel, quietButtonClass } from '@/components/ui';
import { previewMode, receiptStore, requirePage, workbook } from '@/lib/server/app';

export const metadata: Metadata = { title: 'Settings' };

const DRIVE_RESULT: Record<string, { text: string; tone: 'notice' | 'danger' }> = {
  connected: { text: 'Google Drive is connected. Receipts can be uploaded now.', tone: 'notice' },
  'not-granted': {
    text: 'Google did not give access to Drive. Try again and tick the Drive box on Google’s screen.',
    tone: 'danger',
  },
  refused: { text: 'Only an admin can connect Google Drive.', tone: 'danger' },
  failed: { text: 'Connecting Google Drive did not finish. Try again.', tone: 'danger' },
};

export default async function SettingsPage({
  searchParams,
}: {
  searchParams: Promise<{ drive?: string }>;
}) {
  await requirePage('settings.edit');
  const [settings, store] = await Promise.all([workbook().settings(), receiptStore()]);
  const result = DRIVE_RESULT[(await searchParams).drive ?? ''];
  return (
    <>
      <PageHead
        title="Settings"
        lede="Saved in the Settings tab of the Google Sheet. Every change is written to the Audit log tab."
      />
      {result && <Callout tone={result.tone}>{result.text}</Callout>}
      <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,1fr)_22rem]">
        <Panel title="Goal and lists">
          <SettingsForm initial={settings} />
        </Panel>
        <Panel title="Receipt storage">
          {store ? (
            <div className="space-y-3">
              <p className="flex items-center gap-2 font-semibold text-primary">
                <CheckIcon /> Google Drive connected
              </p>
              <p className="text-sm text-muted">
                {previewMode()
                  ? 'Preview: receipts are kept in memory, not in Drive.'
                  : 'Uploads go to the “AgriConnect receipts” folder of the Google account that connected it. They stay private there; signed-in team members open them through this app.'}
              </p>
              <a href="/api/drive/connect" className={quietButtonClass}>
                Connect a different account
              </a>
            </div>
          ) : (
            <div className="space-y-3">
              <p>
                Connect a Google account so the team can upload receipt photos and PDFs. They are
                saved in a private “AgriConnect receipts” folder in that account’s Drive.
              </p>
              <p className="text-sm text-muted">
                The app can only see the files it saves there, nothing else in the Drive.
              </p>
              <a href="/api/drive/connect" className={`${buttonClass} w-full`}>
                Connect Google Drive
              </a>
            </div>
          )}
        </Panel>
      </div>
    </>
  );
}
