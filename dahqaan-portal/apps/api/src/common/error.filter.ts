import {
  type ArgumentsHost,
  Catch,
  type ExceptionFilter,
  HttpException,
  Logger,
} from '@nestjs/common';
import type { ErrorBody, ErrorCode } from '@dahqaan/shared';
import type { Request, Response } from 'express';
import { AppError } from './app-error';
import { requestIdOf } from './request-context';

/** Turns every failure into the one error shape. Stack traces stay in the logs. */
@Catch()
export class ErrorFilter implements ExceptionFilter {
  private readonly logger = new Logger('Error');

  catch(exception: unknown, host: ArgumentsHost): void {
    const req = host.switchToHttp().getRequest<Request>();
    const res = host.switchToHttp().getResponse<Response>();
    const requestId = requestIdOf(req) ?? '';
    const { status, code, message, fields } = this.describe(exception);
    if (status >= 500) this.logger.error({ err: exception, requestId }, 'Request failed');
    const body: ErrorBody = { error: { code, message, requestId, ...(fields ? { fields } : {}) } };
    res.status(status).json(body);
  }

  private describe(e: unknown): {
    status: number;
    code: ErrorCode;
    message: string;
    fields?: Record<string, string[]>;
  } {
    if (e instanceof AppError)
      return {
        status: e.status,
        code: e.code,
        message: e.message,
        ...(e.fields ? { fields: e.fields } : {}),
      };
    if (e instanceof HttpException) {
      const status = e.getStatus();
      if (status === 404) return { status, code: 'NOT_FOUND', message: 'Not found.' };
      if (status < 500)
        return { status, code: 'VALIDATION_FAILED', message: 'The request could not be read.' };
    }
    // Body-parser errors (bad JSON, too large) carry a 4xx status.
    const status = (e as { status?: unknown }).status;
    if (typeof status === 'number' && status >= 400 && status < 500) {
      return { status, code: 'VALIDATION_FAILED', message: 'The request could not be read.' };
    }
    return {
      status: 500,
      code: 'INTERNAL',
      message: 'Something went wrong on our side. Please try again.',
    };
  }
}
