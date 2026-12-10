import { Body, Controller, Get, HttpCode, Inject, Post, Query, Req, Res } from '@nestjs/common';
import {
  PasswordSignInBodySchema,
  PasswordSignUpBodySchema,
  type MeDto,
  type SignInResultDto,
} from '@dahqaan/shared';
import { parse } from '../common/parse';
import type { Response } from 'express';
import { AppError } from '../common/app-error';
import { contextOf, requestIdOf, type AppRequest } from '../common/request-context';
import type { Env } from '../env';
import { ENV } from '../tokens';
import { Public, SignedIn } from './access.decorators';
import { AuthService, type Client } from './auth.service';
import {
  clearLoginCookie,
  clearSessionCookie,
  OIDC_COOKIE,
  setLoginCookie,
  setSessionCookie,
} from './cookies';

const clientOf = (req: AppRequest): Client => ({
  ip: req.ip ?? 'unknown',
  userAgent: req.get('user-agent') ?? '',
  requestId: requestIdOf(req),
});

@Controller()
export class AuthController {
  constructor(
    private readonly auth: AuthService,
    @Inject(ENV) private readonly env: Env,
  ) {}

  @Public()
  @Get('auth/google/start')
  async start(
    @Req() req: AppRequest,
    @Res() res: Response,
    @Query('returnTo') returnTo: unknown,
  ): Promise<void> {
    const { url, state } = await this.auth.start(returnTo, clientOf(req));
    setLoginCookie(res, state);
    res.redirect(302, url);
  }

  /** Browser navigation, so failures redirect to the sign-in page instead of returning JSON. */
  @Public()
  @Get('auth/google/callback')
  async callback(@Req() req: AppRequest, @Res() res: Response): Promise<void> {
    clearLoginCookie(res);
    try {
      const { token, next } = await this.auth.finish(
        req.query,
        (req.cookies as Record<string, unknown> | undefined)?.[OIDC_COOKIE],
        clientOf(req),
      );
      setSessionCookie(res, token);
      res.redirect(302, `${this.env.APP_ORIGIN}${next}`);
    } catch (e) {
      const code = e instanceof AppError ? e.code : 'SIGN_IN_FAILED';
      res.redirect(302, `${this.env.APP_ORIGIN}/sign-in?error=${code}`);
    }
  }

  @SignedIn()
  @Post('auth/logout')
  @HttpCode(204)
  async logout(@Req() req: AppRequest, @Res({ passthrough: true }) res: Response): Promise<void> {
    await this.auth.signOut(contextOf(req), clientOf(req));
    clearSessionCookie(res);
  }

  @Public()
  @Post('auth/password/sign-up')
  @HttpCode(202)
  async signUp(@Req() req: AppRequest, @Body() body: unknown): Promise<{ message: string }> {
    await this.auth.signUpWithPassword(parse(PasswordSignUpBodySchema, body), clientOf(req));
    return {
      message:
        'Thank you. If this email can be used, your account is now waiting for an admin to approve it.',
    };
  }

  @Public()
  @Post('auth/password/sign-in')
  @HttpCode(200)
  async passwordSignIn(
    @Req() req: AppRequest,
    @Res({ passthrough: true }) res: Response,
    @Body() body: unknown,
  ): Promise<SignInResultDto> {
    const { token, next } = await this.auth.signInWithPassword(
      parse(PasswordSignInBodySchema, body),
      clientOf(req),
    );
    setSessionCookie(res, token);
    return { next };
  }

  @SignedIn()
  @Get('me')
  me(@Req() req: AppRequest): MeDto {
    return this.auth.me(contextOf(req));
  }
}
