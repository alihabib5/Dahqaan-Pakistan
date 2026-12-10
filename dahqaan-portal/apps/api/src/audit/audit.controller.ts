import { Controller, Get, Query } from '@nestjs/common';
import { type AuditPageDto, AuditQuerySchema } from '@dahqaan/shared';
import { Allow } from '../auth/access.decorators';
import { parse } from '../common/parse';
import { AuditService } from './audit.service';

@Controller('audit')
export class AuditController {
  constructor(private readonly audit: AuditService) {}

  @Allow('audit.view')
  @Get()
  list(@Query() query: unknown): Promise<AuditPageDto> {
    return this.audit.page(parse(AuditQuerySchema, query));
  }
}
