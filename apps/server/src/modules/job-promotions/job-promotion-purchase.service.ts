import type { JobPromotionType } from "@prisma/client";
import type {
  CheckoutResponse,
  JobPromotionPurchaseDto,
  PaginatedResponse,
  PromotionCheckoutRequest,
} from "@sip/shared-types";
import { AppError } from "../../shared/errors/AppError";
import type { Logger } from "../../shared/logger";
import type { PromotionPurchasePaymentHooks } from "../../shared/ports/PromotionPurchasePaymentHooks";
import type { EmployerRepository } from "../employers/employer.repository";
import type { PaymentsService } from "../payments/payments.service";
import type { CompanySubscriptionRepository } from "../subscriptions/company-subscription.repository";
import type { JobPromotionAdminRepository } from "./job-promotion-admin.repository";
import type { JobPromotionPurchaseRepository, PurchaseWithDetails } from "./job-promotion-purchase.repository";

const TYPE_LABEL: Record<JobPromotionType, string> = {
  FEATURED: "nổi bật",
  URGENT: "tuyển gấp",
  REFRESH: "làm mới",
};

export function describePurchase(type: JobPromotionType, quantity: number): string {
  return `${quantity} lượt ${TYPE_LABEL[type]}`;
}

// Gói bị huỷ khi mua gói mới (Q4) vẫn giữ endDate ⇒ phải xét cả trạng thái, không chỉ ngày.
function subscriptionState(
  subscription: { status: string; endDate: Date },
  now: Date,
): JobPromotionPurchaseDto["subscriptionState"] {
  if (subscription.endDate.getTime() <= now.getTime()) return "EXPIRED";
  return subscription.status === "ACTIVE" ? "ACTIVE" : "REPLACED";
}

export function toJobPromotionPurchaseDto(purchase: PurchaseWithDetails, now: Date = new Date()): JobPromotionPurchaseDto {
  return {
    id: purchase.id,
    type: purchase.type,
    quantity: purchase.quantity,
    used: purchase._count.promotions,
    unitPrice: purchase.unitPrice,
    durationDays: purchase.durationDays,
    amount: purchase.amount,
    status: purchase.status,
    subscriptionEndsAt: purchase.companySubscription.endDate.toISOString(),
    subscriptionState: subscriptionState(purchase.companySubscription, now),
    employerEmail: purchase.employer.user.email,
    activatedAt: purchase.activatedAt?.toISOString() ?? null,
    createdAt: purchase.createdAt.toISOString(),
  };
}

/**
 * AD-30 đợt 2 — mua lẻ lượt tăng hiển thị (bước 2.2). Chỉ quản trị viên công ty mua
 * (Q3), phải có gói ACTIVE; lượt gắn với gói đó và hết hạn cùng gói. Thanh toán đi qua
 * `PaymentsService.createCheckout` như mua gói; kết quả về qua `PromotionPurchasePaymentHooks`.
 */
export class JobPromotionPurchaseService implements PromotionPurchasePaymentHooks {
  private readonly jobPromotionPurchaseRepository: JobPromotionPurchaseRepository;
  private readonly jobPromotionAdminRepository: JobPromotionAdminRepository;
  private readonly companySubscriptionRepository: CompanySubscriptionRepository;
  private readonly employerRepository: EmployerRepository;
  private readonly paymentsService: PaymentsService;
  private readonly logger: Logger;

  constructor(deps: {
    jobPromotionPurchaseRepository: JobPromotionPurchaseRepository;
    jobPromotionAdminRepository: JobPromotionAdminRepository;
    companySubscriptionRepository: CompanySubscriptionRepository;
    employerRepository: EmployerRepository;
    paymentsService: PaymentsService;
    logger: Logger;
  }) {
    this.jobPromotionPurchaseRepository = deps.jobPromotionPurchaseRepository;
    this.jobPromotionAdminRepository = deps.jobPromotionAdminRepository;
    this.companySubscriptionRepository = deps.companySubscriptionRepository;
    this.employerRepository = deps.employerRepository;
    this.paymentsService = deps.paymentsService;
    this.logger = deps.logger;
  }

  async checkout(userId: string, dto: PromotionCheckoutRequest, clientIp: string): Promise<CheckoutResponse> {
    const employer = await this.employerRepository.findByUserId(userId);
    if (!employer) throw new AppError(404, "Employer profile not found");
    if (!employer.isCompanyAdmin) throw new AppError(403, "Chỉ quản trị viên công ty được mua thêm lượt.");

    const subscription = await this.companySubscriptionRepository.findActiveByCompany(employer.companyId);
    if (!subscription) {
      throw new AppError(409, "Cần có gói dịch vụ đang dùng mới mua thêm lượt được.", "NO_ACTIVE_SUBSCRIPTION");
    }
    const product = await this.jobPromotionAdminRepository.findProduct(dto.type);
    if (!product || !product.isActive) {
      throw new AppError(409, "Loại lượt này hiện không bán lẻ.", "PRODUCT_NOT_AVAILABLE");
    }

    const purchase = await this.jobPromotionPurchaseRepository.create({
      companyId: employer.companyId,
      companySubscriptionId: subscription.id,
      employerId: employer.id,
      type: dto.type,
      quantity: dto.quantity,
      unitPrice: product.unitPrice,
      durationDays: product.type === "REFRESH" ? null : product.durationDays,
      amount: dto.quantity * product.unitPrice,
    });

    // ASCII thuần — chữ ký VNPay yêu cầu US-ASCII (giống checkout gói).
    return this.paymentsService.createCheckout({
      provider: dto.provider,
      promotionPurchaseId: purchase.id,
      amount: purchase.amount,
      orderInfo: `Thanh toan luot tang hien thi ${purchase.id}`,
      clientIp,
    });
  }

  async listPurchases(userId: string, cursor: string | undefined): Promise<PaginatedResponse<JobPromotionPurchaseDto>> {
    const employer = await this.employerRepository.findByUserId(userId);
    if (!employer) throw new AppError(404, "Employer profile not found");
    const { items, hasMore, nextCursor } = await this.jobPromotionPurchaseRepository.listByCompany(employer.companyId, cursor);
    return { items: items.map((item) => toJobPromotionPurchaseDto(item)), hasMore, ...(nextCursor ? { nextCursor } : {}) };
  }

  // ─── PromotionPurchasePaymentHooks (gọi từ PaymentsService) ────────────────

  async activate(purchaseId: string): Promise<void> {
    const changed = await this.jobPromotionPurchaseRepository.transitionFromPending(purchaseId, "ACTIVE", new Date());
    if (!changed) return;
    const purchase = await this.jobPromotionPurchaseRepository.findWithContext(purchaseId);
    // Q4 — gói của lần mua đã bị thay (đổi gói lúc đang thanh toán): vẫn ACTIVE nhưng lượt
    // hết cùng gói cũ, không tự hoàn tiền.
    if (purchase && (purchase.companySubscription.status !== "ACTIVE" || purchase.companySubscription.endDate <= new Date())) {
      this.logger.warn("Lần mua lẻ được xác nhận sau khi gói đã đổi — lượt không dùng được", {
        purchaseId,
        companySubscriptionId: purchase.companySubscriptionId,
        subscriptionStatus: purchase.companySubscription.status,
      });
    }
    this.logger.info("Kích hoạt lần mua lẻ lượt tăng hiển thị", { purchaseId });
  }

  async cancel(purchaseId: string): Promise<void> {
    await this.jobPromotionPurchaseRepository.transitionFromPending(purchaseId, "CANCELLED", null);
  }

  async getOwnership(purchaseId: string) {
    const purchase = await this.jobPromotionPurchaseRepository.findById(purchaseId);
    return purchase ? { companyId: purchase.companyId, status: purchase.status } : null;
  }

  async describe(purchaseId: string) {
    const purchase = await this.jobPromotionPurchaseRepository.findWithContext(purchaseId);
    if (!purchase) return null;
    return {
      companyId: purchase.companyId,
      companyName: purchase.company.name,
      description: describePurchase(purchase.type, purchase.quantity),
    };
  }
}
