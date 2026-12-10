import { JWT } from 'google-auth-library';

/** The one Google Sheets operation the portal needs, so tests can use a fake. */
export interface SheetsWriter {
  /** Makes the tab hold exactly these rows (creating it if needed). Values are written as plain text. */
  replaceTab(tab: string, rows: string[][]): Promise<void>;
}

const API = 'https://sheets.googleapis.com/v4/spreadsheets';
const RETRY = new Set([429, 500, 502, 503, 504]);

const statusOf = (e: unknown): number | undefined =>
  typeof e === 'object' && e !== null && 'response' in e
    ? (e as { response?: { status?: number } }).response?.status
    : undefined;

export class GoogleSheetsWriter implements SheetsWriter {
  private readonly auth: JWT;

  constructor(
    serviceAccount: { client_email: string; private_key: string },
    private readonly spreadsheetId: string,
  ) {
    this.auth = new JWT({
      email: serviceAccount.client_email,
      key: serviceAccount.private_key,
      scopes: ['https://www.googleapis.com/auth/spreadsheets'],
    });
  }

  async replaceTab(tab: string, rows: string[][]) {
    const meta = await this.call<{ sheets?: { properties?: { title?: string } }[] }>(
      'GET',
      '?fields=sheets.properties.title',
    );
    if (!meta.sheets?.some((s) => s.properties?.title === tab)) {
      await this.call('POST', ':batchUpdate', {
        requests: [{ addSheet: { properties: { title: tab } } }],
      });
    }
    const range = encodeURIComponent(`'${tab}'`);
    await this.call('POST', `/values/${range}:clear`, {});
    // RAW: nothing typed into the portal is ever run as a spreadsheet formula.
    await this.call('PUT', `/values/${encodeURIComponent(`'${tab}'!A1`)}?valueInputOption=RAW`, {
      values: rows,
    });
  }

  /** Retries rate limits and Google's own hiccups with exponential backoff. */
  private async call<T = unknown>(method: 'GET' | 'PUT' | 'POST', path: string, data?: unknown) {
    for (let attempt = 0; ; attempt++) {
      try {
        const res = await this.auth.request<T>({
          url: `${API}/${this.spreadsheetId}${path}`,
          method,
          ...(data === undefined ? {} : { data }),
          timeout: 15_000,
        });
        return res.data;
      } catch (e) {
        const status = statusOf(e);
        if (attempt < 3 && (status === undefined || RETRY.has(status))) {
          await new Promise((r) => setTimeout(r, 500 * 2 ** attempt + Math.random() * 250));
          continue;
        }
        throw new Error(
          status === 403 || status === 404
            ? 'The Google Sheet cannot be opened. Share it with the service account email as Editor.'
            : `Google Sheets request failed${status ? ` (HTTP ${String(status)})` : ''}.`,
          { cause: e },
        );
      }
    }
  }
}
