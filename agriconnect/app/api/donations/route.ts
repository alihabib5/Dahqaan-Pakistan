import { route, workbook } from '@/lib/server/app';

export const POST = (req: Request) =>
  route(req, 'money.add', (who, body) => workbook().addDonation(body, who.email));
