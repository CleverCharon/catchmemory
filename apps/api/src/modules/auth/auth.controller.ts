import {
  BadRequestException,
  Body,
  Controller,
  Get,
  Headers,
  Inject,
  Post
} from "@nestjs/common";
import { extractBearerToken } from "./bearer-token";
import { AuthService } from "./auth.service";
import { ImpersonationService } from "../impersonation/impersonation.service";

interface RegisterBody {
  username: string;
  password: string;
  confirmPassword: string;
  phone: string;
  verificationCode: string;
  inviteCode?: string;
}

interface PasswordLoginBody {
  username: string;
  password: string;
}

interface PhoneLoginBody {
  phone: string;
  verificationCode: string;
}

interface SendVerificationCodeBody {
  phone: string;
  scene: "REGISTER" | "LOGIN";
}

interface ImpersonationExchangeBody {
  token: string;
}

@Controller("auth")
export class AuthController {
  constructor(
    @Inject(AuthService) private readonly authService: AuthService,
    @Inject(ImpersonationService)
    private readonly impersonationService: ImpersonationService
  ) {}

  @Post("register")
  register(@Body() body: RegisterBody) {
    return this.authService.register(body);
  }

  @Post("login/password")
  loginWithPassword(@Body() body: PasswordLoginBody) {
    return this.authService.loginWithPassword(body);
  }

  @Post("login/phone")
  loginWithPhone(@Body() body: PhoneLoginBody) {
    return this.authService.loginWithPhone(body);
  }

  @Post("verification-code")
  sendVerificationCode(@Body() body: SendVerificationCodeBody) {
    return this.authService.sendVerificationCode(body);
  }

  @Post("impersonate/exchange")
  exchangeImpersonation(@Body() body: ImpersonationExchangeBody) {
    return this.impersonationService.exchangeImpersonationToken(body.token ?? "");
  }

  @Get("me")
  getCurrentUser(@Headers("authorization") authorization?: string) {
    let token = "";

    try {
      token = extractBearerToken(authorization);
    } catch {
      throw new BadRequestException("\u7f3a\u5c11\u767b\u5f55\u4ee4\u724c\u3002");
    }

    return this.authService.getCurrentUser(token);
  }
}
