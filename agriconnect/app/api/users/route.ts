import { route, workbook } from '@/lib/server/app';
import { validate } from '@/lib/server/workbook';
import { UserAddSchema } from '@/lib/shared/schemas';

export const POST = (req: Request) =>
  route(req, 'users.manage', (who, body) =>
    workbook().addUser(validate(UserAddSchema, body), who.email),
  );
