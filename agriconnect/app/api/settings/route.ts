import { route, workbook } from '@/lib/server/app';

export const PUT = (req: Request) =>
  route(req, 'settings.edit', (who, body) => workbook().updateSettings(body, who.email));
