// Chạy: node --import tsx --test tests/unit/automation-run-now/run-now.test.ts (từ apps/server)
// Nút "Chạy ngay" (AD-34, demo-scenarios phần B): công tắc, thời gian chờ, đang chạy, email gộp
// bị chặn, audit đúng một dòng khi lượt chạy và không dòng nào khi bị chặn.
import { test } from "node:test";
import assert from "node:assert/strict";
import type { RunNowLastResult, RunNowTask } from "@sip/shared-types";
import { AppError } from "../../../src/shared/errors/AppError";
import { RunNowService, type RunNowSettings } from "../../../src/modules/automation-run-now/run-now.service";
import {
  buildRunNowTasks,
  type RunNowOutcome,
  type RunNowTasks,
} from "../../../src/modules/automation-run-now/run-now.tasks";

const ADMIN_ID = "admin-1";
const COMPANY = { id: "company-1", name: "Mây Xanh" };
const silentLogger = { info() {}, warn() {}, error() {} };

/** Redis giả: thời gian chờ là số giây còn lại, không tự giảm (test không chờ thật). */
function fakeStore() {
  const cooldowns = new Map<RunNowTask, number>();
  const last = new Map<RunNowTask, RunNowLastResult>();
  return {
    cooldowns,
    last,
    async tryStartCooldown(task: RunNowTask, seconds: number) {
      if (seconds <= 0) return true;
      if (cooldowns.has(task)) return false;
      cooldowns.set(task, seconds);
      return true;
    },
    async clearCooldown(task: RunNowTask) {
      cooldowns.delete(task);
    },
    async cooldownRemaining(task: RunNowTask) {
      return cooldowns.get(task) ?? 0;
    },
    async saveLastResult(task: RunNowTask, result: RunNowLastResult) {
      last.set(task, result);
    },
    async getLastResult(task: RunNowTask) {
      return last.get(task) ?? null;
    },
  };
}

/** Bảng lượt dùng hàm thật của `buildRunNowTasks` (nhãn, chặn email) nhưng thay `run` khi cần. */
function build(
  options: {
    settings?: Partial<RunNowSettings>;
    emailSendingSkipped?: boolean;
    run?: Partial<Record<RunNowTask, () => Promise<RunNowOutcome>>>;
  } = {},
) {
  const calls: RunNowTask[] = [];
  const base = buildRunNowTasks(
    () => {
      throw new Error("test không resolve service thật");
    },
    { emailSendingSkipped: options.emailSendingSkipped ?? true, logger: silentLogger as never },
  );
  const tasks = Object.fromEntries(
    Object.entries(base).map(([task, def]) => [
      task,
      {
        ...def,
        run: async () => {
          calls.push(task as RunNowTask);
          const custom = options.run?.[task as RunNowTask];
          return custom ? custom() : { status: "DONE", summary: "Xong." };
        },
      },
    ]),
  ) as RunNowTasks;

  const store = fakeStore();
  const audits: Record<string, unknown>[] = [];
  const service = new RunNowService({
    runNowTasks: tasks,
    runNowStore: store,
    runNowRepository: {
      listCompaniesWithPublishedJobs: async () => [COMPANY],
      findCompanyName: async (id: string) => (id === COMPANY.id ? COMPANY.name : null),
    },
    auditLogService: { record: async (entry: Record<string, unknown>) => void audits.push(entry) },
    runNowSettings: { enabled: true, cooldownSeconds: 60, ...options.settings },
    logger: silentLogger,
  } as unknown as ConstructorParameters<typeof RunNowService>[0]);
  return { service, store, audits, calls };
}

async function rejectsWith(promise: Promise<unknown>, statusCode: number, code?: string): Promise<AppError> {
  try {
    await promise;
  } catch (error) {
    assert.ok(error instanceof AppError, `lỗi không phải AppError: ${String(error)}`);
    assert.equal(error.statusCode, statusCode);
    if (code) assert.equal(error.code, code);
    return error;
  }
  assert.fail(`không ném lỗi ${statusCode}`);
}

test("công tắc tắt: GET và POST đều 404, không chạy, không audit", async () => {
  const { service, audits, calls } = build({ settings: { enabled: false } });
  assert.equal(service.enabled, false);
  await rejectsWith(service.getOverview(), 404);
  await rejectsWith(service.start("AUTO_OUTREACH", ADMIN_ID), 404);
  assert.deepEqual(calls, []);
  assert.equal(audits.length, 0);
});

test("chạy xong: đúng một dòng audit, lưu kết quả, giữ thời gian chờ", async () => {
  const { service, store, audits } = build({
    run: { APPLICATION_DAILY: async () => ({ status: "DONE", summary: "Đã chuyển 12 hồ sơ sang Đang xem xét, đóng 3 hồ sơ." }) },
  });
  const started = await service.start("APPLICATION_DAILY", ADMIN_ID);
  assert.equal(started.task, "APPLICATION_DAILY");
  await service.waitFor("APPLICATION_DAILY");

  assert.equal(audits.length, 1);
  const audit = audits[0]!;
  assert.equal(audit.action, "AUTOMATION_RUN_NOW");
  assert.equal(audit.entityType, "Automation");
  assert.equal(audit.entityId, "APPLICATION_DAILY");
  assert.equal(audit.actorId, ADMIN_ID);
  assert.equal(audit.actorRole, "ADMIN");
  const metadata = audit.metadata as Record<string, unknown>;
  assert.equal(metadata.ok, true);
  assert.equal(metadata.result, "Đã chuyển 12 hồ sơ sang Đang xem xét, đóng 3 hồ sơ.");
  assert.equal(metadata.companyId, undefined);

  assert.equal(store.last.get("APPLICATION_DAILY")?.outcome, "DONE");
  assert.equal(await store.cooldownRemaining("APPLICATION_DAILY"), 60);
});

test("đang trong thời gian chờ: 429 kèm số giây, không chạy, không thêm audit", async () => {
  const { service, store, audits, calls } = build();
  store.cooldowns.set("OUTREACH_EXPIRY", 42);
  const error = await rejectsWith(service.start("OUTREACH_EXPIRY", ADMIN_ID), 429, "RUN_NOW_COOLDOWN");
  assert.deepEqual(error.data, { retryAfterSeconds: 42 });
  assert.deepEqual(calls, []);
  assert.equal(audits.length, 0);
});

test("đang chạy: 409, lượt đang chạy vẫn ghi đúng một audit khi xong", async () => {
  let release!: () => void;
  const gate = new Promise<void>((resolve) => (release = resolve));
  const { service, audits, calls } = build({
    // Thời gian chờ 0 để lần bấm thứ hai đi tới bước kiểm "đang chạy".
    settings: { cooldownSeconds: 0 },
    run: {
      MATCH_SCORE_ALL: async () => {
        await gate;
        return { status: "DONE", summary: "Đã chấm 10/10 tin." };
      },
    },
  });
  await service.start("MATCH_SCORE_ALL", ADMIN_ID);
  await rejectsWith(service.start("MATCH_SCORE_ALL", ADMIN_ID), 409, "RUN_NOW_RUNNING");

  const overview = await service.getOverview();
  assert.equal(overview.tasks.find((task) => task.task === "MATCH_SCORE_ALL")?.running, true);

  release();
  await service.waitFor("MATCH_SCORE_ALL");
  assert.deepEqual(calls, ["MATCH_SCORE_ALL"]);
  assert.equal(audits.length, 1);
  assert.equal((await service.getOverview()).tasks.find((task) => task.task === "MATCH_SCORE_ALL")?.running, false);
});

test("email gộp bị chặn khi môi trường gửi email thật: 403, không chạy, không audit", async () => {
  const { service, audits, calls } = build({ emailSendingSkipped: false });
  await rejectsWith(service.start("JOB_ALERTS", ADMIN_ID), 403, "RUN_NOW_BLOCKED");
  assert.deepEqual(calls, []);
  assert.equal(audits.length, 0);
  const overview = await service.getOverview();
  assert.equal(overview.tasks.find((task) => task.task === "JOB_ALERTS")?.disabledReason, "Môi trường này đang gửi email thật");
  assert.equal(overview.tasks.find((task) => task.task === "AUTO_OUTREACH")?.disabledReason, null);
});

test("email gộp chạy được khi DEV_SKIP_EMAIL_SENDING=true", async () => {
  const { service, audits } = build({ emailSendingSkipped: true });
  await service.start("JOB_ALERTS", ADMIN_ID);
  await service.waitFor("JOB_ALERTS");
  assert.equal(audits.length, 1);
});

test("cron đang chạy (SKIPPED): không audit, nhả thời gian chờ, kết quả ghi Bỏ qua", async () => {
  const { service, store, audits } = build({
    run: { STALE_REMINDER: async () => ({ status: "SKIPPED", summary: "Lượt do hệ thống đang chạy, lần bấm này không chạy." }) },
  });
  await service.start("STALE_REMINDER", ADMIN_ID);
  await service.waitFor("STALE_REMINDER");
  assert.equal(audits.length, 0);
  assert.equal(await store.cooldownRemaining("STALE_REMINDER"), 0);
  assert.equal(store.last.get("STALE_REMINDER")?.outcome, "SKIPPED");
});

test("lượt lỗi: vẫn ghi một audit với ok=false, kết quả FAILED", async () => {
  const { service, store, audits } = build({
    run: {
      LIVE_RESCORE: async () => {
        throw new Error("db down");
      },
    },
  });
  await service.start("LIVE_RESCORE", ADMIN_ID);
  await service.waitFor("LIVE_RESCORE");
  assert.equal(audits.length, 1);
  assert.equal((audits[0]!.metadata as Record<string, unknown>).ok, false);
  assert.equal(store.last.get("LIVE_RESCORE")?.outcome, "FAILED");
});

test("chấm lại một công ty: thiếu công ty 400, công ty lạ 404, đúng công ty thì audit có companyId", async () => {
  const { service, store, audits } = build();
  await rejectsWith(service.start("MATCH_SCORE_COMPANY", ADMIN_ID), 400);
  await rejectsWith(service.start("MATCH_SCORE_COMPANY", ADMIN_ID, { companyId: "nope" }), 404);
  assert.equal(await store.cooldownRemaining("MATCH_SCORE_COMPANY"), 0, "bị chặn thì không giữ thời gian chờ");

  await service.start("MATCH_SCORE_COMPANY", ADMIN_ID, { companyId: COMPANY.id });
  await service.waitFor("MATCH_SCORE_COMPANY");
  assert.equal(audits.length, 1);
  assert.equal((audits[0]!.metadata as Record<string, unknown>).companyId, COMPANY.id);
  assert.match(String(audits[0]!.summary), /cho Mây Xanh/);
  assert.equal(store.last.get("MATCH_SCORE_COMPANY")?.companyName, COMPANY.name);
});

test("GET trả đủ 8 lượt theo thứ tự, kèm danh sách công ty", async () => {
  const { service } = build();
  const overview = await service.getOverview();
  assert.deepEqual(
    overview.tasks.map((task) => task.task),
    [
      "AUTO_OUTREACH",
      "LIVE_RESCORE",
      "APPLICATION_DAILY",
      "STALE_REMINDER",
      "JOB_ALERTS",
      "MATCH_SCORE_ALL",
      "MATCH_SCORE_COMPANY",
      "OUTREACH_EXPIRY",
    ],
  );
  assert.equal(overview.tasks.find((task) => task.task === "MATCH_SCORE_COMPANY")?.needsCompany, true);
  assert.deepEqual(overview.companies, [COMPANY]);
});

test("bảng lượt gọi đúng hàm cron và tóm tắt kết quả", async () => {
  const services: Record<string, unknown> = {
    applicationAutomationService: {
      runDaily: async () => ({
        status: "DONE",
        review: { changed: 12 },
        close: { changed: 3 },
        durationMs: 10,
      }),
      runWeeklyReminder: async () => ({ status: "LOCKED" }),
    },
    candidateOutreachRepository: { expireOverdue: async () => 0 },
    liveRescoreService: { drain: async (trigger: string) => ({ status: trigger === "cron" ? "BUSY" : "FAILED" }) },
  };
  const tasks = buildRunNowTasks(<T>(name: string) => services[name] as T, {
    emailSendingSkipped: true,
    logger: silentLogger as never,
  });
  assert.deepEqual(await tasks.APPLICATION_DAILY.run({}), {
    status: "DONE",
    summary: "Đã chuyển 12 hồ sơ sang Đang xem xét, đóng 3 hồ sơ.",
  });
  assert.equal((await tasks.STALE_REMINDER.run({})).status, "SKIPPED");
  assert.equal((await tasks.LIVE_RESCORE.run({})).status, "SKIPPED");
  assert.deepEqual(await tasks.OUTREACH_EXPIRY.run({}), { status: "DONE", summary: "Không có lời mời nào quá hạn." });
});
