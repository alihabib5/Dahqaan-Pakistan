import { Body, Controller, Get, Put, Req } from '@nestjs/common';
import { type SettingsDto, UpdateSettingsBodySchema } from '@dahqaan/shared';
import { Allow, SignedIn } from '../auth/access.decorators';
import { parse } from '../common/parse';
import { contextOf, requestIdOf, type AppRequest } from '../common/request-context';
import { SettingsService, toSettingsDto } from './settings.service';

@Controller('settings')
export class SettingsController {
  constructor(private readonly settings: SettingsService) {}

  /** Nothing secret here; pages need currency, payment methods and modules. */
  @SignedIn()
  @Get()
  async get(): Promise<SettingsDto> {
    return toSettingsDto(await this.settings.get());
  }

  @Allow('org.settings.edit')
  @Put()
  update(@Req() req: AppRequest, @Body() body: unknown): Promise<SettingsDto> {
    return this.settings.update(
      contextOf(req),
      parse(UpdateSettingsBodySchema, body),
      requestIdOf(req),
    );
  }
}
