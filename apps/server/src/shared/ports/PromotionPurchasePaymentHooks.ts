import type { JobPromotionPurchaseStatus } from "@prisma/client";

/**
 * AD-30 đợt 2 — cách `payments` báo kết quả thanh toán của một lần mua lẻ cho
 * `job-promotions` mà không import module đó (`job-promotions` cần `PaymentsService`
 * để tạo checkout ⇒ import ngược sẽ thành vòng DI). Đăng ký bằng `asValue` trong
 * `jobPromotionsRouter`, mỗi hàm resolve service lúc gọi (giống `matchScoreTrigger`).
 */
export interface PromotionPurchasePaymentHooks {
  /** Payment COMPLETED ⇒ lần mua PENDING → ACTIVE (idempotent). */
  activate(purchaseId: string): Promise<void>;
  /** Người mua huỷ ở cổng ⇒ lần mua PENDING → CANCELLED (idempotent). */
  cancel(purchaseId: string): Promise<void>;
  /** Chủ sở hữu và trạng thái — cho trang return kiểm quyền. null = không có. */
  getOwnership(purchaseId: string): Promise<{ companyId: string; status: JobPromotionPurchaseStatus } | null>;
  /** Mô tả cho nhật ký / thông báo Admin, vd. "3 lượt nổi bật". */
  describe(purchaseId: string): Promise<{ companyId: string; companyName: string; description: string } | null>;
}
