import type { Db } from './db';

/**
 * Database changes, applied in order and recorded so each runs once. Never edit one that has run
 * anywhere: add a new one. Kept in TypeScript so any bundler ships them with the code.
 */
export const MIGRATIONS: readonly { id: string; sql: string }[] = [
  {
    id: '0001_init',
    sql: `
-- Operations data lives in "portal"; personal data (accounts, sessions) in "portal_personal".
-- Neither schema is exposed by Supabase's Data API, and RLS with no policies blocks its roles anyway.
create schema if not exists portal;
create schema if not exists portal_personal;

create table portal.settings (
  id int primary key check (id = 1),
  data jsonb not null,
  updated_at timestamptz not null,
  updated_by text,
  version int not null
);

create table portal.projects (
  id text primary key,
  name text not null,
  type text not null check (type in ('crowdfunding', 'programme', 'relief', 'media', 'other')),
  status text check (status in ('planned', 'active', 'completed')),
  goal bigint check (goal > 0),
  start_date date,
  end_date date,
  modules jsonb not null,
  archived_at timestamptz,
  created_at timestamptz not null,
  updated_at timestamptz not null,
  updated_by text,
  version int not null,
  check (start_date is null or end_date is null or start_date <= end_date)
);
create unique index projects_name_key on portal.projects (lower(name));

create table portal_personal.users (
  id text primary key,
  google_sub text unique,
  password_hash text,
  email text not null unique check (email = lower(email)),
  name text not null,
  status text not null check (status in ('pending', 'approved', 'suspended')),
  created_at timestamptz not null,
  updated_at timestamptz not null,
  updated_by text,
  version int not null
);

create table portal.role_grants (
  id text primary key,
  user_id text not null references portal_personal.users (id),
  role text not null,
  project_id text references portal.projects (id),
  granted_by text,
  granted_at timestamptz not null,
  revoked_at timestamptz
);
create index role_grants_user on portal.role_grants (user_id);

create table portal.audit_log (
  id text primary key,
  at timestamptz not null,
  actor_user_id text,
  action text not null,
  resource_type text not null,
  resource_id text,
  project_id text,
  details jsonb not null,
  request_id text,
  ip_hash text
);
create index audit_log_at on portal.audit_log (at desc, id desc);

-- Append-only, even for the database owner: changing or deleting history raises an error.
create function portal.audit_log_is_append_only() returns trigger language plpgsql as $$
begin
  raise exception 'audit_log is append-only';
end $$;
create trigger audit_log_append_only before update or delete on portal.audit_log
  for each row execute function portal.audit_log_is_append_only();

-- Short-lived values: sessions, sign-in state, rate-limit counters, locks.
create table portal_personal.kv (
  key text primary key,
  value text not null,
  expires_at timestamptz
);
create table portal_personal.kv_sets (
  key text not null,
  member text not null,
  primary key (key, member)
);

alter table portal.settings enable row level security;
alter table portal.projects enable row level security;
alter table portal.role_grants enable row level security;
alter table portal.audit_log enable row level security;
alter table portal_personal.users enable row level security;
alter table portal_personal.kv enable row level security;
alter table portal_personal.kv_sets enable row level security;

-- Supabase's browser-facing roles get nothing. Skipped where they don't exist (tests).
do $$
declare r text;
begin
  foreach r in array array['anon', 'authenticated'] loop
    if exists (select 1 from pg_roles where rolname = r) then
      execute format('revoke all on schema portal, portal_personal from %I', r);
      execute format('revoke all on all tables in schema portal, portal_personal from %I', r);
    end if;
  end loop;
end $$;
`,
  },
];

/** Applies pending migrations, each in its own transaction, one runner at a time. */
export async function migrate(db: Db): Promise<string[]> {
  await db.query(
    'create schema if not exists portal_meta; create table if not exists portal_meta.migrations (id text primary key, applied_at timestamptz not null);',
  );
  const applied: string[] = [];
  for (const m of MIGRATIONS) {
    const ran = await db.transaction(async (tx) => {
      // Transaction-scoped lock: safe behind Supabase's transaction pooler.
      await tx.query('select pg_advisory_xact_lock(424242)', []);
      const done = await tx.query('select 1 from portal_meta.migrations where id = $1', [m.id]);
      if (done.rows.length > 0) return false;
      await tx.query(m.sql);
      await tx.query('insert into portal_meta.migrations (id, applied_at) values ($1, now())', [
        m.id,
      ]);
      return true;
    });
    if (ran) applied.push(m.id);
  }
  return applied;
}
