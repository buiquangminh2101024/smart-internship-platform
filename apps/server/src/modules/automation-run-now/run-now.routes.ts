import { Router, type RequestHandler } from "express";
import { asClass, asFunction, type AwilixContainer } from "awilix";
import { z } from "zod";
import type { ApiResponse, RunNowOverview, RunNowStartResponse, RunNowTask } from "@sip/shared-types";
import type { config as appConfig } from "../../shared/config/env";
import { AppError } from "../../shared/errors/AppError";
import type { Logger } from "../../shared/logger";
import { authenticate } from "../../shared/middleware/authenticate";
import { authorize } from "../../shared/middleware/authorize";
import { validate } from "../../shared/middleware/validate";
import { RunNowService, type RunNowSettings } from "./run-now.service";
import { RunNowRepository, RunNowStore } from "./run-now.store";
import { buildRunNowTasks, RUN_NOW_TASK_ORDER } from "./run-now.tasks";

const taskParamsSchema = z.object({
  task: z.enum(RUN_NOW_TASK_ORDER as [RunNowTask, ...RunNowTask[]], { message: "Lượt không hợp lệ" }),
});

// Gửi không kèm body (express.json để `req.body` undefined) ⇒ coi như `{}`.
const startBodySchema = z.preprocess(
  (value) => value ?? {},
  z.object({ companyId: z.string().trim().min(1).max(64).optional() }),
);

/**
 * Nút "Chạy ngay" cho các lượt tự động (AD-34, chỉ bật ở môi trường demo). Chỉ Admin.
 * - `GET /admin/automation/run-now`: trạng thái từng lượt và kết quả lần bấm gần nhất.
 * - `POST /admin/automation/run-now/:task`: 202 khi lượt bắt đầu chạy nền; 409 đang chạy;
 *   429 còn thời gian chờ; 403 lượt bị chặn ở môi trường này.
 * Công tắc `DEMO_RUN_NOW_ENABLED` tắt ⇒ cả hai trả 404, trước cả bước đăng nhập.
 *
 * Gọi sau các module có hàm cron (resolve lúc bấm, không lúc đăng ký).
 */
export function automationRunNowRouter(container: AwilixContainer): Router {
  container.register({
    runNowStore: asClass(RunNowStore).singleton(),
    runNowRepository: asClass(RunNowRepository).singleton(),
    runNowSettings: asFunction(
      ({ config }: { config: typeof appConfig }): RunNowSettings => ({
        enabled: config.DEMO_RUN_NOW_ENABLED,
        cooldownSeconds: config.DEMO_RUN_NOW_COOLDOWN_SECONDS,
      }),
    ).singleton(),
    runNowTasks: asFunction(({ config, logger }: { config: typeof appConfig; logger: Logger }) =>
      buildRunNowTasks(<T>(name: string) => container.resolve<T>(name), {
        emailSendingSkipped: config.DEV_SKIP_EMAIL_SENDING,
        logger,
      }),
    ).singleton(),
    // Singleton bắt buộc: cờ "đang chạy" phải dùng chung cho mọi request.
    runNowService: asClass(RunNowService).singleton(),
  });

  const service = () => container.resolve<RunNowService>("runNowService");
  const ensureEnabled: RequestHandler = (_req, _res, next) => {
    next(service().enabled ? undefined : new AppError(404, "Not found"));
  };

  const router = Router();
  router.get(
    "/admin/automation/run-now",
    ensureEnabled,
    authenticate(container),
    authorize("ADMIN"),
    async (_req, res, next) => {
      try {
        const body: ApiResponse<RunNowOverview> = { success: true, data: await service().getOverview() };
        res.json(body);
      } catch (error) {
        next(error);
      }
    },
  );
  router.post(
    "/admin/automation/run-now/:task",
    ensureEnabled,
    authenticate(container),
    authorize("ADMIN"),
    validate(taskParamsSchema, "params"),
    validate(startBodySchema),
    async (req, res, next) => {
      try {
        const { task } = req.params as { task: RunNowTask };
        const { companyId } = req.body as { companyId?: string };
        const data = await service().start(task, req.user!.id, { companyId });
        const body: ApiResponse<RunNowStartResponse> = { success: true, data };
        res.status(202).json(body);
      } catch (error) {
        next(error);
      }
    },
  );
  return router;
}
