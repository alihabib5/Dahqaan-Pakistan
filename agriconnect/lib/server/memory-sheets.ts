import type { Cell, SheetsClient } from './sheets';

/** A Google Sheet in memory: tabs of rows. Formulas are stored as text, not evaluated. */
export class MemorySheets implements SheetsClient {
  readonly data = new Map<string, Cell[][]>();
  failNext = false;

  private check() {
    if (this.failNext) {
      this.failNext = false;
      throw new Error('sheet down');
    }
  }

  tabs() {
    this.check();
    return Promise.resolve([...this.data.keys()]);
  }

  addTab(title: string) {
    if (this.data.has(title)) throw new Error(`tab exists: ${title}`);
    this.data.set(title, []);
    return Promise.resolve();
  }

  read(tab: string, from: number, width: number) {
    this.check();
    const rows = this.data.get(tab) ?? [];
    return Promise.resolve(rows.slice(from - 1).map((r) => r.slice(0, width)));
  }

  write(tab: string, row: number, rows: Cell[][]) {
    const t = this.data.get(tab);
    if (!t) throw new Error(`no tab ${tab}`);
    rows.forEach((r, i) => {
      t[row - 1 + i] = [...r];
    });
    return Promise.resolve();
  }

  append(tab: string, rows: Cell[][]) {
    const t = this.data.get(tab);
    if (!t) throw new Error(`no tab ${tab}`);
    t.push(...rows.map((r) => [...r]));
    return Promise.resolve();
  }

  setRules() {
    return Promise.resolve();
  }
}
