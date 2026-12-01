import type { RunNowLastResult, RunNowOverview, RunNowStartResponse, RunNowTask } from "@sip/shared-types";
import { AppError } from "../../shared/errors/AppError";
import type { Logger } from "../../shared/logger";
import type { AuditLogService } from "../audit-log/audit-log.service";
import type { RunNowRepository, RunNowStore } from "./run-now.store";
import { RUN_NOW_TASK_ORDER, type RunNowOutcome, type RunNowTasks } from "./run-now.tasks";

export interface RunNowSettings {
  enabled: boolean;
  cooldownSeconds: number;
}

export const RUN_NOW_RUNNING = "RUN_NOW_RUNNING";
export const RUN_NOW_COOLDOWN = "RUN_NOW_COOLDOWN";
export const RUN_NOW_BLOCKED = "RUN_NOW_BLOCKED";

/**
 * Nút "Chạy ngay" (AD-34). `start` làm lần lượt: kiểm công tắc → kiểm "đang chạy" → giữ thời
 * gian chờ (Redis) → chạy nền rồi trả ngay. Lượt chạy xong thì ghi audit và lưu kết quả.
 *
 * Audit chỉ ghi khi lượt thật sự chạy (D5), kể cả khi lượt lỗi. Không ghi khi bị chặn bởi
 * công tắc, thời gian chờ, đang chạy, hay khi hàm cron báo lượt khác đang chạy (`SKIPPED`,
 * lúc đó nhả luôn thời gian chờ để bấm lại được ngay).
 */
export class RunNowService {
  private readonly tasks: RunNowTasks;
  private readonly store: RunNowStore;
  private readonly repository: RunNowRepository;
  private readonly auditLogService: AuditLogService;
  private readonly settings: RunNowSettings;
  private readonly logger: Logger;
  /** Cờ "đang chạy" theo lượt, trong process (server chạy một process, AD-34 hệ quả). */
  private readonly running = new Map<RunNowTask, Promise<void>>();

  constructor({
    runNowTasks,
    runNowStore,
    runNowRepository,
    auditLogService,
    runNowSettings,
    logger,
  }: {
    runNowTasks: RunNowTasks;
    runNowStore: RunNowStore;
    runNowRepository: RunNowRepository;
    auditLogService: AuditLogService;
    runNowSettings: RunNowSettings;
    logger: Logger;
  }) {
    this.tasks = runNowTasks;
    this.store = runNowStore;
    this.repository = runNowRepository;
    this.auditLogService = auditLogService;
    this.settings = runNowSettings;
    this.logger = logger;
  }

  get enabled(): boolean {
    return this.settings.enabled;
  }

  async getOverview(): Promise<RunNowOverview> {
    this.ensureEnabled();
    const [tasks, companies] = await Promise.all([
      Promise.all(
        RUN_NOW_TASK_ORDER.map(async (task) => {
          const def = this.tasks[task];
          const [cooldownSeconds, lastResult] = await Promise.all([
            this.store.cooldownRemaining(task),
            this.store.getLastResult(task),
          ]);
          return {
            task,
            label: def.label,
            schedule: def.schedule,
            needsCompany: def.needsCompany,
            running: this.running.has(task),
            cooldownSeconds,
            disabledReason: def.disabledReason(),
            lastResult,
          };
        }),
      ),
      this.repository.listCompaniesWithPublishedJobs(),
    ]);
    return { tasks, companies };
  }

  async start(task: RunNowTask, adminId: string, input: { companyId?: string | undefined } = {}): Promise<RunNowStartResponse> {
    this.ensureEnabled();
    const def = this.tasks[task];

    const reason = def.disabledReason();
    if (reason) throw new AppError(403, reason, RUN_NOW_BLOCKED);

    let companyId: string | undefined;
    let companyName: string | null = null;
    if (def.needsCompany) {
      if (!input.companyId) throw new AppError(400, "Chọn công ty trước khi chạy lượt này");
      companyName = await this.repository.findCompanyName(input.companyId);
      if (!companyName) throw new AppError(404, "Không tìm thấy công ty");
      companyId = input.companyId;
    }

    if (this.running.has(task)) throw new AppError(409, "Lượt này đang chạy", RUN_NOW_RUNNING);
    if (!(await this.store.tryStartCooldown(task, this.settings.cooldownSeconds))) {
      const retryAfterSeconds = await this.store.cooldownRemaining(task);
      throw new AppError(429, `Chờ ${retryAfterSeconds} giây rồi bấm lại`, RUN_NOW_COOLDOWN, { retryAfterSeconds });
    }
    // Lần kiểm cờ và lần đặt cờ nằm cùng một tick sau `await` cuối ⇒ hai request không lọt cùng lúc
    // (request thứ hai đã bị thời gian chờ chặn; khi cooldown = 0 thì kiểm lại ở đây).
    if (this.running.has(task)) throw new AppError(409, "Lượt này đang chạy", RUN_NOW_RUNNING);

    const startedAt = new Date();
    const execution = this.execute(task, adminId, { companyId, companyName }, startedAt)
      .catch((error: unknown) => {
        // Chạy nền: lỗi ngoài lượt (ghi audit, Redis) không được thành unhandled rejection.
        this.logger.error("Run now: finishing a run failed", {
          task,
          error: error instanceof Error ? error.message : String(error),
        });
      })
      .finally(() => {
        this.running.delete(task);
      });
    this.running.set(task, execution);
    return { task, startedAt: startedAt.toISOString() };
  }

  /** Cho test: chờ lượt đang chạy nền của một lượt xong. */
  async waitFor(task: RunNowTask): Promise<void> {
    await this.running.get(task);
  }

  private async execute(
    task: RunNowTask,
    adminId: string,
    scope: { companyId: string | undefined; companyName: string | null },
    startedAt: Date,
  ): Promise<void> {
    const def = this.tasks[task];
    let outcome: RunNowLastResult["outcome"];
    let summary: string;
    try {
      const result: RunNowOutcome = await def.run({ companyId: scope.companyId });
      outcome = result.status;
      summary = result.summary;
    } catch (error) {
      this.logger.error("Run now task failed", {
        task,
        error: error instanceof Error ? error.message : String(error),
      });
      outcome = "FAILED";
      summary = "Lượt chạy bị lỗi, xem log server.";
    }
    const durationMs = Date.now() - startedAt.getTime();

    if (outcome === "SKIPPED") {
      await this.store.clearCooldown(task).catch(() => undefined);
    } else {
      const target = scope.companyName ? ` cho ${scope.companyName}` : "";
      await this.auditLogService.record({
        actorId: adminId,
        actorRole: "ADMIN",
        action: "AUTOMATION_RUN_NOW",
        entityType: "Automation",
        entityId: task,
        summary: `Chạy ngay "${def.label}"${target}: ${summary}`,
        metadata: {
          ...(scope.companyId ? { companyId: scope.companyId } : {}),
          result: summary,
          durationMs,
          ok: outcome === "DONE",
        },
      });
    }

    await this.store
      .saveLastResult(task, {
        outcome,
        summary,
        finishedAt: new Date().toISOString(),
        durationMs,
        companyName: scope.companyName,
      })
      .catch((error: unknown) => {
        this.logger.warn("Run now: last result not saved", {
          task,
          error: error instanceof Error ? error.message : String(error),
        });
      });
  }

  private ensureEnabled(): void {
    if (!this.settings.enabled) throw new AppError(404, "Not found");
  }
}
