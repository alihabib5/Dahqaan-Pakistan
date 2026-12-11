import 'server-only';
import { randomBytes } from 'node:crypto';
import { OAuth2Client } from 'google-auth-library';
import { AppError } from './errors';
import { RECEIPT_TYPES, type ReceiptType } from './receipts';

const API = 'https://www.googleapis.com/drive/v3/files';
const FOLDER = 'AgriConnect receipts';
const FOLDER_TYPE = 'application/vnd.google-apps.folder';

/**
 * Receipts go to the Drive of the admin who connected it (scope drive.file: the app sees only files it made).
 * A service account cannot own files in a personal Gmail Drive, so the admin's own grant is used.
 */
export interface ReceiptStore {
  upload(bytes: Uint8Array, type: ReceiptType, name: string): Promise<string>;
  download(id: string): Promise<{ type: ReceiptType; bytes: ArrayBuffer }>;
}

export class GoogleDrive implements ReceiptStore {
  private readonly client: OAuth2Client;
  private folderId: string | null = null;

  constructor(clientId: string, clientSecret: string, refreshToken: string) {
    this.client = new OAuth2Client({ clientId, clientSecret });
    this.client.setCredentials({ refresh_token: refreshToken });
  }

  private async call(url: string, init: RequestInit = {}): Promise<Response> {
    let token: string | null | undefined;
    try {
      token = (await this.client.getAccessToken()).token;
    } catch {
      token = null;
    }
    if (!token)
      throw new AppError(
        'SHEET_UNAVAILABLE',
        'Google Drive is disconnected. An admin can reconnect it in Settings.',
      );
    const headers = new Headers(init.headers);
    headers.set('Authorization', `Bearer ${token}`);
    const res = await fetch(url, { ...init, headers });
    if (!res.ok)
      throw new AppError(
        'SHEET_UNAVAILABLE',
        `Google Drive did not accept the request (${String(res.status)}). Try again.`,
      );
    return res;
  }

  // shortcut: the folder id is cached per server instance; two instances starting at once could make two folders, both still private.
  private async folder(): Promise<string> {
    if (this.folderId) return this.folderId;
    const q = encodeURIComponent(
      `name = '${FOLDER}' and mimeType = '${FOLDER_TYPE}' and trashed = false`,
    );
    const found = (await (await this.call(`${API}?q=${q}&fields=files(id)`)).json()) as {
      files?: { id: string }[];
    };
    this.folderId =
      found.files?.[0]?.id ??
      (
        (await (
          await this.call(API, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ name: FOLDER, mimeType: FOLDER_TYPE }),
          })
        ).json()) as { id: string }
      ).id;
    return this.folderId;
  }

  /** Saves a receipt and returns its Drive link. The file stays private to the Drive's owner. */
  async upload(bytes: Uint8Array, type: ReceiptType, name: string): Promise<string> {
    const boundary = `agriconnect${randomBytes(12).toString('hex')}`;
    const meta = {
      name: `${name}.${RECEIPT_TYPES[type]}`,
      parents: [await this.folder()],
      appProperties: { agriconnect: 'receipt' },
    };
    const body = Buffer.concat([
      Buffer.from(
        `--${boundary}\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n${JSON.stringify(meta)}\r\n--${boundary}\r\nContent-Type: ${type}\r\n\r\n`,
      ),
      Buffer.from(bytes),
      Buffer.from(`\r\n--${boundary}--`),
    ]);
    const res = await this.call(
      'https://www.googleapis.com/upload/drive/v3/files?uploadType=multipart&fields=id',
      {
        method: 'POST',
        headers: { 'Content-Type': `multipart/related; boundary=${boundary}` },
        body,
      },
    );
    const { id } = (await res.json()) as { id: string };
    return `https://drive.google.com/file/d/${id}/view`;
  }

  /** A receipt this app uploaded, for signed-in people to view. Anything else is not found. */
  async download(id: string): Promise<{ type: ReceiptType; bytes: ArrayBuffer }> {
    const notFound = new AppError('NOT_FOUND', 'Receipt not found.');
    let meta: { mimeType?: string; appProperties?: Record<string, string> };
    try {
      meta = (await (
        await this.call(`${API}/${id}?fields=mimeType,appProperties`)
      ).json()) as typeof meta;
    } catch {
      throw notFound;
    }
    const type = meta.mimeType as ReceiptType;
    if (meta.appProperties?.agriconnect !== 'receipt' || !(type in RECEIPT_TYPES)) throw notFound;
    return { type, bytes: await (await this.call(`${API}/${id}?alt=media`)).arrayBuffer() };
  }
}
