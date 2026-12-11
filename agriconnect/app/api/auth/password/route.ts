import { publicRoute, startSession, workbook } from '@/lib/server/app';
import { AppError } from '@/lib/server/errors';
import { allow } from '@/lib/server/rate-limit';
import { safeReturnTo } from '@/lib/server/tokens';
import { validate } from '@/lib/server/workbook';
import { PasswordSignInSchema } from '@/lib/shared/schemas';

export const POST = (req: Request) =>
  publicRoute(req, async (body, ip) => {
    const s = validate(PasswordSignInSchema, body);
    // Slows guessing one account and spraying many from one address.
    if (!allow(`pw:${s.email}`, 8, 15 * 60_000) || !allow(`pwip:${ip}`, 30, 15 * 60_000))
      throw new AppError('RATE_LIMITED', 'Too many tries. Wait 15 minutes and try again.');
    const u = await workbook().passwordSignIn(s.email, s.password);
    await startSession(u.email);
    if (u.mustChangePassword) return { next: '/account?reason=reset' };
    return { next: u.approved ? safeReturnTo(s.returnTo) : '/waiting' };
  });
