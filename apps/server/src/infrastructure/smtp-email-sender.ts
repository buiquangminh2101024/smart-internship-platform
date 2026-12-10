import nodemailer from "nodemailer";
import type { Logger } from "../shared/logger";
import type { EmailMessage, EmailSender } from "../shared/ports/EmailSender";
import { AppError } from "../shared/errors/AppError";
import { isReservedTestEmail } from "../shared/email/reserved-email-domains";

export interface SmtpConfig {
  SMTP_HOST: string;
  SMTP_PORT: number;
  SMTP_SECURE: boolean;
  SMTP_USER?: string | undefined;
  SMTP_PASS?: string | undefined;
  SMTP_FROM?: string | undefined;
}

/** Phần của transport nodemailer mà adapter dùng — tách ra để unit test thay bằng bản giả. */
export interface SmtpTransport {
  sendMail(mail: { from: string; to: string; subject: string; html: string }): Promise<unknown>;
}

export interface ResolvedSmtpConfig {
  SMTP_HOST: string;
  SMTP_PORT: number;
  SMTP_SECURE: boolean;
  SMTP_USER: string;
  SMTP_PASS: string;
  SMTP_FROM: string;
}

export type SmtpTransportFactory = (config: ResolvedSmtpConfig) => SmtpTransport;

const defaultTransportFactory: SmtpTransportFactory = (config) =>
  nodemailer.createTransport({
    host: config.SMTP_HOST,
    port: config.SMTP_PORT,
    secure: config.SMTP_SECURE,
    auth: { user: config.SMTP_USER, pass: config.SMTP_PASS },
  });

/**
 * AD-35: gửi email qua SMTP (Gmail + App Password trên bản deploy), chọn bằng
 * EMAIL_PROVIDER=smtp. Giống ResendEmailSender: kiểm config lười trong send() (instance
 * được resolve ngay cả khi không gửi gì), lỗi gửi ném AppError 502 để outbox thử lại.
 *
 * Địa chỉ thuộc tên miền dành riêng cho thử nghiệm (dữ liệu giả `.local`, `example.com`…)
 * thì không gửi, chỉ ghi log và trả về như đã gửi — để outbox đánh dấu xong thay vì thử
 * lại 5 lần, và không làm cạn hạn mức người nhận mỗi ngày của Gmail.
 */
export class SmtpEmailSender implements EmailSender {
  private readonly smtpConfig: SmtpConfig;
  private readonly logger: Logger;
  private readonly createTransport: SmtpTransportFactory;
  private transport: SmtpTransport | null = null;

  constructor({
    config,
    logger,
    createTransport = defaultTransportFactory,
  }: {
    config: SmtpConfig;
    logger: Logger;
    createTransport?: SmtpTransportFactory;
  }) {
    this.smtpConfig = config;
    this.logger = logger;
    this.createTransport = createTransport;
  }

  async send(message: EmailMessage): Promise<void> {
    if (isReservedTestEmail(message.to)) {
      this.logger.info("[email] Bỏ qua địa chỉ thử nghiệm, không gửi", { to: message.to, subject: message.subject });
      return;
    }

    const { SMTP_USER, SMTP_PASS, SMTP_FROM } = this.smtpConfig;
    if (!SMTP_USER || !SMTP_PASS || !SMTP_FROM) {
      throw new AppError(500, "SMTP_USER/SMTP_PASS/SMTP_FROM is not configured");
    }

    this.transport ??= this.createTransport({
      SMTP_HOST: this.smtpConfig.SMTP_HOST,
      SMTP_PORT: this.smtpConfig.SMTP_PORT,
      SMTP_SECURE: this.smtpConfig.SMTP_SECURE,
      SMTP_USER,
      SMTP_PASS,
      SMTP_FROM,
    });

    try {
      await this.transport.sendMail({ from: SMTP_FROM, to: message.to, subject: message.subject, html: message.html });
    } catch (error) {
      const reason = error instanceof Error ? error.message : String(error);
      throw new AppError(502, `Failed to send email: ${reason}`);
    }
  }
}
