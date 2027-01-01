import { route, startSession, workbook } from '@/lib/server/app';
import { validate } from '@/lib/server/workbook';
import { PasswordChangeSchema } from '@/lib/shared/schemas';

export const POST = (req: Request) =>
  route(
    req,
    'dashboard.view',
    async (who, body) => {
      const p = validate(PasswordChangeSchema, body);
      // Other sessions end with the old password; this one carries on.
      await startSession(await workbook().changePassword(who.email, p.current, p.next));
    },
    { passwordChange: true },
  );
