# AgriConnect

Records AgriConnect's donations and expenses for Dahqaan Pakistan, and shows where the money goes.
Data lives in one Google Sheet that only this app writes to; people sign in with Google.

## What it does

- **Donations:** Pending → Verified or Void. A Transaction ID can be recorded only once (checked
  before and after saving, and by a rule in the Sheet). Cash gets a receipt number. Nobody
  verifies a donation they entered, except an Admin. Nothing is deleted; mistakes are voided.
- **Expenses:** date, category, description, amount, receipt link.
- **Dashboard:** raised (verified only), spent, balance and goal, by month and category.
- **Reports:** PDF, Excel (XLSX) and CSV for a month or all time, stamped with who and when.
- **Public page** (`/transparency`): verified totals, spending by category, last 4 characters of
  references, no names.
- **Roles:** Admin (everything), Finance (record and review money), Viewer (read only). New
  accounts wait for an Admin.

## The Google Sheet

Tabs: Donations, Expenses, Users, Sign-ins, Audit log, Settings, Summary, plus a
`YYYY-MM Donations` and `YYYY-MM Expenses` tab created automatically for each month (formula
views of the master tabs). Edit in the app, not in the Sheet: hand edits show a warning, and a
row the app cannot read stops it until the edit is undone.

## Run it on your computer

1. Install Node 24 and pnpm, then `pnpm install`.
2. Copy `.env.example` to `.env.local` and fill it in (see the comments in the file).
3. Create a Google Sheet, share it with the service account email as Editor, put its id in `SHEET_ID`.
4. In Google Cloud, add `http://localhost:3100/api/auth/callback` as a redirect URI on the OAuth client.
5. `pnpm dev`, then open http://localhost:3100.

`pnpm check` runs formatting, lint, type checks, tests with coverage, and the build.

## Go live on Vercel

New Vercel project → import this repository → Root Directory `agriconnect`. Add the same settings
as `.env.local` (with `APP_ORIGIN` set to the live address and `GOOGLE_SERVICE_ACCOUNT_KEY` set to
the key file's JSON). Add `<live address>/api/auth/callback` to the OAuth client's redirect URIs.

## Changing keys

- **Google client secret:** Google Cloud → Clients → add a secret, update it here and on Vercel, delete the old one.
- **Service account key:** create a new key, update the setting, delete the old key in Google Cloud.
- **SESSION_SECRET:** set a new random value; everyone has to sign in again.
