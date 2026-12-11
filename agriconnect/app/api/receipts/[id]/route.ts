import { receiptStore, route } from '@/lib/server/app';
import { AppError } from '@/lib/server/errors';
import { RECEIPT_TYPES } from '@/lib/server/receipts';

export const GET = (req: Request, { params }: { params: Promise<{ id: string }> }) =>
  route(req, 'dashboard.view', async () => {
    const { id } = await params;
    if (!/^[\w-]{10,}$/.test(id)) throw new AppError('NOT_FOUND', 'Receipt not found.');
    const store = await receiptStore();
    if (!store) throw new AppError('NOT_FOUND', 'Receipt not found.');
    const f = await store.download(id).catch(() => {
      // Any failure to fetch it reads as not found: never a Drive response or a stack.
      throw new AppError('NOT_FOUND', 'Receipt not found.');
    });
    return new Response(f.bytes, {
      headers: {
        'Content-Type': f.type,
        'Content-Disposition': `inline; filename="receipt.${RECEIPT_TYPES[f.type]}"`,
        'Cache-Control': 'private, no-store',
        'X-Content-Type-Options': 'nosniff',
        // A receipt is shown, never run.
        'Content-Security-Policy':
          "default-src 'none'; img-src 'self'; style-src 'unsafe-inline'; sandbox",
      },
    });
  });
