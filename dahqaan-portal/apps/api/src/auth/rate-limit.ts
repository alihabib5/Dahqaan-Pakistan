import { AppError } from '../common/app-error';
import type { KvStore } from '../infra/kv';

/** Fixed-window limit shared by all instances. */
export async function rateLimit(
  kv: KvStore,
  bucket: string,
  max: number,
  windowSeconds: number,
): Promise<void> {
  const count = await kv.incr(`rl:${bucket}`, windowSeconds);
  if (count > max)
    throw new AppError('RATE_LIMITED', 'Too many attempts. Please wait a minute and try again.');
}
