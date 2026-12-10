import { Controller, Get, Inject } from '@nestjs/common';
import type { PortalConfig } from '@dahqaan/config';
import type { Brand } from '@dahqaan/shared';
import { Public } from '../auth/access.decorators';
import { AppError } from '../common/app-error';
import type { KvStore } from '../infra/kv';
import { KV, PORTAL_CONFIG } from '../tokens';

@Controller()
export class HealthController {
  constructor(
    @Inject(KV) private readonly kv: KvStore,
    @Inject(PORTAL_CONFIG) private readonly config: PortalConfig,
  ) {}

  @Public()
  @Get('health/live')
  live(): { status: 'ok' } {
    return { status: 'ok' };
  }

  /** Ready when the shared store answers. Phase 3 adds the Sheets check and the sample-data count. */
  @Public()
  @Get('health/ready')
  async ready(): Promise<{ status: 'ok' }> {
    try {
      await this.kv.get('health');
    } catch {
      throw new AppError('STORE_UNAVAILABLE', 'The shared store is not responding.');
    }
    return { status: 'ok' };
  }

  // shortcut: brand comes from CONFIG until Phase 3 moves it into editable settings.
  @Public()
  @Get('public/brand')
  brand(): Brand {
    return this.config.brand;
  }
}
