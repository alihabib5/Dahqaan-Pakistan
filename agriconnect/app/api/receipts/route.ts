import { randomBytes } from 'node:crypto';
import { receiptStore, route, workbook } from '@/lib/server/app';
import { AppError } from '@/lib/server/errors';
import { MAX_RECEIPT_BYTES, sniffReceipt } from '@/lib/server/receipts';

export const POST = (req: Request) =>
  route(req, 'money.add', async (who) => {
    const store = await receiptStore();
    if (!store)
      throw new AppError(
        'SHEET_UNAVAILABLE',
        'Receipt uploads are not connected yet. An admin connects Google Drive in Settings.',
      );
    const file = (await req.formData().catch(() => null))?.get('file');
    if (!(file instanceof File) || file.size === 0)
      throw new AppError('VALIDATION_FAILED', 'Choose a file to upload.', {
        file: 'Choose a file',
      });
    if (file.size > MAX_RECEIPT_BYTES)
      throw new AppError(
        'VALIDATION_FAILED',
        'The file is over 4 MB. Take a smaller photo or a PDF.',
        { file: 'Over 4 MB' },
      );
    const bytes = new Uint8Array(await file.arrayBuffer());
    // Our own name: the person's file name could carry a donor's details into Drive.
    const name = `receipt-${new Date().toISOString().slice(0, 10)}-${randomBytes(4).toString('hex')}`;
    const link = await store.upload(bytes, sniffReceipt(bytes), name);
    await workbook().audit(
      who.email,
      'receipt.uploaded',
      link,
      `${String(Math.ceil(file.size / 1024))} KB`,
    );
    return { link };
  });
