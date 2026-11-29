import { randomBytes } from "node:crypto";
import type {
  JobPromotionPurchaseStatus,
  Payment,
  PaymentMethod,
  PaymentProvider,
  PaymentStatus,
  PrismaClient,
  TransactionStatus,
} from "@prisma/client";
import { AppError } from "../../shared/errors/AppError";
import type { Logger } from "../../shared/logger";
import type { PaymentGatewayAdapter, RawIpnPayload } from "../../shared/ports/PaymentGatewayAdapter";
import type { PromotionPurchasePaymentHooks } from "../../shared/ports/PromotionPurchasePaymentHooks";
import type { AuditLogService } from "../audit-log/audit-log.service";
import type { CompanyRepository } from "../companies/company.repository";
import type { NotificationsService } from "../notifications/notifications.service";
import type { CompanySubscriptionRepository } from "../subscriptions/company-subscription.repository";
import type { UserRepository } from "../users/user.repository";
import type { PaymentCallbackLogRepository } from "./payment-callback-log.repository";
import type { PaymentMethodRepository } from "./payment-method.repository";
import type { PaymentRepository } from "./payment.repository";
import type { TransactionRepository } from "./transaction.repository";

interface PaymentsConfig {
  DEV_SKIP_PAYMENT_GATEWAY: boolean;
  VNPAY_RETURN_URL: string;
  MOMO_RETURN_URL: string;
  SEPAY_RETURN_URL: string;
}

type CheckoutResult = {
  paymentUrl: string;
  orderCode: string;
  paymentForm?: { action: string; fields: Record<string, string> };
};

/** Kết quả tra đơn cho trang return — một trong hai nhánh (AD-30 đợt 2). */
export type PaymentOrderStatus =
  | { status: PaymentStatus; kind: "SUBSCRIPTION"; companySubscriptionId: string }
  | {
      status: PaymentStatus;
      kind: "PROMOTION_PURCHASE";
      promotionPurchaseId: string;
      companyId: string;
      promotionPurchaseStatus: JobPromotionPurchaseStatus;
    };

/** Đích thanh toán: một kỳ gói hoặc một lần mua lẻ lượt tăng hiển thị. */
type CheckoutTarget = { companySubscriptionId: string } | { promotionPurchaseId: string };

// Module `payments` sở hữu Payment/Transaction/PaymentCallbackLog/PaymentMethod
// và cả 2 gateway adapter. Gọi ngược CompanySubscriptionRepository (thuộc
// module `subscriptions`) khi IPN xác nhận thành công — 2 module biết nhau
// trực tiếp trong cùng process, không qua message queue (đúng quyết định
// monolith đã chốt, xem ARCHITECTURE_DECISIONS.md AD-6 và PLAN.md Phần 2).
export class PaymentsService {
  private readonly paymentRepository: PaymentRepository;
  private readonly transactionRepository: TransactionRepository;
  private readonly paymentMethodRepository: PaymentMethodRepository;
  private readonly paymentCallbackLogRepository: PaymentCallbackLogRepository;
  private readonly companySubscriptionRepository: CompanySubscriptionRepository;
  private readonly paymentGatewayAdapters: Record<PaymentProvider, PaymentGatewayAdapter>;
  private readonly logger: Logger;
  private readonly paymentsConfig: PaymentsConfig;
  private readonly prisma: PrismaClient;
  private readonly companyRepository: CompanyRepository;
  private readonly userRepository: UserRepository;
  private readonly notificationsService: NotificationsService;
  private readonly auditLogService: AuditLogService;
  private readonly promotionPurchaseHooks: PromotionPurchasePaymentHooks | undefined;

  constructor({
    paymentRepository,
    transactionRepository,
    paymentMethodRepository,
    paymentCallbackLogRepository,
    companySubscriptionRepository,
    paymentGatewayAdapters,
    logger,
    config,
    prisma,
    companyRepository,
    userRepository,
    notificationsService,
    auditLogService,
    promotionPurchaseHooks,
  }: {
    paymentRepository: PaymentRepository;
    transactionRepository: TransactionRepository;
    paymentMethodRepository: PaymentMethodRepository;
    paymentCallbackLogRepository: PaymentCallbackLogRepository;
    companySubscriptionRepository: CompanySubscriptionRepository;
    paymentGatewayAdapters: Record<PaymentProvider, PaymentGatewayAdapter>;
    logger: Logger;
    config: PaymentsConfig;
    prisma: PrismaClient;
    companyRepository: CompanyRepository;
    userRepository: UserRepository;
    notificationsService: NotificationsService;
    auditLogService: AuditLogService;
    /** Đăng ký bởi jobPromotionsRouter; thiếu (test cũ) thì nhánh mua lẻ báo lỗi. */
    promotionPurchaseHooks?: PromotionPurchasePaymentHooks;
  }) {
    this.paymentRepository = paymentRepository;
    this.transactionRepository = transactionRepository;
    this.paymentMethodRepository = paymentMethodRepository;
    this.paymentCallbackLogRepository = paymentCallbackLogRepository;
    this.companySubscriptionRepository = companySubscriptionRepository;
    this.paymentGatewayAdapters = paymentGatewayAdapters;
    this.logger = logger;
    this.paymentsConfig = config;
    this.prisma = prisma;
    this.companyRepository = companyRepository;
    this.userRepository = userRepository;
    this.notificationsService = notificationsService;
    this.auditLogService = auditLogService;
    this.promotionPurchaseHooks = promotionPurchaseHooks;
  }

  /**
   * Tạo Payment(PENDING) + gọi gateway để lấy URL redirect + tạo Transaction(INIT).
   * Đích do bên gọi tạo trước và truyền vào: `companySubscriptionId` (SubscriptionsService.checkout)
   * hoặc `promotionPurchaseId` (JobPromotionPurchaseService.checkout, AD-30 đợt 2).
   */
  async createCheckout(
    params: CheckoutTarget & {
      provider: PaymentProvider;
      amount: number;
      orderInfo: string;
      clientIp: string;
    },
  ): Promise<CheckoutResult> {
    const paymentMethod = await this.requirePaymentMethod(params.provider);
    const target =
      "promotionPurchaseId" in params
        ? { promotionPurchaseId: params.promotionPurchaseId }
        : { companySubscriptionId: params.companySubscriptionId };
    const payment = await this.paymentRepository.create({ ...target, amount: params.amount, status: "PENDING" });

    if (this.paymentsConfig.DEV_SKIP_PAYMENT_GATEWAY) {
      return this.completeDevSkippedCheckout(params.provider, payment.id, paymentMethod.id);
    }

    const adapter = this.paymentGatewayAdapters[params.provider];
    const orderCode = this.buildOrderCode(params.provider, payment.id);

    const { paymentUrl, paymentForm } = await adapter.createCheckoutUrl({
      orderCode,
      amount: params.amount,
      orderInfo: params.orderInfo,
      clientIp: params.clientIp,
    });

    await this.transactionRepository.create({
      paymentId: payment.id,
      paymentMethodId: paymentMethod.id,
      orderCode,
      status: "INIT",
    });

    // paymentForm chỉ có với SePay (checkout bằng form POST từ trình duyệt, AD-32).
    return { paymentUrl, orderCode, ...(paymentForm ? { paymentForm } : {}) };
  }

  // DEV ONLY (DEV_SKIP_PAYMENT_GATEWAY=true) — bỏ qua redirect sang VNPay/Momo
  // thật, đánh dấu Payment/Transaction COMPLETED và kích hoạt CompanySubscription
  // ngay lập tức. paymentUrl trỏ thẳng về trang return của app (kèm orderCode),
  // frontend poll GET .../by-order-code/:orderCode thấy COMPLETED ngay — không
  // cần đổi gì ở frontend. Chặn cứng ở production (env.ts).
  private async completeDevSkippedCheckout(
    provider: PaymentProvider,
    paymentId: string,
    paymentMethodId: string,
  ): Promise<CheckoutResult> {
    this.logger.warn("DEV_SKIP_PAYMENT_GATEWAY bypass applied — never enable this in production", {
      paymentId,
      provider,
    });

    const orderCode = this.buildOrderCode(provider, paymentId);
    await this.transactionRepository.create({ paymentId, paymentMethodId, orderCode, status: "SUCCESS" });
    await this.paymentRepository.updateStatus(paymentId, "COMPLETED");
    await this.activateForPayment(paymentId);
    await this.recordCompletedPayment(paymentId);

    const returnUrls: Record<PaymentProvider, string> = {
      VNPAY: this.paymentsConfig.VNPAY_RETURN_URL,
      MOMO: this.paymentsConfig.MOMO_RETURN_URL,
      SEPAY: this.paymentsConfig.SEPAY_RETURN_URL,
    };
    const returnUrl = returnUrls[provider];
    return { paymentUrl: `${returnUrl}?orderCode=${encodeURIComponent(orderCode)}`, orderCode };
  }

  async handleIpn(provider: PaymentProvider, raw: RawIpnPayload): Promise<{ status: number; body: unknown }> {
    // Ghi log TRƯỚC khi xử lý, kể cả khi chữ ký sai — để tra soát sau này.
    await this.logCallback(provider, raw);

    const adapter = this.paymentGatewayAdapters[provider];
    const result = adapter.verifyAndParseIpn(raw);

    // Thông báo hợp lệ nhưng không thuộc loại cần xử lý (vd. SePay TRANSACTION_VOID):
    // đã ghi log ở trên, ack để cổng không gửi lại, không đổi trạng thái.
    if (result.valid && result.ignored) {
      this.logger.info("Payment IPN ignored", { provider, orderCode: result.orderCode, type: result.message });
      return adapter.buildIpnAckResponse("SUCCESS");
    }

    if (!result.valid || !result.orderCode) {
      this.logger.warn("Payment IPN signature invalid", { provider });
      return adapter.buildIpnAckResponse("INVALID_SIGNATURE");
    }

    const transaction = await this.transactionRepository.findByOrderCode(result.orderCode);
    if (!transaction) {
      return adapter.buildIpnAckResponse("ORDER_NOT_FOUND");
    }

    // Idempotency: cổng có thể gọi lại IPN nhiều lần cho cùng 1 giao dịch.
    if (result.providerTransactionId) {
      const existing = await this.transactionRepository.findByProviderTransactionId(result.providerTransactionId);
      if (existing) {
        return adapter.buildIpnAckResponse("ALREADY_PROCESSED");
      }
    }

    let success = result.success === true;

    // AD-32: cổng báo số tiền (SePay — payload IPN không có chữ ký) thì phải
    // khớp Payment.amount mới kích hoạt gói. Lệch ⇒ FAILED, vẫn ack để cổng
    // khỏi gửi lại. VNPay/MoMo không điền amount nên không đi vào nhánh này.
    if (success && result.amount !== undefined) {
      const payment = await this.paymentRepository.findById(transaction.paymentId);
      if (!payment || result.amount !== payment.amount) {
        this.logger.error("Payment IPN amount mismatch — subscription NOT activated", {
          provider,
          orderCode: result.orderCode,
          expected: payment?.amount,
          received: result.amount,
        });
        success = false;
      }
    }

    const transactionStatus: TransactionStatus = success ? "SUCCESS" : "FAILED";
    const paymentStatus: PaymentStatus = success ? "COMPLETED" : "FAILED";

    await this.transactionRepository.updateStatus(transaction.id, {
      status: transactionStatus,
      rawResponse: JSON.stringify(raw.data),
      ...(result.providerTransactionId ? { providerTransactionId: result.providerTransactionId } : {}),
    });
    await this.paymentRepository.updateStatus(transaction.paymentId, paymentStatus);

    if (success) {
      await this.activateForPayment(transaction.paymentId);
      await this.recordCompletedPayment(transaction.paymentId);
    }

    return adapter.buildIpnAckResponse("SUCCESS");
  }

  /** Dùng bởi SubscriptionsService cho GET /subscriptions/payments/by-order-code/:orderCode — không tin return URL. */
  async findStatusByOrderCode(orderCode: string): Promise<PaymentOrderStatus | null> {
    const transaction = await this.transactionRepository.findByOrderCode(orderCode);
    if (!transaction) return null;

    const payment = await this.paymentRepository.findById(transaction.paymentId);
    if (!payment) return null;

    if (payment.promotionPurchaseId) {
      const owner = await this.requirePromotionHooks().getOwnership(payment.promotionPurchaseId);
      if (!owner) return null;
      return {
        status: payment.status,
        kind: "PROMOTION_PURCHASE",
        promotionPurchaseId: payment.promotionPurchaseId,
        companyId: owner.companyId,
        promotionPurchaseStatus: owner.status,
      };
    }
    if (!payment.companySubscriptionId) return null;
    return { status: payment.status, kind: "SUBSCRIPTION", companySubscriptionId: payment.companySubscriptionId };
  }

  /**
   * Được gọi từ trang return khi phát hiện gateway báo huỷ qua query param
   * (Momo resultCode=1006 / VNPay vnp_ResponseCode=24) nhưng IPN có thể sẽ
   * không bao giờ gọi tới cho giao dịch bị huỷ trước khi ngân hàng xử lý —
   * tránh Payment/Transaction kẹt PENDING vĩnh viễn. CHỈ chuyển
   * PENDING -> FAILED, không bao giờ ghi đè COMPLETED/FAILED đã có (idempotent,
   * không tin tưởng tuyệt đối query param — xem findStatusByOrderCode ở trên).
   */
  async reportClientCancellation(orderCode: string): Promise<PaymentStatus> {
    const transaction = await this.transactionRepository.findByOrderCode(orderCode);
    if (!transaction) {
      throw new AppError(404, "Order not found");
    }

    const payment = await this.paymentRepository.findById(transaction.paymentId);
    if (!payment) {
      throw new AppError(404, "Order not found");
    }

    if (payment.status !== "PENDING") {
      return payment.status;
    }

    await this.transactionRepository.updateStatus(transaction.id, {
      status: "FAILED",
      rawResponse: JSON.stringify({ clientReported: "USER_CANCELLED" }),
    });
    await this.paymentRepository.updateStatus(payment.id, "FAILED");
    // Mua lẻ: chỉ huỷ đúng lần mua này — KHÔNG gọi cancelPending (hàm đó huỷ gói PENDING
    // của cả công ty, có thể là một lần mua gói khác đang chờ).
    if (payment.promotionPurchaseId) {
      await this.requirePromotionHooks().cancel(payment.promotionPurchaseId);
      return "FAILED";
    }
    const companySubscription = payment.companySubscriptionId
      ? await this.companySubscriptionRepository.findById(payment.companySubscriptionId)
      : null;
    if (companySubscription) {
      await this.companySubscriptionRepository.cancelPending(companySubscription.companyId);
    }
    return "FAILED";
  }

  /** Kích hoạt đích của payment vừa COMPLETED: gói như cũ, hoặc lần mua lẻ (idempotent). */
  private async activateForPayment(paymentId: string): Promise<void> {
    const payment = await this.paymentRepository.findById(paymentId);
    if (payment?.promotionPurchaseId) {
      await this.requirePromotionHooks().activate(payment.promotionPurchaseId);
      return;
    }
    await this.activateSubscriptionForPayment(paymentId);
  }

  private async activateSubscriptionForPayment(paymentId: string): Promise<void> {
    const payment = await this.paymentRepository.findById(paymentId);
    // Payment của lần mua lẻ (không có gói) ⇒ không kích hoạt gói.
    if (!payment?.companySubscriptionId) return;

    const companySubscription = await this.companySubscriptionRepository.findById(payment.companySubscriptionId);
    if (!companySubscription) return;

    const startDate = new Date();
    const endDate = new Date(startDate.getTime() + companySubscription.plan.durationDays * 24 * 60 * 60 * 1000);
    await this.prisma.$transaction(async (tx) => {
      await this.companySubscriptionRepository.cancelActive(companySubscription.companyId, tx);
      await this.companySubscriptionRepository.activate(companySubscription.id, { startDate, endDate }, tx);
    });
  }

  /**
   * AD-16 — nhật ký + thông báo PAYMENT_COMPLETED cho Admin (chỉ trong app, D8).
   * Chạy sau khi Payment đã COMPLETED và gói đã kích hoạt (luồng thanh toán vốn
   * không nằm trong transaction), nên lỗi ở đây chỉ được log: không được làm
   * hỏng phản hồi IPN của một giao dịch đã thành công.
   */
  private async recordCompletedPayment(paymentId: string): Promise<void> {
    try {
      const payment = await this.paymentRepository.findById(paymentId);
      if (payment?.promotionPurchaseId) {
        await this.recordCompletedPurchasePayment(payment);
        return;
      }
      if (!payment?.companySubscriptionId) return;
      const subscription = await this.companySubscriptionRepository.findById(payment.companySubscriptionId);
      if (!subscription) return;
      const company = await this.companyRepository.findById(subscription.companyId);
      const companyName = company?.name ?? "Một công ty";
      const planName = subscription.plan.name;

      await this.prisma.$transaction(async (tx) => {
        await this.auditLogService.record(
          {
            actorId: null,
            actorRole: null,
            action: "PAYMENT_COMPLETED",
            entityType: "Subscription",
            entityId: subscription.id,
            summary: `${companyName} thanh toán gói "${planName}" (${payment.amount.toLocaleString("vi-VN")}đ)`,
            metadata: { paymentId, amount: payment.amount },
          },
          tx,
        );
        const adminIds = await this.userRepository.findAdminIds(tx);
        await this.notificationsService.notifyMany(
          "PAYMENT_COMPLETED",
          adminIds,
          { paymentId, companyId: subscription.companyId, companyName, planName, amount: payment.amount },
          tx,
        );
      });
    } catch (error) {
      this.logger.error("Không ghi được nhật ký/thông báo cho thanh toán thành công", { error, paymentId });
    }
  }

  /** Như nhánh gói, nội dung theo lần mua: "… mua 3 lượt nổi bật (150.000đ)". */
  private async recordCompletedPurchasePayment(payment: Payment): Promise<void> {
    const info = await this.requirePromotionHooks().describe(payment.promotionPurchaseId!);
    if (!info) return;
    await this.prisma.$transaction(async (tx) => {
      await this.auditLogService.record(
        {
          actorId: null,
          actorRole: null,
          action: "PAYMENT_COMPLETED",
          entityType: "Company",
          entityId: info.companyId,
          summary: `${info.companyName} mua ${info.description} (${payment.amount.toLocaleString("vi-VN")}đ)`,
          metadata: { paymentId: payment.id, amount: payment.amount, promotionPurchaseId: payment.promotionPurchaseId },
        },
        tx,
      );
      const adminIds = await this.userRepository.findAdminIds(tx);
      await this.notificationsService.notifyMany(
        "PAYMENT_COMPLETED",
        adminIds,
        {
          paymentId: payment.id,
          companyId: info.companyId,
          companyName: info.companyName,
          purchaseDescription: info.description,
          amount: payment.amount,
        },
        tx,
      );
    });
  }

  private requirePromotionHooks(): PromotionPurchasePaymentHooks {
    if (!this.promotionPurchaseHooks) throw new Error("promotionPurchaseHooks chưa được đăng ký");
    return this.promotionPurchaseHooks;
  }

  private async logCallback(provider: PaymentProvider, raw: RawIpnPayload): Promise<void> {
    const serialized = JSON.stringify(raw.data);
    await this.paymentCallbackLogRepository.create(
      provider === "VNPAY" ? { provider, rawQueryString: serialized } : { provider, rawPayload: serialized },
    );
  }

  private async requirePaymentMethod(provider: PaymentProvider): Promise<PaymentMethod> {
    const paymentMethod = await this.paymentMethodRepository.findByProcessorType(provider);
    if (!paymentMethod) {
      throw new AppError(400, "Selected payment method is not available");
    }
    return paymentMethod;
  }

  private buildOrderCode(provider: PaymentProvider, paymentId: string): string {
    return `${provider}-${paymentId}-${randomBytes(4).toString("hex").toUpperCase()}`;
  }
}
