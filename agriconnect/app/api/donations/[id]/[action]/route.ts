import { route, workbook } from '@/lib/server/app';
import { AppError } from '@/lib/server/errors';
import { validate } from '@/lib/server/workbook';
import { canReview } from '@/lib/shared/access';
import { VoidSchema } from '@/lib/shared/schemas';

export const POST = async (
  req: Request,
  ctx: { params: Promise<{ id: string; action: string }> },
) => {
  const { id, action } = await ctx.params;
  return route(req, 'money.review', async (who, body) => {
    if (action !== 'verify' && action !== 'void')
      throw new AppError('NOT_FOUND', 'Unknown action.');
    const d = (await workbook().donations(true)).find((x) => x.id === id);
    if (!d) throw new AppError('NOT_FOUND', 'Donation not found.');
    if (!canReview(who, d.enteredBy))
      throw new AppError('NOT_ALLOWED', 'Someone else has to review a donation you entered.');
    const reason = action === 'void' ? validate(VoidSchema, body).reason : '';
    return workbook().reviewDonation(
      id,
      action === 'verify' ? 'Verified' : 'Void',
      who.email,
      reason,
    );
  });
};
