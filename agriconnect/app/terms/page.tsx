import type { Metadata } from 'next';
import { Contact, LegalPage } from '@/components/LegalPage';
import { brand } from '@/lib/server/app';

export const dynamic = 'force-dynamic';

export const metadata: Metadata = { title: 'Terms of use', robots: { index: true, follow: true } };

export default async function Terms() {
  const b = await brand();
  return (
    <LegalPage title="Terms of use" updated="11 December 2026">
      <p>
        AgriConnect is a record-keeping tool run by Dahqaan Pakistan for its AgriConnect project. By
        using it you agree to these terms.
      </p>

      <h2>Who can use it</h2>
      <ul>
        <li>Anyone can view the public figures page.</li>
        <li>
          Only people approved by an AgriConnect admin can sign in to the team area. Approval can be
          changed or removed at any time.
        </li>
      </ul>

      <h2>What it does, and does not do</h2>
      <p>
        AgriConnect records donations and spending. It does not take or send payments; money is
        given and received through banks, mobile wallets or in cash, outside this tool.
      </p>

      <h2>If you are a team member</h2>
      <ul>
        <li>Enter only true and accurate records, with the real transaction reference.</li>
        <li>Do not record a donor&apos;s name if they asked to stay anonymous.</li>
        <li>Do not share your sign-in, and do not edit the underlying Google Sheet by hand.</li>
        <li>Records cannot be deleted. Cancel a wrong record with a clear reason instead.</li>
      </ul>

      <h2>About the figures</h2>
      <p>
        The public figures come from the records our team enters and checks. Only checked donations
        are counted. We work to keep them correct, but they are provided as they are, and may change
        when records are checked or corrected.
      </p>

      <h2>Privacy</h2>
      <p>
        How we handle personal details is explained in our{' '}
        <a className="font-semibold text-primary underline" href="/privacy">
          privacy policy
        </a>
        .
      </p>

      <h2>Changes and contact</h2>
      <p>
        We may update these terms; the date at the top shows the latest version. For questions,
        contact <Contact brand={b} />.
      </p>
    </LegalPage>
  );
}
