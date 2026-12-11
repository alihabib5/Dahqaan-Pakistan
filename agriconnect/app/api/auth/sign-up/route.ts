import { publicRoute, startSession, workbook } from '@/lib/server/app';
import { getEnv } from '@/lib/server/env';
import { AppError } from '@/lib/server/errors';
import { allow } from '@/lib/server/rate-limit';
import { validate } from '@/lib/server/workbook';
import { SignUpSchema } from '@/lib/shared/schemas';

/** Creates a password account that waits for an admin, then signs it in to the waiting page. */
export const POST = (req: Request) =>
  publicRoute(req, async (body, ip) => {
    if (!allow(`signup:${ip}`, 5, 60 * 60_000))
      throw new AppError('RATE_LIMITED', 'Too many new accounts from here. Try again later.');
    const s = validate(SignUpSchema, body);
    await workbook().signUp(s, getEnv().ADMIN_EMAILS);
    await startSession(s.email);
    return { next: '/waiting' };
  });
