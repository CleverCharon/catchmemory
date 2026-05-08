import {
  BadRequestException,
  Inject,
  Injectable,
  InternalServerErrorException,
  UnauthorizedException
} from "@nestjs/common";
import { createHmac, randomUUID } from "node:crypto";
import { AppConfigService } from "../../config/app-config.service";

interface AliyunSmsResponse<TModel = Record<string, unknown>> {
  Code?: string;
  Message?: string;
  Success?: boolean;
  RequestId?: string;
  Model?: TModel;
}

interface CheckSmsVerifyCodeModel {
  VerifyResult?: string;
}

@Injectable()
export class SmsVerificationService {
  constructor(
    @Inject(AppConfigService) private readonly config: AppConfigService
  ) {}

  async sendLoginOrRegisterCode(phone: string) {
    const sms = this.config.sms;

    if (!this.isProviderEnabled()) {
      return {
        provider: "MOCK" as const,
        message: `验证码已发送。当前仍支持测试验证码 ${sms.fixedCode}。`,
        retryAfterSeconds: sms.intervalSeconds,
        expiresInSeconds: sms.validTimeSeconds
      };
    }

    this.ensureProviderConfigured();

    const templateParam = JSON.stringify({
      code: "##code##",
      min: String(Math.max(1, Math.ceil(sms.validTimeSeconds / 60)))
    });

    await this.callAliyun(
      "SendSmsVerifyCode",
      this.withOptionalSchemeName({
        PhoneNumber: phone,
        SignName: sms.signName,
        TemplateCode: sms.templateCode,
        TemplateParam: templateParam,
        CodeLength: String(sms.codeLength),
        ValidTime: String(sms.validTimeSeconds),
        DuplicatePolicy: "1",
        Interval: String(sms.intervalSeconds),
        ReturnVerifyCode: "false",
        CodeType: "1",
        OutId: randomUUID()
      })
    );

    return {
      provider: "ALIYUN" as const,
      message: "验证码已发送，请留意手机短信。",
      retryAfterSeconds: sms.intervalSeconds,
      expiresInSeconds: sms.validTimeSeconds
    };
  }

  async verifyCode(phone: string, verificationCode: string) {
    const code = verificationCode.trim();
    const sms = this.config.sms;

    if (!code) {
      throw new BadRequestException("请输入验证码。");
    }

    if (sms.fixedCodeAlwaysValid && code === sms.fixedCode) {
      return {
        provider: "FIXED" as const
      };
    }

    if (!this.isProviderEnabled()) {
      throw new BadRequestException(
        `验证码错误，当前测试验证码为 ${sms.fixedCode}。`
      );
    }

    this.ensureProviderConfigured();

    const payload = await this.callAliyun<CheckSmsVerifyCodeModel>(
      "CheckSmsVerifyCode",
      this.withOptionalSchemeName({
        PhoneNumber: phone,
        VerifyCode: code,
        CaseAuthPolicy: "1"
      })
    );

    if (payload.Model?.VerifyResult !== "PASS") {
      throw new BadRequestException("验证码错误或已失效，请重新输入。");
    }

    return {
      provider: "ALIYUN" as const
    };
  }

  private isProviderEnabled() {
    return this.config.sms.enabled && this.hasProviderConfig();
  }

  private hasProviderConfig() {
    const sms = this.config.sms;
    return Boolean(
      sms.accessKeyId && sms.accessKeySecret && sms.signName && sms.templateCode
    );
  }

  private ensureProviderConfigured() {
    if (this.hasProviderConfig()) {
      return;
    }

    throw new InternalServerErrorException(
      "短信认证服务尚未配置完整，请在 .env 中补充 ALIYUN_SMS_ACCESS_KEY_ID、ALIYUN_SMS_ACCESS_KEY_SECRET、ALIYUN_SMS_SIGN_NAME 和 ALIYUN_SMS_TEMPLATE_CODE。"
    );
  }

  private withOptionalSchemeName(input: Record<string, string>) {
    const schemeName = this.config.sms.schemeName;

    if (!schemeName) {
      return input;
    }

    return {
      ...input,
      SchemeName: schemeName
    };
  }

  private async callAliyun<TModel = Record<string, unknown>>(
    action: string,
    actionParams: Record<string, string>
  ) {
    const sms = this.config.sms;
    const signedParams = this.signRpcParams({
      AccessKeyId: sms.accessKeyId,
      Action: action,
      Format: "JSON",
      SignatureMethod: "HMAC-SHA1",
      SignatureNonce: randomUUID(),
      SignatureVersion: "1.0",
      Timestamp: this.buildTimestamp(),
      Version: "2017-05-25",
      ...actionParams
    });

    const requestUrl = `${sms.endpoint.replace(/\/+$/, "")}/?${this.buildQueryString(
      signedParams
    )}`;

    let response: Response;

    try {
      response = await fetch(requestUrl, {
        method: "GET"
      });
    } catch {
      throw new InternalServerErrorException(
        "短信服务暂时不可用，请稍后再试。"
      );
    }

    const payload = (await response
      .json()
      .catch(() => null)) as AliyunSmsResponse<TModel> | null;

    if (!response.ok) {
      throw this.mapAliyunError(response.status, payload);
    }

    if (!payload || payload.Success !== true || payload.Code !== "OK") {
      throw new BadRequestException(
        this.buildAliyunMessage(payload?.Code, payload?.Message)
      );
    }

    return payload;
  }

  private mapAliyunError(
    status: number,
    payload: AliyunSmsResponse<unknown> | null
  ) {
    const message = this.buildAliyunMessage(payload?.Code, payload?.Message);

    if (status === 401 || status === 403) {
      return new UnauthorizedException(message);
    }

    if (status >= 400 && status < 500) {
      return new BadRequestException(message);
    }

    return new InternalServerErrorException(message);
  }

  private buildAliyunMessage(code?: string, message?: string) {
    if (code && message) {
      return `短信服务错误：${code} - ${message}`;
    }

    if (message) {
      return `短信服务错误：${message}`;
    }

    return "短信服务请求失败，请稍后再试。";
  }

  private signRpcParams(params: Record<string, string>) {
    const canonicalized = Object.keys(params)
      .sort()
      .map((key) => `${this.percentEncode(key)}=${this.percentEncode(params[key])}`)
      .join("&");

    const stringToSign = `GET&${this.percentEncode("/")}&${this.percentEncode(
      canonicalized
    )}`;

    const signature = createHmac(
      "sha1",
      `${this.config.sms.accessKeySecret}&`
    )
      .update(stringToSign)
      .digest("base64");

    return {
      ...params,
      Signature: signature
    };
  }

  private buildQueryString(params: Record<string, string>) {
    return Object.keys(params)
      .sort()
      .map((key) => `${this.percentEncode(key)}=${this.percentEncode(params[key])}`)
      .join("&");
  }

  private buildTimestamp() {
    return new Date().toISOString().replace(/\.\d{3}Z$/, "Z");
  }

  private percentEncode(value: string) {
    return encodeURIComponent(value)
      .replace(/\!/g, "%21")
      .replace(/\'/g, "%27")
      .replace(/\(/g, "%28")
      .replace(/\)/g, "%29")
      .replace(/\*/g, "%2A");
  }
}
