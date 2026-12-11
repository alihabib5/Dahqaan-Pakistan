import 'server-only';
import { randomBytes } from 'node:crypto';
import type { ReceiptStore } from './google-drive';
import { AppError } from './errors';
import type { ReceiptType } from './receipts';

/** Local preview and tests: receipts kept in memory instead of Google Drive. */
export class MemoryDrive implements ReceiptStore {
  readonly files = new Map<string, { type: ReceiptType; bytes: ArrayBuffer }>();

  upload(bytes: Uint8Array, type: ReceiptType): Promise<string> {
    const id = randomBytes(12).toString('hex');
    this.files.set(id, { type, bytes: new Uint8Array(bytes).buffer });
    return Promise.resolve(`https://drive.google.com/file/d/${id}/view`);
  }

  download(id: string) {
    const f = this.files.get(id);
    return f ? Promise.resolve(f) : Promise.reject(new AppError('NOT_FOUND', 'Receipt not found.'));
  }
}
