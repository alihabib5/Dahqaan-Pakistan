import { route, workbook } from '@/lib/server/app';
import { validate } from '@/lib/server/workbook';
import { UserUpdateSchema } from '@/lib/shared/schemas';

export const PUT = async (req: Request, ctx: { params: Promise<{ email: string }> }) => {
  const email = decodeURIComponent((await ctx.params).email).toLowerCase();
  return route(req, 'users.manage', (who, body) =>
    workbook().updateUser(email, validate(UserUpdateSchema, body), who.email),
  );
};
