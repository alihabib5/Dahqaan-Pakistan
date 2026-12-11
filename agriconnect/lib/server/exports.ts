import { PDFDocument, type PDFFont, type PDFPage, rgb, StandardFonts } from 'pdf-lib';
import writeExcelFile from 'write-excel-file/node';
import type { Report } from './reports';

type Cell = string | number;

function summaryRows(r: Report): Cell[][] {
  const t = r.totals;
  return [
    ['Raised (verified donations)', t.raised],
    ['Pending (not counted)', t.pending],
    ['Spent', t.spent],
    ['Balance', t.balance],
    ['Goal', t.goal ?? 'Not set'],
    ['Percent of goal', t.percent === null ? '' : `${String(t.percent)}%`],
    ['Verified donations', t.donations],
    ['Donors', t.donors],
    ['Expenses', t.expenses],
  ];
}
const stampRows = (r: Report): Cell[][] => [
  [r.brand.orgName],
  ...(r.brand.tagline ? [[r.brand.tagline]] : []),
  [r.title],
  ['Period', r.stamp.period],
  ['Exported by', r.stamp.by],
  ['Exported at', r.stamp.at],
  ['Amounts in', 'PKR (whole rupees)'],
];
const DONATION_HEAD = [
  'Date',
  'Donor',
  'Amount',
  'Payment method',
  'Transaction ID',
  'Status',
  'Entered by',
  'Reviewed by',
];
const donationRow = (d: Report['donations'][number]): Cell[] => [
  d.date,
  d.anonymous ? 'Anonymous' : d.donor,
  d.amount,
  d.paymentMethod,
  d.transactionId,
  d.status,
  d.enteredBy,
  d.reviewedBy,
];
const EXPENSE_HEAD = [
  'Date',
  'Category',
  'Description',
  'Amount',
  'Receipt link',
  'Status',
  'Entered by',
];
const expenseRow = (e: Report['expenses'][number]): Cell[] => [
  e.date,
  e.category,
  e.description,
  e.amount,
  e.receiptLink,
  e.status,
  e.enteredBy,
];

/** Spreadsheet apps run a cell starting with = + - @ as a formula; a leading ' keeps it text. */
export const neutralise = (v: Cell): Cell =>
  typeof v === 'string' && /^[=+\-@\t\r]/.test(v) ? `'${v}` : v;

export function toCsv(r: Report): string {
  const cell = (v: Cell) => {
    const s = String(neutralise(v));
    return /[",\r\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
  };
  const rows: Cell[][] = [
    ...stampRows(r),
    [],
    ['Summary'],
    ...summaryRows(r),
    [],
    ['Donations'],
    DONATION_HEAD,
    ...r.donations.map(donationRow),
    [],
    ['Expenses'],
    EXPENSE_HEAD,
    ...r.expenses.map(expenseRow),
  ];
  // The BOM makes Excel read the file as UTF-8 (names in Urdu stay readable).
  return '﻿' + rows.map((row) => row.map(cell).join(',')).join('\r\n') + '\r\n';
}

export async function toXlsx(r: Report): Promise<Buffer> {
  const sheet = (rows: Cell[][], head?: string[]) => [
    ...(head
      ? [
          head.map((h) => ({
            value: h,
            fontWeight: 'bold' as const,
            color: '#ffffff',
            backgroundColor: '#064925',
          })),
        ]
      : []),
    ...rows.map((row) =>
      row.map((v) =>
        typeof v === 'number' ? { value: v, type: Number } : { value: v, type: String },
      ),
    ),
  ];
  return writeExcelFile([
    {
      sheet: 'Summary',
      data: [
        [{ value: r.brand.orgName, fontWeight: 'bold' as const, fontSize: 16, color: '#064925' }],
        ...sheet([...stampRows(r).slice(1), [], ...summaryRows(r)]),
      ],
      columns: [{ width: 30 }, { width: 28 }],
    },
    {
      sheet: 'By month',
      data: sheet(
        r.byMonth.map((m) => [m.month, m.raised, m.pending, m.spent, m.balance]),
        ['Month', 'Raised', 'Pending', 'Spent', 'Balance'],
      ),
    },
    {
      sheet: 'Donations',
      data: sheet(r.donations.map(donationRow), DONATION_HEAD),
      columns: DONATION_HEAD.map(() => ({ width: 18 })),
    },
    {
      sheet: 'Expenses',
      data: sheet(r.expenses.map(expenseRow), EXPENSE_HEAD),
      columns: EXPENSE_HEAD.map(() => ({ width: 20 })),
    },
  ]).toBuffer();
}

// The built-in PDF font only knows Western characters; anything else prints as "?".
const latin = (s: string) => s.replace(/[^\x20-\x7E\xA0-\xFF]/g, '?');
const money = (n: number) => `Rs ${n.toLocaleString('en-PK')}`;

/** `logo` is the white logo PNG; the report still builds without it. */
export async function toPdf(r: Report, logo?: Uint8Array): Promise<Uint8Array> {
  const doc = await PDFDocument.create();
  doc.setTitle(`${r.title} - ${r.stamp.period}`);
  doc.setAuthor(r.stamp.by);
  const font = await doc.embedFont(StandardFonts.Helvetica);
  const bold = await doc.embedFont(StandardFonts.HelveticaBold);
  const green = rgb(6 / 255, 73 / 255, 37 / 255);
  const ink = rgb(23 / 255, 33 / 255, 27 / 255);
  const W = 595;
  const H = 842;
  const M = 40;
  let page: PDFPage = doc.addPage([W, H]);
  let y = H - M;
  const need = (h: number) => {
    if (y - h < M) {
      page = doc.addPage([W, H]);
      y = H - M;
    }
  };
  const text = (
    s: string,
    x: number,
    size = 9,
    f: PDFFont = font,
    color = ink,
    maxW = W - M - x,
  ) => {
    let t = latin(s);
    while (t.length > 1 && f.widthOfTextAtSize(t, size) > maxW) t = t.slice(0, -2) + '.';
    page.drawText(t, { x, y, size, font: f, color });
  };
  const heading = (s: string) => {
    need(30);
    y -= 14;
    text(s, M, 12, bold, green);
    y -= 16;
  };
  const table = (head: string[], rows: Cell[][], widths: number[]) => {
    const xs = widths
      .reduce<number[]>((a, w, i) => [...a, (a[i - 1] ?? M) + (i ? (widths[i - 1] ?? 0) : 0)], [])
      .map((x, i) => (i === 0 ? M : x));
    const line = (cells: Cell[], f: PDFFont) => {
      need(14);
      cells.forEach((c, i) =>
        text(typeof c === 'number' ? money(c) : c, xs[i] ?? M, 8, f, ink, (widths[i] ?? 60) - 4),
      );
      y -= 13;
    };
    line(head, bold);
    if (rows.length === 0) line(['None'], font);
    for (const row of rows) line(row, font);
  };

  // A green band with the logo and the organisation, as on the app.
  const band = 92;
  page.drawRectangle({ x: 0, y: H - band, width: W, height: band, color: green });
  const white = rgb(1, 1, 1);
  let tx = M;
  if (logo) {
    const img = await doc.embedPng(logo);
    const h = 52;
    const w = (img.width / img.height) * h;
    page.drawImage(img, { x: M, y: H - band + (band - h) / 2, width: w, height: h });
    tx = M + w + 16;
  }
  y = H - 38;
  text(r.brand.orgName, tx, 15, bold, white);
  y -= 16;
  if (r.brand.tagline) text(r.brand.tagline, tx, 9, font, rgb(0.85, 0.9, 0.86));
  y = H - band - 30;
  text(r.title, M, 18, bold, green);
  y -= 18;
  text(
    `Period: ${r.stamp.period}   Exported by ${r.stamp.by} at ${r.stamp.at}   Amounts in whole rupees (PKR)`,
    M,
    8,
  );
  y -= 8;
  heading('Summary');
  for (const [label, value] of summaryRows(r)) {
    need(14);
    text(String(label), M, 10);
    text(
      typeof value === 'number' &&
        !String(label).startsWith('Verified') &&
        label !== 'Donors' &&
        label !== 'Expenses'
        ? money(value)
        : String(value),
      M + 220,
      10,
      bold,
    );
    y -= 14;
  }
  heading('Spending by category');
  table(
    ['Category', 'Spent'],
    r.byCategory.map((c) => [c.category, c.amount]),
    [220, 120],
  );
  heading('By month');
  table(
    ['Month', 'Raised', 'Pending', 'Spent', 'Balance'],
    r.byMonth.map((m) => [m.month, m.raised, m.pending, m.spent, m.balance]),
    [90, 100, 100, 100, 100],
  );
  heading('Donations');
  table(
    ['Date', 'Donor', 'Amount', 'Method', 'Transaction ID', 'Status'],
    r.donations.map((d) => [
      d.date,
      d.anonymous ? 'Anonymous' : d.donor,
      d.amount,
      d.paymentMethod,
      d.transactionId,
      d.status,
    ]),
    [62, 120, 75, 75, 125, 58],
  );
  heading('Expenses');
  table(
    ['Date', 'Category', 'Description', 'Amount', 'Status'],
    r.expenses.map((e) => [e.date, e.category, e.description, e.amount, e.status]),
    [62, 85, 210, 85, 73],
  );

  const pages = doc.getPages();
  pages.forEach((p, i) => {
    p.drawText(latin(`${r.brand.orgName}${r.brand.contact ? `, ${r.brand.contact}` : ''}`), {
      x: M,
      y: 20,
      size: 8,
      font,
      color: ink,
    });
    p.drawText(`Page ${String(i + 1)} of ${String(pages.length)}`, {
      x: W - M - 60,
      y: 20,
      size: 8,
      font,
      color: ink,
    });
  });
  return doc.save();
}
