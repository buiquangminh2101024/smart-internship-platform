import { Router } from "express";
import { asClass, type AwilixContainer } from "awilix";
import { authenticate } from "../../shared/middleware/authenticate";
import { authorize } from "../../shared/middleware/authorize";
import { validate } from "../../shared/middleware/validate";
import { JobPromotionRepository } from "./job-promotion.repository";
import { JobPromotionsController } from "./job-promotions.controller";
import { applyJobPromotionSchema } from "./job-promotions.dto";
import { JobPromotionsService } from "./job-promotions.service";

// AD-30 — tăng hiển thị tin (đợt 1). Khối nổi bật công khai và bộ lọc tuyển gấp nằm ở
// module job-posts (chỉ đọc cột của job_posts), không ở đây.
export function jobPromotionsRouter(container: AwilixContainer): Router {
  container.register({
    jobPromotionRepository: asClass(JobPromotionRepository).singleton(),
    jobPromotionsService: asClass(JobPromotionsService).singleton(),
    jobPromotionsController: asClass(JobPromotionsController).singleton(),
  });

  const router = Router();
  const resolveController = () => container.resolve<JobPromotionsController>("jobPromotionsController");
  // Mọi thành viên công ty dùng được lượt (Q3) ⇒ chỉ cần vai trò EMPLOYER.
  const employerGuard = [authenticate(container), authorize("EMPLOYER")];

  router.get("/employers/company/promotions/balance", ...employerGuard, (req, res, next) => {
    void resolveController().balance(req, res, next);
  });
  router.get("/employer/job-posts/:id/promotions", ...employerGuard, (req, res, next) => {
    void resolveController().listForJobPost(req, res, next);
  });
  router.post("/employer/job-posts/:id/promotions", ...employerGuard, validate(applyJobPromotionSchema), (req, res, next) => {
    void resolveController().apply(req, res, next);
  });

  return router;
}
