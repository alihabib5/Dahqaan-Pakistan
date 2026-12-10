# Dahqaan Pakistan Portal

The Dahqaan Pakistan Portal keeps every project's money, people, activities and reports in one place, and publishes honest figures that anyone can check.

Dahqaan Pakistan (دہقان, "farmer") is a youth-led non-profit building climate resilience with small-scale farmers, much of it in District Narowal, Punjab.

> **Status: Phase 2 of 8 done** (sign-in, roles, sessions). Accounts are kept in memory until Phase 3 connects the Supabase database, so the portal is not ready for real use.

## What it does

- **Projects.** Each project (Zindagi Zameen Sey, Zindagi Taleem Sey, KIRAN, Flood Response, The Bleak Yield, AgriConnect, and any new one) gets the same set of pages, switched on or off per project.
- **Donations.** Staff record donations made by bank transfer, JazzCash, Easypaisa, Raast or cash. A second person verifies each one. Only verified donations count in any total.
- **Expenses.** Recorded against a budget, with budget vs actual.
- **Field work.** Activities, and beneficiaries with recorded consent.
- **Reports.** Filter, preview, and export to Excel, CSV or PDF. The export always matches the screen.
- **Public pages.** A transparency page per project and a form where donors report a payment they made.

It **records** payments. It never takes or moves money.

## Who can do what

People sign in with Google, or with an email and password. A new account sees nothing until an admin approves it. Roles are Super Admin, Org Admin, Project Manager, Finance Officer, Field Officer and Auditor, and can differ per project. The server checks every request against one permission table and refuses anything it does not list.

## How it is built

- **Web app** (`apps/web`): Next.js, React, TypeScript, Tailwind
- **API** (`apps/api`): NestJS, at `/api/v1`
- **Shared code** (`packages/shared`, `packages/config`): types, validation and the permission table
- **Data:** Supabase (Postgres), with personal data kept apart from money records. _(Phase 3)_
- **Hosting:** Vercel _(Phase 8)_

The design documents are kept by the team outside this repository.

## Run it on your computer

You need Node 24 or newer, pnpm, a Google Cloud OAuth client and a Supabase project.

1. Copy `.env.example` to `apps/api/.env`, and put `API_ORIGIN=http://localhost:4000` in `apps/web/.env.local`. Fill in the values. Never commit either file: git ignores them.
2. Download Supabase's certificate (Supabase → Database → Settings → SSL Configuration), save it in `apps/api`, and set `DATABASE_CA_CERT` to its file name. The portal refuses to connect without it, so nobody can pretend to be your database.
3. Check `portal.config.yaml`. Anything in `[square brackets]` counts as "not set" and shows as empty in the app. Colours must be in quotes, because in YAML a `#` starts a comment.
4. Install, then create the database tables (safe to run again; it only adds what is missing):

```powershell
pnpm install
```

```powershell
pnpm --filter @dahqaan/api migrate
```

5. Start:

```powershell
pnpm dev
```

6. Open http://localhost:3000.

The first run checks the config and seeds the app; if something is wrong it lists every problem and stops. After that, change projects, categories, payment methods, goals and roles inside the app.

To run every check that CI runs:

```powershell
pnpm format:check; pnpm lint; pnpm typecheck; pnpm test:coverage; pnpm build
```

## Google Sheets copy (read-only)

The portal can copy its records into a Google Sheet for the team to read. Changes made in that sheet are overwritten at the next copy: change records in the portal.

```powershell
pnpm --filter @dahqaan/api sheets-copy
```

It needs `GOOGLE_SERVICE_ACCOUNT_KEY` and `SHEETS_COPY_ID` in `apps/api/.env`. On GitHub it runs nightly once the repository variable `SHEETS_COPY_ENABLED` is `true` and the secrets `DATABASE_URL`, `DATABASE_CA_CERT`, `GOOGLE_SERVICE_ACCOUNT_KEY` and `SHEETS_COPY_ID` are set.

## Rotating keys

Do this every 90 days, and straight away when someone with access leaves. Change development first, check `/api/v1/health/ready`, then production.

1. **Google client secret:** Google Cloud Console → Google Auth Platform → Clients → your client → Add secret. Put the new one in the environment, restart or redeploy, then disable and delete the old secret.
2. **Supabase database password:** Supabase → Database → Settings → Reset database password. Update `DATABASE_URL` everywhere it is used, then restart or redeploy. Use letters and numbers only, so the connection address stays valid.
3. **`HASH_SECRET`:** generate a new one with `node -e "console.log(require('crypto').randomBytes(32).toString('base64url'))"`. Changing it only resets the sign-in attempt counters.

## Backups _(Phase 8)_

A nightly copy of the database with a tested restore procedure is planned for Phase 8.

## Sample data

Any sample records carry a "Sample" badge and must be removed before launch. The launch check fails while any remain.

## Brand

Colours, fonts and logo files come from `../dahqaan-brand/`. Don't redraw, stretch, rotate or recolour the logo.
