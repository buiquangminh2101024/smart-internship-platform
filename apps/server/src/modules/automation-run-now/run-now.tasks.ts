import type { RunNowTask } from "@sip/shared-types";
import type { Logger } from "../../shared/logger";
import type { ApplicationAutomationService } from "../application-automation/application-automation.service";
import { runAutoOutreachCycle } from "../candidate-outreach/auto-outreach.job";
import type { AutoOutreachRepository } from "../candidate-outreach/auto-outreach.repository";
import type { AutoOutreachRunStore } from "../candidate-outreach/auto-outreach-run-store";
import type { AutoOutreachService } from "../candidate-outreach/auto-outreach.service";
import { runCandidateOutreachExpirySweep } from "../candidate-outreach/candidate-outreach-expiry.job";
import type { CandidateOutreachRepository } from "../candidate-outreach/candidate-outreach.repository";
import type { JobAlertService } from "../job-alerts/job-alert.service";
import type { LiveRescoreService } from "../live-rescore/live-rescore.service";
import { runMatchScoreNightly } from "../match-scores/match-score.job";
import type { MatchScoreRunStore } from "../match-scores/match-score-run-store";
import type { MatchScoreRepository } from "../match-scores/match-score.repository";
import type { MatchScoreService, RescoreAllResult } from "../match-scores/match-score.service";
import { MATCH_SCORE_NIGHTLY_BUDGET_MS } from "../match-scores/match-scores.config";

/*
 * Bảng lượt của nút "Chạy ngay" (AD-34). Mỗi dòng gọi **đúng hàm** mà cron gọi, trong process
 * server, nên dùng chung cờ / khoá chống chạy chồng với cron và đẩy realtime như cron thật.
 * Không sửa hàm cron nào. Thêm lượt mới: thêm một dòng ở đây và một giá trị ở `RunNowTask`.
 */

/** `SKIPPED`: hàm cron trả "lượt khác đang chạy" ⇒ lần bấm coi như không chạy. */
export type RunNowOutcome = { status: "DONE" | "SKIPPED"; summary: string };

export interface RunNowTaskDef {
  label: string;
  /** Lịch cron tương ứng, hiện cạnh nút. */
  schedule: string;
  needsCompany: boolean;
  /** Lý do không bấm được; null khi bấm được. */
  disabledReason: () => string | null;
  run: (input: { companyId?: string | undefined }) => Promise<RunNowOutcome>;
}

export type RunNowTasks = Record<RunNowTask, RunNowTaskDef>;

/** Thứ tự hiện trên giao diện. */
export const RUN_NOW_TASK_ORDER: readonly RunNowTask[] = [
  "AUTO_OUTREACH",
  "LIVE_RESCORE",
  "APPLICATION_DAILY",
  "STALE_REMINDER",
  "JOB_ALERTS",
  "MATCH_SCORE_ALL",
  "MATCH_SCORE_COMPANY",
  "OUTREACH_EXPIRY",
];

const SKIPPED_BY_CRON = "Lượt do hệ thống đang chạy, lần bấm này không chạy.";

const done = (summary: string): RunNowOutcome => ({ status: "DONE", summary });
const skipped = (summary: string = SKIPPED_BY_CRON): RunNowOutcome => ({ status: "SKIPPED", summary });
const n = (value: number): string => value.toLocaleString("vi-VN");

/** Resolve lúc bấm (giống `automationStatusRouter`): không phụ thuộc thứ tự đăng ký module. */
export type Resolve = <T>(name: string) => T;

export function summarizeRescore(result: RescoreAllResult): RunNowOutcome {
  if (result.status === "LOCKED") return skipped("Đang có lượt chấm lại bảng điểm khác, lần bấm này không chạy.");
  if (result.jobsTotal === 0) return done("Không có tin đang hiển thị nào cần chấm.");
  const parts = [`Đã chấm ${n(result.jobsScored)}/${n(result.jobsTotal)} tin`];
  if (result.jobsDeferred > 0) parts.push(`${n(result.jobsDeferred)} tin để lượt sau`);
  if (result.jobsFailed > 0) parts.push(`lỗi ${n(result.jobsFailed)} tin`);
  return done(`${parts.join(", ")}.`);
}

export function buildRunNowTasks(
  resolve: Resolve,
  { emailSendingSkipped, logger }: { emailSendingSkipped: boolean; logger: Logger },
): RunNowTasks {
  const always = () => null;

  return {
    AUTO_OUTREACH: {
      label: "Tự mời ứng viên",
      schedule: "mỗi 15 phút",
      needsCompany: false,
      disabledReason: always,
      run: async () => {
        const result = await runAutoOutreachCycle({
          autoOutreachRepository: resolve<AutoOutreachRepository>("autoOutreachRepository"),
          autoOutreachRunStore: resolve<AutoOutreachRunStore>("autoOutreachRunStore"),
          autoOutreachService: resolve<AutoOutreachService>("autoOutreachService"),
          logger,
        });
        if (result.companies === 0) return done("Không có công ty nào đang bật tự mời.");
        const deferred = result.deferred > 0 ? `, ${n(result.deferred)} công ty để lượt sau` : "";
        return done(`Đã gửi ${n(result.sent)} lời mời, xét ${n(result.processed)}/${n(result.companies)} công ty${deferred}.`);
      },
    },
    LIVE_RESCORE: {
      label: "Chấm lại ứng viên đã sửa hồ sơ",
      schedule: "mỗi 15 phút",
      needsCompany: false,
      disabledReason: always,
      run: async () => {
        const result = await resolve<LiveRescoreService>("liveRescoreService").drain("cron");
        if (result.status === "BUSY") return skipped("Đang có lượt chấm lại khác, lượt đó sẽ chạy thêm một lần khi xong.");
        if (result.status === "FAILED") throw new Error("Không đọc được danh sách ứng viên chờ chấm lại");
        if (result.candidates === 0) return done("Không có ứng viên nào chờ chấm lại.");
        const remaining = result.remaining > 0 ? `, còn ${n(result.remaining)} người cho lượt sau` : "";
        return done(`Đã chấm lại ${n(result.candidates)} ứng viên${remaining}.`);
      },
    },
    APPLICATION_DAILY: {
      label: "Tự chuyển Đang xem xét, tự đóng hồ sơ",
      schedule: "8h30 hằng ngày",
      needsCompany: false,
      disabledReason: always,
      run: async () => {
        const result = await resolve<ApplicationAutomationService>("applicationAutomationService").runDaily();
        if (result.status === "LOCKED") return skipped();
        return done(`Đã chuyển ${n(result.review.changed)} hồ sơ sang Đang xem xét, đóng ${n(result.close.changed)} hồ sơ.`);
      },
    },
    STALE_REMINDER: {
      label: "Nhắc hồ sơ chờ lâu",
      schedule: "8h thứ Hai",
      needsCompany: false,
      disabledReason: always,
      run: async () => {
        const result = await resolve<ApplicationAutomationService>("applicationAutomationService").runWeeklyReminder();
        if (result.status === "LOCKED") return skipped();
        const duplicates = result.duplicates > 0 ? ` (${n(result.duplicates)} đã nhắc trong tuần này)` : "";
        return done(`Đã gửi ${n(result.created)} thông báo nhắc cho ${n(result.companies)} công ty${duplicates}.`);
      },
    },
    JOB_ALERTS: {
      label: "Email gộp việc phù hợp, nhắc thêm kỹ năng",
      schedule: "8h hằng ngày",
      needsCompany: false,
      // Q4: chỉ chạy khi môi trường chặn email, để bấm thử không gửi email thật.
      disabledReason: () => (emailSendingSkipped ? null : "Môi trường này đang gửi email thật"),
      run: async () => {
        const result = await resolve<JobAlertService>("jobAlertService").runDaily();
        if (result.status === "LOCKED") return skipped();
        return done(
          `Đã xếp ${n(result.digest.emailsQueued)} email gộp (${n(result.digest.jobsInEmails)} tin), nhắc thêm kỹ năng ${n(result.reminders.created)} ứng viên.`,
        );
      },
    },
    MATCH_SCORE_ALL: {
      label: "Chấm lại bảng điểm (toàn bộ)",
      schedule: "3h30 hằng ngày",
      needsCompany: false,
      disabledReason: always,
      run: async () => {
        const { rescore } = await runMatchScoreNightly({
          matchScoreRepository: resolve<MatchScoreRepository>("matchScoreRepository"),
          matchScoreService: resolve<MatchScoreService>("matchScoreService"),
          logger,
        });
        if (rescore.status === "DONE") {
          // Như cron (B0): thẻ "Chấm đêm gần nhất" đọc tóm tắt này.
          await resolve<MatchScoreRunStore>("matchScoreRunStore")
            .saveNightly({
              finishedAt: new Date().toISOString(),
              durationMs: rescore.durationMs,
              jobsTotal: rescore.jobsTotal,
              jobsScored: rescore.jobsScored,
              jobsFailed: rescore.jobsFailed,
              jobsDeferred: rescore.jobsDeferred,
            })
            .catch((error: unknown) => {
              logger.warn("Run now: match score summary not saved", {
                error: error instanceof Error ? error.message : String(error),
              });
            });
        }
        return summarizeRescore(rescore);
      },
    },
    MATCH_SCORE_COMPANY: {
      label: "Chấm lại bảng điểm (một công ty)",
      schedule: "3h30 hằng ngày",
      needsCompany: true,
      disabledReason: always,
      run: async ({ companyId }) => {
        if (!companyId) throw new Error("Thiếu công ty");
        const result = await resolve<MatchScoreService>("matchScoreService").rescoreAll({
          companyId,
          budgetMs: MATCH_SCORE_NIGHTLY_BUDGET_MS,
        });
        return summarizeRescore(result);
      },
    },
    OUTREACH_EXPIRY: {
      label: "Hết hạn lời mời",
      schedule: "mỗi giờ",
      needsCompany: false,
      disabledReason: always,
      run: async () => {
        const expired = await runCandidateOutreachExpirySweep(
          resolve<CandidateOutreachRepository>("candidateOutreachRepository"),
          logger,
        );
        return done(expired === 0 ? "Không có lời mời nào quá hạn." : `Đã chuyển ${n(expired)} lời mời quá hạn sang Hết hạn.`);
      },
    },
  };
}
