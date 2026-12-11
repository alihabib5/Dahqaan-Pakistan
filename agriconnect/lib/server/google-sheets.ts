import 'server-only';
import { JWT } from 'google-auth-library';
import { AppError } from './errors';
import { type Cell, col, type SheetRule, type SheetsClient } from './sheets';

const API = 'https://sheets.googleapis.com/v4/spreadsheets';
const RETRY = new Set([429, 500, 502, 503, 504]);
const statusOf = (e: unknown): number | undefined =>
  typeof e === 'object' && e !== null && 'response' in e
    ? (e as { response?: { status?: number } }).response?.status
    : undefined;
const range = (tab: string, a1: string) => encodeURIComponent(`'${tab.replace(/'/g, "''")}'!${a1}`);

/** Google Sheets over its REST API, signed in as the service account. */
export class GoogleSheetsClient implements SheetsClient {
  private readonly auth: JWT;
  private ids = new Map<string, number>();

  constructor(
    key: { client_email: string; private_key: string },
    private readonly spreadsheetId: string,
  ) {
    this.auth = new JWT({
      email: key.client_email,
      key: key.private_key,
      scopes: ['https://www.googleapis.com/auth/spreadsheets'],
    });
  }

  async tabs() {
    const meta = await this.call<{
      sheets?: { properties?: { title?: string; sheetId?: number } }[];
    }>('GET', '?fields=sheets.properties(title,sheetId)');
    for (const s of meta.sheets ?? [])
      if (s.properties?.title !== undefined)
        this.ids.set(s.properties.title, s.properties.sheetId ?? 0);
    return [...this.ids.keys()];
  }

  async addTab(title: string) {
    const r = await this.call<{ replies?: { addSheet?: { properties?: { sheetId?: number } } }[] }>(
      'POST',
      ':batchUpdate',
      {
        requests: [{ addSheet: { properties: { title } } }],
      },
    );
    this.ids.set(title, r.replies?.[0]?.addSheet?.properties?.sheetId ?? 0);
  }

  async read(tab: string, from: number, width: number) {
    const r = await this.call<{ values?: Cell[][] }>(
      'GET',
      `/values/${range(tab, `A${String(from)}:${col(width)}`)}?valueRenderOption=UNFORMATTED_VALUE`,
    );
    return r.values ?? [];
  }

  async write(tab: string, row: number, rows: Cell[][], mode: 'raw' | 'formula') {
    // RAW keeps everything people type as plain text: a donor name like "=HYPERLINK(...)" is never run.
    await this.call(
      'PUT',
      `/values/${range(tab, `A${String(row)}`)}?valueInputOption=${mode === 'raw' ? 'RAW' : 'USER_ENTERED'}`,
      { values: rows },
    );
  }

  async append(tab: string, rows: Cell[][]) {
    await this.call(
      'POST',
      `/values/${range(tab, 'A1')}:append?valueInputOption=RAW&insertDataOption=INSERT_ROWS`,
      { values: rows },
    );
  }

  async setRules(tab: string, rules: SheetRule[]) {
    if (!this.ids.has(tab)) await this.tabs();
    const sheetId = this.ids.get(tab) ?? 0;
    const requests = rules.flatMap((r): object[] => {
      if (r.kind === 'freezeHeader')
        return [
          {
            updateSheetProperties: {
              properties: { sheetId, gridProperties: { frozenRowCount: 1 } },
              fields: 'gridProperties.frozenRowCount',
            },
          },
        ];
      if (r.kind === 'warnOnEdit')
        return [
          {
            addProtectedRange: {
              protectedRange: {
                range: { sheetId },
                warningOnly: true,
                description: 'Kept by the AgriConnect app. Edit in the app, not here.',
              },
            },
          },
        ];
      const c = r.column.charCodeAt(0) - 65;
      const cells = { sheetId, startRowIndex: 1, startColumnIndex: c, endColumnIndex: c + 1 };
      return [
        {
          setDataValidation: {
            range: cells,
            rule: {
              condition: {
                type: 'CUSTOM_FORMULA',
                values: [
                  { userEnteredValue: `=COUNTIF($${r.column}:$${r.column},${r.column}2)<=1` },
                ],
              },
              strict: true,
              inputMessage: 'Each Transaction ID only once',
            },
          },
        },
        {
          addConditionalFormatRule: {
            index: 0,
            rule: {
              ranges: [cells],
              booleanRule: {
                condition: {
                  type: 'CUSTOM_FORMULA',
                  values: [
                    {
                      userEnteredValue: `=AND(${r.column}2<>"",COUNTIF($${r.column}:$${r.column},${r.column}2)>1)`,
                    },
                  ],
                },
                format: { backgroundColor: { red: 0.96, green: 0.8, blue: 0.8 } },
              },
            },
          },
        },
      ];
    });
    if (requests.length) await this.call('POST', ':batchUpdate', { requests });
  }

  /** Retries Google's rate limits and hiccups with exponential backoff; never passes Google's response on. */
  private async call<T = unknown>(
    method: 'GET' | 'PUT' | 'POST',
    path: string,
    data?: unknown,
  ): Promise<T> {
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
        console.error(
          JSON.stringify({ level: 'error', msg: 'google sheets request failed', status, method }),
        );
        throw new AppError(
          'SHEET_UNAVAILABLE',
          status === 403 || status === 404
            ? 'The Google Sheet cannot be opened. Share it with the service account email as Editor.'
            : 'The Google Sheet is not answering. Nothing was saved; try again in a minute.',
        );
      }
    }
  }
}
