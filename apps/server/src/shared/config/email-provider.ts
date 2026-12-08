// AD-35: chọn cách gửi email và các khoá bắt buộc theo cách đã chọn. Tách khỏi env.ts
// (env.ts đọc process.env ngay lúc import) để unit test gọi thẳng được.

export type EmailProvider = "resend" | "smtp";
export type EmailSenderKind = "console" | EmailProvider;

interface EmailSelectionConfig {
  EMAIL_PROVIDER: EmailProvider;
  DEV_SKIP_EMAIL_SENDING: boolean;
}

interface EmailRequirementConfig extends EmailSelectionConfig {
  NODE_ENV: "development" | "production" | "test";
  OTP_HARDCODE: boolean;
  RESEND_API_KEY?: string | undefined;
  RESEND_FROM_EMAIL?: string | undefined;
  SMTP_USER?: string | undefined;
  SMTP_PASS?: string | undefined;
  SMTP_FROM?: string | undefined;
}

/** DEV_SKIP_EMAIL_SENDING thắng mọi lựa chọn (chỉ in ra console); còn lại theo EMAIL_PROVIDER. */
export function selectEmailSender(config: EmailSelectionConfig): EmailSenderKind {
  return config.DEV_SKIP_EMAIL_SENDING ? "console" : config.EMAIL_PROVIDER;
}

/**
 * Tên các biến còn thiếu của cách gửi đang chọn. Bắt buộc khi NODE_ENV=production, hoặc
 * khi email gửi thật (không OTP_HARDCODE, không DEV_SKIP_EMAIL_SENDING) — giữ nguyên điều
 * kiện đã có với Resend, chỉ đổi bộ khoá theo EMAIL_PROVIDER.
 */
export function missingEmailProviderKeys(config: EmailRequirementConfig): string[] {
  const required = config.NODE_ENV === "production" || (!config.OTP_HARDCODE && !config.DEV_SKIP_EMAIL_SENDING);
  if (!required) return [];

  const keys =
    config.EMAIL_PROVIDER === "smtp"
      ? (["SMTP_USER", "SMTP_PASS", "SMTP_FROM"] as const)
      : (["RESEND_API_KEY", "RESEND_FROM_EMAIL"] as const);
  return keys.filter((key) => !config[key]);
}
