import { Controller, Get } from '@nestjs/common';
import { SignedIn } from '../auth/access.decorators';
import { buildOpenApi, type Route } from './openapi';

/** Signed-in only: the route list is not secret, but it need not be public either. */
@Controller()
export class OpenApiController {
  // Set once at start-up from the registered controllers (see app.module.ts).
  static routes: readonly Route[] = [];

  @SignedIn()
  @Get('openapi.json')
  document() {
    return buildOpenApi(OpenApiController.routes);
  }
}
