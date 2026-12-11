import { describe, expect, it } from 'vitest';
import { receiptHref } from '@/lib/shared/receipt-link';
import { sniffReceipt } from './receipts';
import { seal, unseal } from './seal';

const bytes = (...xs: number[]) => new Uint8Array([...xs, 0, 0, 0, 0, 0, 0, 0, 0]);

describe('receipts', () => {
  it('knows a file by its first bytes, not its name', () => {
    expect(sniffReceipt(new TextEncoder().encode('%PDF-1.7 ...'))).toBe('application/pdf');
    expect(sniffReceipt(bytes(0xff, 0xd8, 0xff, 0xe0))).toBe('image/jpeg');
    expect(sniffReceipt(bytes(0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a))).toBe('image/png');
    expect(sniffReceipt(new TextEncoder().encode('RIFF\0\0\0\0WEBPVP8 '))).toBe('image/webp');
    expect(() => sniffReceipt(new TextEncoder().encode('<html><script>'))).toThrow('PDF, JPG');
  });

  it('opens uploaded receipts through the app, typed links as they are', () => {
    expect(receiptHref('https://drive.google.com/file/d/1AbCdEfGhIjK_-x/view')).toBe(
      '/api/receipts/1AbCdEfGhIjK_-x',
    );
    expect(receiptHref('https://bank.example/r/1')).toBe('https://bank.example/r/1');
    expect(receiptHref('javascript:alert(1)')).toBeNull();
    expect(receiptHref('')).toBeNull();
  });

  it('seals the Drive grant so only this app can read it', () => {
    const s = seal('refresh-token', 'a'.repeat(32));
    expect(s).not.toContain('refresh-token');
    expect(unseal(s, 'a'.repeat(32))).toBe('refresh-token');
    expect(unseal(s, 'b'.repeat(32))).toBeNull();
    expect(unseal(`${s}x`, 'a'.repeat(32))).toBeNull();
    expect(unseal('', 'a'.repeat(32))).toBeNull();
  });
});
