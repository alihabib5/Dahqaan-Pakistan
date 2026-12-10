import { describe, expect, it } from 'vitest';
import { safeReturnTo } from './auth.service';

describe('safeReturnTo', () => {
  it.each([
    ['/projects/1', '/projects/1'],
    ['/', '/'],
    ['//evil.example', '/'],
    ['/\\evil.example', '/'],
    ['https://evil.example', '/'],
    ['/a b', '/'],
    [undefined, '/'],
    [['/x'], '/'],
  ])('%j → %s', (input, out) => {
    expect(safeReturnTo(input)).toBe(out);
  });
});
