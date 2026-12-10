import { describe, expect, it } from 'vitest';
import type { Project } from '../projects/project';
import { copyToSheets, NOTICE, projectRows } from './sheets-copy';

const p: Project = {
  id: '01JDAHQAAN0000000000000001',
  name: '=HYPERLINK("http://x")',
  type: 'programme',
  status: null,
  goal: 150000,
  start: '2027-01-01',
  end: null,
  modules: ['funding', 'expenses'],
  archivedAt: null,
  createdAt: '2026-12-11T00:00:00.000Z',
  updatedAt: '2026-12-11T05:00:00.000Z',
  updatedBy: 'u1',
  version: 1,
};

describe('Google Sheets copy', () => {
  it('writes a notice, a header and one row per project, saying what is not set', () => {
    const rows = projectRows([p], '2026-12-11T06:00:00.000Z');
    expect(rows[0]).toEqual([NOTICE]);
    expect(rows[4]).toEqual([
      '=HYPERLINK("http://x")', // written RAW by the writer, so it stays text
      'programme',
      'Not set',
      '150000',
      '2027-01-01',
      'Not set',
      'funding, expenses',
      'No',
      '2026-12-11',
    ]);
    expect(JSON.stringify(rows)).not.toContain('u1');
  });

  it('replaces the Projects tab', async () => {
    const tabs: Record<string, string[][]> = {};
    await copyToSheets(
      { replaceTab: (tab, rows) => Promise.resolve(void (tabs[tab] = rows)) },
      { projects: [p] },
      new Date('2026-12-11T06:00:00Z'),
    );
    expect(tabs.Projects).toHaveLength(5);
  });
});
