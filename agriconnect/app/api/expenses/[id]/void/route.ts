import { route, workbook } from '@/lib/server/app';
import { validate } from '@/lib/server/workbook';
import { VoidSchema } from '@/lib/shared/schemas';

export const POST = async (req: Request, ctx: { params: Promise<{ id: string }> }) => {
  const { id } = await ctx.params;
  return route(req, 'money.review', (who, body) =>
    workbook().voidExpense(id, who.email, validate(VoidSchema, body).reason),
  );
};
