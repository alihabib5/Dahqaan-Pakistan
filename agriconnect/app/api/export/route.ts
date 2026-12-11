import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { route, workbook } from '@/lib/server/app';
import { AppError } from '@/lib/server/errors';
import { toCsv, toPdf, toXlsx } from '@/lib/server/exports';
import { buildReport, MONTH } from '@/lib/server/reports';

const TYPES = {
  csv: 'text/csv; charset=utf-8',
  xlsx: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  pdf: 'application/pdf',
} as const;

// The supplied white logo, unaltered; a report without it is better than no report.
const logo = () =>
  readFile(path.join(process.cwd(), 'public/brand/dahqaan-full-white.png')).then(
    (b) => new Uint8Array(b),
    () => undefined,
  );

export const GET = (req: Request) =>
  route(req, 'reports.view', async (who) => {
    const q = new URL(req.url).searchParams;
    const format = q.get('format') ?? 'csv';
    const month = q.get('month') || null;
    if (!(format in TYPES))
      throw new AppError('VALIDATION_FAILED', 'Format must be csv, xlsx or pdf.');
    if (month && !MONTH.test(month))
      throw new AppError('VALIDATION_FAILED', 'Month must look like 2027-01.');
    const wb = workbook();
    const [donations, expenses, settings] = await Promise.all([
      wb.donations(),
      wb.expenses(),
      wb.settings(),
    ]);
    const r = buildReport({ donations, expenses, settings }, month, who.email, new Date());
    const f = format as keyof typeof TYPES;
    const body: BodyInit =
      f === 'csv'
        ? toCsv(r)
        : new Blob([
            f === 'xlsx'
              ? new Uint8Array(await toXlsx(r))
              : new Uint8Array(await toPdf(r, await logo())),
          ]);
    await wb.audit(who.email, 'report.exported', f, r.stamp.period);
    return new Response(body, {
      headers: {
        'Content-Type': TYPES[f],
        'Content-Disposition': `attachment; filename="agriconnect-${month ?? 'all-time'}.${f}"`,
        'Cache-Control': 'no-store',
      },
    });
  });
