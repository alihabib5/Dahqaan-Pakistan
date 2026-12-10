import { Body, Controller, Delete, Get, Param, Patch, Post, Req } from '@nestjs/common';
import {
  GrantRoleBodySchema,
  IdSchema,
  UpdateUserStatusBodySchema,
  type UserDto,
} from '@dahqaan/shared';
import { Allow } from '../auth/access.decorators';
import { parse } from '../common/parse';
import { contextOf, requestIdOf, type AppRequest } from '../common/request-context';
import { UsersService } from './users.service';

@Controller('users')
export class UsersController {
  constructor(private readonly users: UsersService) {}

  @Allow('user.manage')
  @Get()
  list(): Promise<UserDto[]> {
    return this.users.list();
  }

  @Allow('user.manage')
  @Get(':id')
  get(@Param('id') id: string): Promise<UserDto> {
    return this.users.get(parse(IdSchema, id));
  }

  @Allow('user.manage')
  @Patch(':id')
  setStatus(
    @Req() req: AppRequest,
    @Param('id') id: string,
    @Body() body: unknown,
  ): Promise<UserDto> {
    const { status, version } = parse(UpdateUserStatusBodySchema, body);
    return this.users.setStatus(
      contextOf(req),
      parse(IdSchema, id),
      status,
      version,
      requestIdOf(req),
    );
  }

  @Allow('user.manage')
  @Post(':id/roles')
  grant(@Req() req: AppRequest, @Param('id') id: string, @Body() body: unknown): Promise<UserDto> {
    return this.users.grant(
      contextOf(req),
      parse(IdSchema, id),
      parse(GrantRoleBodySchema, body),
      requestIdOf(req),
    );
  }

  @Allow('user.manage')
  @Delete(':id/roles/:grantId')
  revoke(
    @Req() req: AppRequest,
    @Param('id') id: string,
    @Param('grantId') grantId: string,
  ): Promise<UserDto> {
    return this.users.revoke(
      contextOf(req),
      parse(IdSchema, id),
      parse(IdSchema, grantId),
      requestIdOf(req),
    );
  }
}
