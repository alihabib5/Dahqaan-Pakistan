import { route, workbook } from '@/lib/server/app';
import { validate } from '@/lib/server/workbook';
import { PasswordChangeSchema } from '@/lib/shared/schemas';

export const POST = (req: Request) =>
  route(
    req,
    'dashboard.view',
    async (who, body) => {
      const p = validate(PasswordChangeSchema, body);
      await workbook().changePassword(who.email, p.current, p.next);
    },
    { passwordChange: true },
  );
