import type { Metadata } from 'next';
import { Contact, LegalPage } from '@/components/LegalPage';
import { brand } from '@/lib/server/app';

export const dynamic = 'force-dynamic';

export const metadata: Metadata = {
  title: 'Privacy policy',
  robots: { index: true, follow: true },
};

export default async function Privacy() {
  const b = await brand();
  return (
    <LegalPage title="Privacy policy" updated="11 December 2026">
      <p>
        AgriConnect is a tool run by Dahqaan Pakistan, a youth-led non-profit working with
        small-scale farmers. Our team uses it to record donations and spending for the AgriConnect
        project, and to show the public where the money goes. This page explains what it stores and
        why.
      </p>

      <h2>What we store</h2>
      <ul>
        <li>
          <strong>Team members who sign in:</strong> the name and email address Google shares when
          you sign in, your role, and the times you signed in. We ask Google for nothing else: no
          access to your Gmail, Drive, contacts or files.
        </li>
        <li>
          <strong>Donations:</strong> date, amount, payment method, transaction reference, any
          notes, and the donor&apos;s name. When a donation is marked anonymous, no name is stored.
        </li>
        <li>
          <strong>Expenses:</strong> date, amount, category, description and a link to the receipt.
        </li>
        <li>
          <strong>An activity log:</strong> which team member added, checked or cancelled each
          record, changed a setting or downloaded a report, and when.
        </li>
      </ul>

      <h2>Why</h2>
      <p>
        To keep accurate, checkable records of money raised and spent, so that donors, farmers and
        the public can see how AgriConnect is funded. The activity log lets us show who did what.
      </p>

      <h2>Where it is kept</h2>
      <p>
        The records are kept in a Google Sheet that belongs to Dahqaan Pakistan. The app itself runs
        on Vercel. Only team members approved by an AgriConnect admin can see the records.
      </p>

      <h2>What the public can see</h2>
      <p>
        The public page shows only checked totals, spending by category, and for each checked
        donation its date, amount, payment method and the last 4 characters of its reference. It
        never shows donor names, notes, contact details or the names of team members.
      </p>

      <h2>Cookies</h2>
      <p>
        We use one cookie to keep team members signed in (it lasts up to 7 days) and a short-lived
        one during Google sign-in (10 minutes). There are no advertising or tracking cookies and no
        analytics.
      </p>

      <h2>How long we keep records</h2>
      <p>
        Money records are kept so the accounts stay complete: a mistake is marked as cancelled with
        a reason, not deleted. A team member&apos;s access can be removed by an admin at any time.
      </p>

      <h2>Your choices</h2>
      <p>
        You can ask to see the details we hold about you, to correct them, or for a donation to be
        shown as anonymous. Contact <Contact brand={b} />.
      </p>

      <h2>Changes</h2>
      <p>If this policy changes, we will update this page and the date at the top.</p>
    </LegalPage>
  );
}
