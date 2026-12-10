import type { ArgumentsHost } from '@nestjs/common';
import { Logger } from '@nestjs/common';
import { describe, expect, it, vi } from 'vitest';
import { ErrorFilter } from './error.filter';

function run(exception: unknown) {
  const res = { status: vi.fn().mockReturnThis(), json: vi.fn() };
  const host = {
    switchToHttp: () => ({ getRequest: () => ({ id: 'req-1' }), getResponse: () => res }),
  } as unknown as ArgumentsHost;
  new ErrorFilter().catch(exception, host);
  return { status: res.status.mock.calls[0]?.[0] as number, body: res.json.mock.calls[0]?.[0] };
}

describe('error filter', () => {
  it('hides unexpected errors behind a plain 500 message, never the stack', () => {
    vi.spyOn(Logger.prototype, 'error').mockImplementation(() => undefined);
    const { status, body } = run(new Error('db password is hunter2'));
    expect(status).toBe(500);
    expect(body).toEqual({
      error: { code: 'INTERNAL', message: expect.any(String), requestId: 'req-1' },
    });
    expect(JSON.stringify(body)).not.toContain('hunter2');
  });

  it('treats a parser 4xx as a validation failure', () => {
    expect(run(Object.assign(new Error('bad'), { status: 400 })).body.error.code).toBe(
      'VALIDATION_FAILED',
    );
  });
});
