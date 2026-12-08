import { asClass, asFunction, asValue, createContainer, type AwilixContainer } from "awilix";
import type { Redis } from "ioredis";
import type { Server as SocketIOServer } from "socket.io";
import { prisma } from "./infrastructure/prisma";
import { redis } from "./infrastructure/redis";
import { RedisRateLimiter } from "./infrastructure/redis-rate-limiter";
import { RedisTokenBlacklist } from "./infrastructure/redis-token-blacklist";
import { RedisAccountSuspensionStore } from "./infrastructure/redis-account-suspension-store";
import { RedisSessionRevocationStore } from "./infrastructure/redis-session-revocation-store";
import { RedisOtpStore } from "./infrastructure/redis-otp-store";
import { WorkerPasswordHasher } from "./infrastructure/worker-password-hasher";
import { ResendEmailSender } from "./infrastructure/resend-email-sender";
import { ConsoleEmailSender } from "./infrastructure/console-email-sender";
import { SmtpEmailSender } from "./infrastructure/smtp-email-sender";
import { NoopRealtimeNotifier } from "./infrastructure/noop-realtime-notifier";
import { SocketIoRealtimeNotifier } from "./infrastructure/socket-realtime-notifier";
import { GoogleAuthClient } from "./infrastructure/google-auth-client";
import { RedisCompanyInviteCodeStore } from "./infrastructure/redis-company-invite-code-store";
import { CloudinaryMediaStorage } from "./infrastructure/cloudinary-media-storage";
import { VnpayGatewayAdapter } from "./infrastructure/vnpay-gateway-adapter";
import { MomoGatewayAdapter } from "./infrastructure/momo-gateway-adapter";
import { SepayGatewayAdapter } from "./infrastructure/sepay-gateway-adapter";
import { GeminiCatalogMatchVerifier } from "./infrastructure/gemini-catalog-match-verifier";
import { UserRepository } from "./modules/users/user.repository";
import { CompanyRepository } from "./modules/companies/company.repository";
import { EmployerRepository } from "./modules/employers/employer.repository";
import { EmployerIdentityCache } from "./modules/employers/employer-identity-cache";
import { SessionRevocationService } from "./modules/auth/session-revocation.service";
import { CatalogRateLimitService } from "./modules/shared/catalog-rate-limit.service";
import { CatalogSuggestionNotifier } from "./modules/shared/catalog-suggestion-notifier.service";
import { logger, type Logger } from "./shared/logger";
import { config } from "./shared/config/env";
import { selectEmailSender } from "./shared/config/email-provider";
import type { RateLimiter } from "./shared/ports/RateLimiter";
import type { TokenBlacklist } from "./shared/ports/TokenBlacklist";
import type { AccountSuspensionStore } from "./shared/ports/AccountSuspensionStore";
import type { SessionRevocationStore } from "./shared/ports/SessionRevocationStore";
import type { OtpStore } from "./shared/ports/OtpStore";
import type { PasswordHasher } from "./shared/ports/PasswordHasher";
import type { EmailSender } from "./shared/ports/EmailSender";
import type { RealtimeNotifier } from "./shared/ports/RealtimeNotifier";
import type { CompanyInviteCodeStore } from "./shared/ports/CompanyInviteCodeStore";
import type { MediaStorage } from "./shared/ports/MediaStorage";
import type { PaymentGatewayAdapter } from "./shared/ports/PaymentGatewayAdapter";
import type { CatalogMatchVerifier } from "./shared/ports/CatalogMatchVerifier";
import type { PaymentProvider, PrismaClient } from "@prisma/client";

// Cradle gốc — mỗi module nghiệp vụ mở rộng type này khi đăng ký thêm
// controller/service/repository của mình (asClass), theo pattern demo ở
// modules/health. Infra dùng chung nhiều module (Redis, email, OAuth,
// UserRepository, CompanyRepository — dùng chéo employers/companies, xem
// PROJECT_STRUCTURE.md §5) đăng ký tập trung ở đây thay vì trong từng *.routes.ts.
export interface Cradle {
  prisma: PrismaClient;
  logger: Logger;
  config: typeof config;
  redis: Redis;
  rateLimiter: RateLimiter;
  tokenBlacklist: TokenBlacklist;
  // Cờ khoá tài khoản cho authenticate/Socket.IO (AD-17).
  accountSuspensionStore: AccountSuspensionStore;
  // Mốc "đăng xuất mọi thiết bị" cho authenticate/Socket.IO (AD-18).
  sessionRevocationStore: SessionRevocationStore;
  // Dùng chung bởi auth (đặt lại mật khẩu) và users (nút Admin "Buộc đăng xuất").
  sessionRevocationService: SessionRevocationService;
  otpStore: OtpStore;
  passwordHasher: PasswordHasher;
  emailSender: EmailSender;
  // Bản Socket.IO khi gateway khởi tạo được, fallback no-op nếu lỗi —
  // NotificationsService/messaging chỉ phụ thuộc interface.
  socketIoServer?: SocketIOServer;
  realtimeNotifier: RealtimeNotifier;
  googleAuthClient: GoogleAuthClient;
  companyInviteCodeStore: CompanyInviteCodeStore;
  mediaStorage: MediaStorage;
  userRepository: UserRepository;
  companyRepository: CompanyRepository;
  // Dùng chéo bởi employers (chủ sở hữu) và subscriptions (đọc companyId/
  // isCompanyAdmin lúc checkout, xem employer.repository.ts) — cùng lý do
  // CompanyRepository đã được đăng ký tập trung ở đây từ Phase 4.
  employerRepository: EmployerRepository;
  // AD-19: userId → {employerId, companyId} trong bộ nhớ cho requireEmployer của
  // các service phía Employer. Bắt buộc singleton (scoped thì mỗi request một Map rỗng).
  employerIdentityCache: EmployerIdentityCache;
  vnpayGatewayAdapter: PaymentGatewayAdapter;
  momoGatewayAdapter: PaymentGatewayAdapter;
  sepayGatewayAdapter: PaymentGatewayAdapter;
  paymentGatewayAdapters: Record<PaymentProvider, PaymentGatewayAdapter>;
  // Dùng chung bởi skills và education-catalog (Skill/University/Major cùng cơ
  // chế PENDING — docs/06-backend/cv-ai-extraction-phase2/PLAN.md Quyết định #3/#4).
  catalogRateLimitService: CatalogRateLimitService;
  catalogMatchVerifier: CatalogMatchVerifier;
  // Phụ thuộc notificationsService (đăng ký ở notificationsRouter) — chỉ resolve
  // lúc có request nên không phụ thuộc thứ tự mount.
  catalogSuggestionNotifier: CatalogSuggestionNotifier;
}

export function buildContainer(): AwilixContainer<Cradle> {
  const container = createContainer<Cradle>();

  container.register({
    prisma: asValue(prisma),
    logger: asValue(logger),
    config: asValue(config),
    redis: asValue(redis),
    rateLimiter: asClass(RedisRateLimiter).singleton(),
    tokenBlacklist: asClass(RedisTokenBlacklist).singleton(),
    accountSuspensionStore: asClass(RedisAccountSuspensionStore).singleton(),
    sessionRevocationStore: asClass(RedisSessionRevocationStore).singleton(),
    // Phụ thuộc realtimeNotifier (đăng ký trong registerRealtime) — chỉ resolve
    // lúc có request nên không phụ thuộc thứ tự đăng ký.
    sessionRevocationService: asClass(SessionRevocationService).singleton(),
    otpStore: asClass(RedisOtpStore).singleton(),
    // AD-31 D6: bcrypt chạy trong 2 worker_threads, không chặn luồng chính.
    // asFunction: chế độ PROXY của awilix sẽ báo lỗi nếu constructor đọc các tuỳ chọn
    // không đăng ký (createWorker, poolSize, timeoutMs).
    passwordHasher: asFunction((cradle: Cradle) => new WorkerPasswordHasher({ logger: cradle.logger })).singleton(),
    // AD-35: DEV_SKIP_EMAIL_SENDING ⇒ console; còn lại theo EMAIL_PROVIDER (resend | smtp).
    emailSender: {
      console: asClass(ConsoleEmailSender).singleton(),
      resend: asClass(ResendEmailSender).singleton(),
      // asFunction: chế độ PROXY của awilix báo lỗi nếu constructor đọc tuỳ chọn không đăng ký (createTransport).
      smtp: asFunction((cradle: Cradle) => new SmtpEmailSender({ config: cradle.config, logger: cradle.logger })).singleton(),
    }[selectEmailSender(config)],
    // realtimeNotifier KHÔNG đăng ký ở đây: phụ thuộc instance Socket.IO tạo
    // lúc runtime — xem registerRealtime() bên dưới, gọi từ main.ts.
    googleAuthClient: asClass(GoogleAuthClient).singleton(),
    companyInviteCodeStore: asClass(RedisCompanyInviteCodeStore).singleton(),
    mediaStorage: asClass(CloudinaryMediaStorage).singleton(),
    userRepository: asClass(UserRepository).singleton(),
    companyRepository: asClass(CompanyRepository).singleton(),
    employerRepository: asClass(EmployerRepository).singleton(),
    employerIdentityCache: asClass(EmployerIdentityCache).singleton(),
    vnpayGatewayAdapter: asClass(VnpayGatewayAdapter).singleton(),
    momoGatewayAdapter: asClass(MomoGatewayAdapter).singleton(),
    sepayGatewayAdapter: asClass(SepayGatewayAdapter).singleton(),
    paymentGatewayAdapters: asFunction(
      (cradle: Cradle): Record<PaymentProvider, PaymentGatewayAdapter> => ({
        VNPAY: cradle.vnpayGatewayAdapter,
        MOMO: cradle.momoGatewayAdapter,
        SEPAY: cradle.sepayGatewayAdapter,
      }),
    ).singleton(),
    catalogRateLimitService: asClass(CatalogRateLimitService).singleton(),
    catalogMatchVerifier: asClass(GeminiCatalogMatchVerifier).singleton(),
    catalogSuggestionNotifier: asClass(CatalogSuggestionNotifier).singleton(),
  });

  return container;
}

/**
 * Đăng ký realtimeNotifier theo kết quả khởi tạo Socket.IO. `io` = null nghĩa
 * là gateway lỗi → dùng bản no-op để REST API vẫn chạy (chỉ mất realtime).
 */
export function registerRealtime(container: AwilixContainer<Cradle>, io: SocketIOServer | null): void {
  if (io) {
    container.register({
      socketIoServer: asValue(io),
      realtimeNotifier: asClass(SocketIoRealtimeNotifier).singleton(),
    });
  } else {
    container.register({ realtimeNotifier: asClass(NoopRealtimeNotifier).singleton() });
  }
}
