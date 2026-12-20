import { Router } from "express";
import { asClass, type AwilixContainer } from "awilix";
import { Role } from "@prisma/client";
import { authenticate } from "../../shared/middleware/authenticate";
import { authorize } from "../../shared/middleware/authorize";
import { validate } from "../../shared/middleware/validate";
import { SkillsController } from "./skills.controller";
import { SkillsService } from "./skills.service";
import { SkillsRepository } from "./skills.repository";
import { SkillAliasRepository } from "./skill-alias.repository";
import { SkillEmbeddingService } from "./skill-embedding.service";
import { SkillDedupeService } from "./skill-dedupe.service";
import {
  adminSkillListQuerySchema,
  bulkMergeSkillsSchema,
  bulkSkillIdsSchema,
  mergeSkillSchema,
  suggestSkillSchema,
} from "./skills.dto";

// Không có module `admin` riêng — hành động chỉ-Admin nằm trong module sở hữu
// resource (giống companies.routes.ts, xem PROJECT_STRUCTURE.md §5).
export function skillsRouter(container: AwilixContainer): Router {
  container.register({
    skillAliasRepository: asClass(SkillAliasRepository).singleton(),
    skillsRepository: asClass(SkillsRepository).singleton(),
    // singleton quan trọng với embedding service: model chỉ được load một lần
    // cho cả process, không phải mỗi request.
    skillEmbeddingService: asClass(SkillEmbeddingService).singleton(),
    skillDedupeService: asClass(SkillDedupeService).singleton(),
    skillsService: asClass(SkillsService).singleton(),
    skillsController: asClass(SkillsController).singleton(),
  });

  const router = Router();
  const resolveController = () => container.resolve<SkillsController>("skillsController");
  // Cả Candidate lẫn Employer dùng chung endpoint này (quyết định 2 trong PLAN).
  const userOnly = [authenticate(container), authorize(Role.CANDIDATE, Role.EMPLOYER)];
  const adminOnly = [authenticate(container), authorize(Role.ADMIN)];

  router.post("/skills/suggest", ...userOnly, validate(suggestSkillSchema), (req, res, next) => {
    void resolveController().suggest(req, res, next);
  });

  router.get("/admin/skills", ...adminOnly, validate(adminSkillListQuerySchema, "query"), (req, res, next) => {
    void resolveController().list(req, res, next);
  });
  // Hàng loạt (docs/06-backend/admin-skill-bulk/PLAN.md). Khai báo trước các route
  // `/admin/skills/:id/...` cho dễ đọc; đường dẫn khác số đoạn nên không đè nhau.
  router.post("/admin/skills/bulk-approve", ...adminOnly, validate(bulkSkillIdsSchema), (req, res, next) => {
    void resolveController().bulkApprove(req, res, next);
  });
  router.post("/admin/skills/bulk-reject", ...adminOnly, validate(bulkSkillIdsSchema), (req, res, next) => {
    void resolveController().bulkReject(req, res, next);
  });
  router.post("/admin/skills/bulk-merge", ...adminOnly, validate(bulkMergeSkillsSchema), (req, res, next) => {
    void resolveController().bulkMerge(req, res, next);
  });
  router.post("/admin/skills/:id/approve", ...adminOnly, (req, res, next) => {
    void resolveController().approve(req, res, next);
  });
  router.post("/admin/skills/:id/reject", ...adminOnly, (req, res, next) => {
    void resolveController().reject(req, res, next);
  });
  router.post("/admin/skills/:id/merge", ...adminOnly, validate(mergeSkillSchema), (req, res, next) => {
    void resolveController().merge(req, res, next);
  });

  return router;
}
