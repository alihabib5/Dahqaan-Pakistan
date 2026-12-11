export type Cell = string | number | boolean;

/** Sheet-side safety rules; the in-memory test sheet ignores them. */
export type SheetRule =
  | { kind: 'freezeHeader' }
  /** Rejects a repeated value typed by hand and highlights any repeat in red. */
  | { kind: 'unique'; column: string }
  /** Warns anyone editing by hand that the app owns this tab. */
  | { kind: 'warnOnEdit' };

/** The Google Sheets operations the app needs, so tests can run on an in-memory sheet. */
export interface SheetsClient {
  tabs(): Promise<string[]>;
  addTab(title: string): Promise<void>;
  /** Rows from 1-based row `from` to the end, `width` columns from A. */
  read(tab: string, from: number, width: number): Promise<Cell[][]>;
  /** Writes starting at A<row>. "raw" keeps text as text; "formula" lets Sheets evaluate it. */
  write(tab: string, row: number, rows: Cell[][], mode: 'raw' | 'formula'): Promise<void>;
  /** Appends after the last row (always raw). */
  append(tab: string, rows: Cell[][]): Promise<void>;
  setRules(tab: string, rules: SheetRule[]): Promise<void>;
}

/** Column letter for a 1-based column number (1 → A, 27 → AA). */
export const col = (n: number): string =>
  n <= 0 ? '' : col(Math.floor((n - 1) / 26)) + String.fromCharCode(65 + ((n - 1) % 26));
