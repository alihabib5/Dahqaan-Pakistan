import 'server-only';
import { AppError } from './errors';

// Vercel refuses request bodies over 4.5 MB, so the limit sits just under it.
export const MAX_RECEIPT_BYTES = 4 * 1024 * 1024;

export const RECEIPT_TYPES = {
  'application/pdf': 'pdf',
  'image/jpeg': 'jpg',
  'image/png': 'png',
  'image/webp': 'webp',
} as const;
export type ReceiptType = keyof typeof RECEIPT_TYPES;

/** The file's real type from its first bytes; the name and the browser's claim are not trusted. */
export function sniffReceipt(b: Uint8Array): ReceiptType {
  const at = (i: number, ...xs: number[]) => xs.every((x, j) => b[i + j] === x);
  if (at(0, 0x25, 0x50, 0x44, 0x46, 0x2d)) return 'application/pdf';
  if (at(0, 0xff, 0xd8, 0xff)) return 'image/jpeg';
  if (at(0, 0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a)) return 'image/png';
  if (at(0, 0x52, 0x49, 0x46, 0x46) && at(8, 0x57, 0x45, 0x42, 0x50)) return 'image/webp';
  throw new AppError('VALIDATION_FAILED', 'Upload a PDF, JPG, PNG or WebP file.', {
    file: 'PDF, JPG, PNG or WebP only',
  });
}
