import type { ModuleKey, ProjectDto } from '@dahqaan/shared';

/** Module names, and the phase that delivers each page (shown until it exists). */
export const MODULES: Record<ModuleKey, { label: string; phase: number }> = {
  funding: { label: 'Funding', phase: 4 },
  expenses: { label: 'Expenses', phase: 4 },
  activities: { label: 'Activities', phase: 6 },
  beneficiaries: { label: 'Beneficiaries', phase: 6 },
  documents: { label: 'Documents', phase: 6 },
  team: { label: 'Team', phase: 6 },
  reports: { label: 'Reports', phase: 5 },
  farmers: { label: 'Farmers', phase: 6 },
  customers: { label: 'Customers', phase: 6 },
  roadmap: { label: 'Roadmap', phase: 6 },
};

export const TYPE_LABELS: Record<ProjectDto['type'], string> = {
  crowdfunding: 'Crowdfunding',
  programme: 'Programme',
  relief: 'Relief',
  media: 'Media',
  other: 'Other',
};

export const STATUS_LABELS: Record<NonNullable<ProjectDto['status']>, string> = {
  planned: 'Planned',
  active: 'Active',
  completed: 'Completed',
};

/** Whole rupees with thousands separators, e.g. "Rs 150,000". */
export const formatMoney = (amount: number, prefix: string) =>
  `${prefix} ${amount.toLocaleString('en-PK', { maximumFractionDigits: 0 })}`;

/** "31 Jan 2027" from "2027-01-31", without time-zone shifts. */
export const formatDate = (iso: string) =>
  new Date(`${iso}T00:00:00Z`).toLocaleDateString('en-GB', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    timeZone: 'UTC',
  });
