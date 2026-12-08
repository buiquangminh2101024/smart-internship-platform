// Chạy: node --import tsx --test tests/unit/email/smtp-email-sender.test.ts (từ apps/server)
// AD-35 (Phase 14, bước 1b): adapter Gmail SMTP, luật bỏ qua địa chỉ thử nghiệm, chọn
// adapter và khoá bắt buộc theo EMAIL_PROVIDER. Transport là bản giả, không gửi thật.
import { test } from "node:test";
import assert from "node:assert/strict";
import { isReservedTestEmail } from "../../../src/shared/email/reserved-email-domains";
import { SmtpEmailSender, type SmtpConfig, type SmtpTransport } from "../../../src/infrastructure/smtp-email-sender";
import { missingEmailProviderKeys, selectEmailSender } from "../../../src/shared/config/email-provider";
import { AppError } from "../../../src/shared/errors/AppError";
import type { Logger } from "../../../src/shared/logger";

const SMTP: SmtpConfig = {
  SMTP_HOST: "smtp.gmail.com",
  SMTP_PORT: 465,
  SMTP_SECURE: true,
  SMTP_USER: "internhub.demo@gmail.com",
  SMTP_PASS: "app-password",
  SMTP_FROM: "InternHub <internhub.demo@gmail.com>",
};

const MESSAGE = { to: "sinhvien@gmail.com", subject: "Mã OTP", html: "<p>123456</p>" };

function fakes(sendError?: Error) {
  const sent: Array<{ from: string; to: string }> = [];
  const logs: string[] = [];
  let transportsCreated = 0;
  const logger = {
    info: (message: string) => logs.push(message),
    warn: () => {},
    error: () => {},
  } as unknown as Logger;
  const createTransport = (): SmtpTransport => {
    transportsCreated += 1;
    return {
      sendMail: async (mail) => {
        if (sendError) throw sendError;
        sent.push({ from: mail.from, to: mail.to });
      },
    };
  };
  return { sent, logs, logger, createTransport, transportsCreated: () => transportsCreated };
}

test("isReservedTestEmail: đuôi dành riêng và tên miền example.*", () => {
  for (const address of [
    "a@large-demo.local",
    "b@match-demo.local",
    "c@demo-scenario.local",
    "mb247@mbbank.local",
    "d@foo.test",
    "e@foo.invalid",
    "f@foo.example",
    "g@localhost",
    "h@example.com",
    "i@Example.ORG",
    "j@mail.example.net",
    "k@example.com.",
    "khong-co-a-cong",
    "l@",
  ]) {
    assert.equal(isReservedTestEmail(address), true, address);
  }
});

test("isReservedTestEmail: email thật không bị chặn", () => {
  for (const address of [
    "sinhvien@gmail.com",
    "hr@fpt.com.vn",
    "x@examples.com",
    "y@myexample.com",
    "z@local.vn",
    "w@test.com",
  ]) {
    assert.equal(isReservedTestEmail(address), false, address);
  }
});

test("SmtpEmailSender gửi qua transport với SMTP_FROM, tạo transport một lần", async () => {
  const f = fakes();
  const sender = new SmtpEmailSender({ config: SMTP, logger: f.logger, createTransport: f.createTransport });
  await sender.send(MESSAGE);
  await sender.send({ ...MESSAGE, to: "hr@fpt.com.vn" });
  assert.deepEqual(f.sent, [
    { from: SMTP.SMTP_FROM, to: "sinhvien@gmail.com" },
    { from: SMTP.SMTP_FROM, to: "hr@fpt.com.vn" },
  ]);
  assert.equal(f.transportsCreated(), 1);
});

test("SmtpEmailSender bỏ qua địa chỉ thử nghiệm: không gửi, không lỗi, có log", async () => {
  const f = fakes();
  const sender = new SmtpEmailSender({ config: SMTP, logger: f.logger, createTransport: f.createTransport });
  await sender.send({ ...MESSAGE, to: "ung-vien-1@large-demo.local" });
  assert.equal(f.sent.length, 0);
  assert.equal(f.transportsCreated(), 0);
  assert.equal(f.logs.length, 1);
});

test("SmtpEmailSender bỏ qua địa chỉ thử nghiệm kể cả khi thiếu config", async () => {
  const f = fakes();
  const sender = new SmtpEmailSender({
    config: { ...SMTP, SMTP_PASS: undefined },
    logger: f.logger,
    createTransport: f.createTransport,
  });
  await sender.send({ ...MESSAGE, to: "a@example.com" });
  assert.equal(f.sent.length, 0);
});

test("SmtpEmailSender thiếu config ⇒ AppError 500 (kiểm lười lúc gửi)", async () => {
  for (const key of ["SMTP_USER", "SMTP_PASS", "SMTP_FROM"] as const) {
    const f = fakes();
    const sender = new SmtpEmailSender({
      config: { ...SMTP, [key]: undefined },
      logger: f.logger,
      createTransport: f.createTransport,
    });
    await assert.rejects(sender.send(MESSAGE), (error: unknown) => error instanceof AppError && error.statusCode === 500);
    assert.equal(f.transportsCreated(), 0, key);
  }
});

test("SmtpEmailSender lỗi SMTP ⇒ AppError 502 để outbox thử lại", async () => {
  const f = fakes(new Error("Invalid login: 535-5.7.8 Username and Password not accepted"));
  const sender = new SmtpEmailSender({ config: SMTP, logger: f.logger, createTransport: f.createTransport });
  await assert.rejects(
    sender.send(MESSAGE),
    (error: unknown) => error instanceof AppError && error.statusCode === 502 && error.message.includes("535-5.7.8"),
  );
});

test("selectEmailSender: DEV_SKIP_EMAIL_SENDING thắng, còn lại theo EMAIL_PROVIDER", () => {
  assert.equal(selectEmailSender({ EMAIL_PROVIDER: "smtp", DEV_SKIP_EMAIL_SENDING: true }), "console");
  assert.equal(selectEmailSender({ EMAIL_PROVIDER: "resend", DEV_SKIP_EMAIL_SENDING: true }), "console");
  assert.equal(selectEmailSender({ EMAIL_PROVIDER: "smtp", DEV_SKIP_EMAIL_SENDING: false }), "smtp");
  assert.equal(selectEmailSender({ EMAIL_PROVIDER: "resend", DEV_SKIP_EMAIL_SENDING: false }), "resend");
});

const BASE = {
  NODE_ENV: "production" as const,
  OTP_HARDCODE: false,
  DEV_SKIP_EMAIL_SENDING: false,
};

test("missingEmailProviderKeys: production + smtp chỉ cần khoá SMTP", () => {
  assert.deepEqual(missingEmailProviderKeys({ ...BASE, EMAIL_PROVIDER: "smtp" }), ["SMTP_USER", "SMTP_PASS", "SMTP_FROM"]);
  assert.deepEqual(
    missingEmailProviderKeys({ ...BASE, EMAIL_PROVIDER: "smtp", SMTP_USER: "u", SMTP_PASS: "p", SMTP_FROM: "f" }),
    [],
  );
});

test("missingEmailProviderKeys: production + resend chỉ cần khoá Resend", () => {
  assert.deepEqual(missingEmailProviderKeys({ ...BASE, EMAIL_PROVIDER: "resend" }), ["RESEND_API_KEY", "RESEND_FROM_EMAIL"]);
  assert.deepEqual(
    missingEmailProviderKeys({ ...BASE, EMAIL_PROVIDER: "resend", RESEND_API_KEY: "k", RESEND_FROM_EMAIL: "f" }),
    [],
  );
});

test("missingEmailProviderKeys: production vẫn bắt buộc dù OTP_HARDCODE=true", () => {
  assert.deepEqual(missingEmailProviderKeys({ ...BASE, OTP_HARDCODE: true, EMAIL_PROVIDER: "smtp", SMTP_USER: "u" }), [
    "SMTP_PASS",
    "SMTP_FROM",
  ]);
});

test("missingEmailProviderKeys: dev có OTP_HARDCODE hoặc DEV_SKIP_EMAIL_SENDING thì không bắt buộc", () => {
  const dev = { ...BASE, NODE_ENV: "development" as const };
  assert.deepEqual(missingEmailProviderKeys({ ...dev, OTP_HARDCODE: true, EMAIL_PROVIDER: "smtp" }), []);
  assert.deepEqual(missingEmailProviderKeys({ ...dev, DEV_SKIP_EMAIL_SENDING: true, EMAIL_PROVIDER: "resend" }), []);
  assert.deepEqual(missingEmailProviderKeys({ ...dev, EMAIL_PROVIDER: "smtp" }), ["SMTP_USER", "SMTP_PASS", "SMTP_FROM"]);
});
