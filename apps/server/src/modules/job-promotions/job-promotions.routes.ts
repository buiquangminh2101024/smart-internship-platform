import { Router } from "express";
import { asClass, type AwilixContainer } from "awilix";
import { authenticate } from "../../shared/middleware/authenticate";
import { authorize } from "../../shared/middleware/authorize";
import { validate } from "../../shared/middleware/validate";
import { JobPromotionAdminRepository } from "./job-promotion-admin.repository";
import { JobPromotionAdminService } from "./job-promotion-admin.service";
import { JobPromotionRepository } from "./job-promotion.repository";
import { JobPromotionsController } from "./job-promotions.controller";
import {
  adminPromotionStatsQuerySchema,
  applyJobPromotionSchema,
  promotionTypeParamSchema,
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
