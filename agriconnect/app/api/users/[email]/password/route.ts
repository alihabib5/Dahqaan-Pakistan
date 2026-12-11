import { route, workbook } from '@/lib/server/app';

/** Returns the one-time password once; it is never stored in readable form. */
export const POST = async (req: Request, ctx: { params: Promise<{ email: string }> }) => {
  const email = decodeURIComponent((await ctx.params).email).toLowerCase();
  return route(req, 'users.manage', async (who) => ({
    password: await workbook().resetPassword(email, who.email),
  }));
};
