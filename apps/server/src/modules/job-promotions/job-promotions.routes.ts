import { Router } from "express";
import { asClass, asValue, type AwilixContainer } from "awilix";
import type { PromotionPurchasePaymentHooks } from "../../shared/ports/PromotionPurchasePaymentHooks";
import { authenticate } from "../../shared/middleware/authenticate";
import { authorize } from "../../shared/middleware/authorize";
import { validate } from "../../shared/middleware/validate";
import { JobPromotionAdminRepository } from "./job-promotion-admin.repository";
import { JobPromotionAdminService } from "./job-promotion-admin.service";
import { JobPromotionPurchaseRepository } from "./job-promotion-purchase.repository";
import { JobPromotionPurchaseService } from "./job-promotion-purchase.service";
import { JobPromotionRepository } from "./job-promotion.repository";
import { JobPromotionsController } from "./job-promotions.controller";
import {
  adminPromotionStatsQuerySchema,
  applyJobPromotionSchema,
  promotionCheckoutSchema,
  promotionTypeParamSchema,
  purchaseHistoryQuerySchema,
  updateJobPromotionProductSchema,
} from "./job-promotions.dto";
import { JobPromotionsService } from "./job-promotions.service";

// AD-30 — tăng hiển thị tin (đợt 1 + giá lẻ / số liệu Admin của đợt 2). Khối nổi bật công khai và bộ lọc tuyển gấp nằm ở
// module job-posts (chỉ đọc cột của job_posts), không ở đây.
export function jobPromotionsRouter(container: AwilixContainer): Router {
  container.register({
    jobPromotionRepository: asClass(JobPromotionRepository).singleton(),
    jobPromotionsService: asClass(JobPromotionsService).singleton(),
    jobPromotionAdminRepository: asClass(JobPromotionAdminRepository).singleton(),
    jobPromotionAdminService: asClass(JobPromotionAdminService).singleton(),
    jobPromotionPurchaseRepository: asClass(JobPromotionPurchaseRepository).singleton(),
    jobPromotionPurchaseService: asClass(JobPromotionPurchaseService).singleton(),
    // PaymentsService báo kết quả thanh toán mua lẻ qua đây; resolve service lúc gọi để
    // không thành vòng DI (jobPromotionPurchaseService cần paymentsService).
    promotionPurchaseHooks: asValue<PromotionPurchasePaymentHooks>({
      activate: (id) => container.resolve<JobPromotionPurchaseService>("jobPromotionPurchaseService").activate(id),
      cancel: (id) => container.resolve<JobPromotionPurchaseService>("jobPromotionPurchaseService").cancel(id),
      getOwnership: (id) => container.resolve<JobPromotionPurchaseService>("jobPromotionPurchaseService").getOwnership(id),
      describe: (id) => container.resolve<JobPromotionPurchaseService>("jobPromotionPurchaseService").describe(id),
    }),
    jobPromotionsController: asClass(JobPromotionsController).singleton(),
  });

  const router = Router();
  const resolveController = () => container.resolve<JobPromotionsController>("jobPromotionsController");
  // Mọi thành viên công ty dùng được lượt (Q3) ⇒ chỉ cần vai trò EMPLOYER.
  const employerGuard = [authenticate(container), authorize("EMPLOYER")];
  const adminGuard = [authenticate(container), authorize("ADMIN")];

  router.get("/employers/company/promotions/balance", ...employerGuard, (req, res, next) => {
    void resolveController().balance(req, res, next);
  });
  router.get("/employer/job-posts/:id/promotions", ...employerGuard, (req, res, next) => {
    void resolveController().listForJobPost(req, res, next);
  });
  router.post("/employer/job-posts/:id/promotions", ...employerGuard, validate(applyJobPromotionSchema), (req, res, next) => {
    void resolveController().apply(req, res, next);
  });

  // Đợt 2 — mua lẻ. isCompanyAdmin kiểm trong service (Q3, giống mua gói).
  router.post("/employer/promotion-purchases", ...employerGuard, validate(promotionCheckoutSchema), (req, res, next) => {
    void resolveController().checkoutPurchase(req, res, next);
  });
  router.get(
    "/employer/promotion-purchases",
    ...employerGuard,
    validate(purchaseHistoryQuerySchema, "query"),
    (req, res, next) => {
      void resolveController().listPurchases(req, res, next);
    },
  );

  // Đợt 2 — giá lẻ (nhà tuyển dụng xem để mua, Admin xem để sửa) và số liệu tổng.
  router.get("/job-promotion-products", authenticate(container), authorize("EMPLOYER", "ADMIN"), (req, res, next) => {
    void resolveController().listProducts(req, res, next);
  });
  router.patch(
    "/admin/job-promotion-products/:type",
    ...adminGuard,
    validate(promotionTypeParamSchema, "params"),
    validate(updateJobPromotionProductSchema),
    (req, res, next) => {
      void resolveController().updateProduct(req, res, next);
    },
  );
  router.get("/admin/job-promotions/stats", ...adminGuard, validate(adminPromotionStatsQuerySchema, "query"), (req, res, next) => {
    void resolveController().adminStats(req, res, next);
  });

  return router;
}
