import { Controller, Get, Inject } from '@nestjs/common';
import type { Brand } from '@dahqaan/shared';
import { Public } from '../auth/access.decorators';
import { AppError } from '../common/app-error';
import type { KvStore } from '../infra/kv';
import { SettingsService } from '../settings/settings.service';
import { KV } from '../tokens';

@Controller()
export class HealthController {
  constructor(
    @Inject(KV) private readonly kv: KvStore,
    private readonly settings: SettingsService,
  ) {}

  @Public()
  @Get('health/live')
  live(): { status: 'ok' } {
    return { status: 'ok' };
  }

  /** Ready when the database answers (the shared store lives in it). */
  @Public()
  @Get('health/ready')
  async ready(): Promise<{ status: 'ok' }> {
    try {
      await this.kv.get('health');
    } catch {
      throw new AppError('STORE_UNAVAILABLE', 'The database is not responding.');
    }
    return { status: 'ok' };
  }

  @Public()
  @Get('public/brand')
  async brand(): Promise<Brand> {
    return (await this.settings.get()).brand;
  }
}
