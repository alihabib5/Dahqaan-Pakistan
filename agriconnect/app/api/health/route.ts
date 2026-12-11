import { logFailure, workbook } from '@/lib/server/app';

/** Checks the Sheet answers; says nothing else about the setup. */
export async function GET() {
  try {
    await workbook().settings();
    return Response.json({ ok: true });
  } catch (e) {
    logFailure('health check', e);
    return Response.json({ ok: false }, { status: 503 });
  }
}
