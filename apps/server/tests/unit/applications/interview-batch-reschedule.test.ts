// Chạy: node --import tsx --test tests/unit/applications/interview-batch-reschedule.test.ts (từ apps/server)
// Đổi lịch hàng loạt (docs/05-frontend/phases/employer-application-pages/PLAN.md mục 4): xếp giờ
// đúng, tất cả hoặc không, rollback khi bị đổi chen vào, một thông báo "lịch đã đổi" mỗi lịch.
// Repository và transaction là bản giả; transaction giả chép lại "DB" để rollback được.
import { test } from "node:test";
import assert from "node:assert/strict";
import { batchRescheduleInterviewsSchema } from "../../../src/modules/interviews/interviews.dto";
import { InterviewsService } from "../../../src/modules/interviews/interviews.service";
import type { InterviewUpdateData, InterviewWithRelations } from "../../../src/modules/interviews/interviews.repository";

const EMPLOYER = { employerId: "emp-1", userId: "user-emp-1", companyId: "co-1" };
const HOUR = 60 * 60 * 1000;
const DAY = 24 * HOUR;

function interview(id: string, overrides: Partial<InterviewWithRelations> & { companyId?: string; appStatus?: string } = {}) {
  const { companyId = EMPLOYER.companyId, appStatus = "INTERVIEWING", ...rest } = overrides;
  return {
    id,
    applicationId: `app-${id}`,
    scheduledAt: new Date(Date.now() + 2 * DAY),
    durationMinutes: 45,
    mode: "ONLINE",
    location: "https://meet.example.com/old",
    note: "Mang laptop",
    status: "SCHEDULED",
    cancelReason: null,
    createdById: EMPLOYER.userId,
    createdAt: new Date("2026-12-01T00:00:00Z"),
    updatedAt: new Date("2026-12-01T00:00:00Z"),
    application: {
      id: `app-${id}`,
      status: appStatus,
      candidateId: `cand-${id}`,
      candidate: { userId: `user-${id}`, fullName: `Ứng viên ${id}`, avatarUrl: null },
      jobPost: { id: "job-1", title: "Thực tập sinh Data", companyId, company: { name: "Mây Xanh", logoUrl: null } },
    },
    ...rest,
  } as unknown as InterviewWithRelations;
}

function build(seed: InterviewWithRelations[], options: { raceOn?: string } = {}) {
  let db = new Map(seed.map((row) => [row.id, structuredClone(row)]));
  const notified: Array<{ type: string; userId: string; payload: Record<string, unknown> }> = [];
  const repo = {
    findManyByIdsForCompany: async (ids: string[], companyId: string) =>
      ids.map((id) => db.get(id)).filter((row): row is InterviewWithRelations => !!row && row.application.jobPost.companyId === companyId),
    updateIfUpcoming: async (id: string, data: InterviewUpdateData) => {
      const row = db.get(id);
      if (!row || id === options.raceOn || row.status !== "SCHEDULED" || row.scheduledAt.getTime() <= Date.now()) return 0;
      db.set(id, { ...row, ...data });
      return 1;
    },
    findById: async (id: string) => db.get(id) ?? null,
  };
  const prisma = {
    $transaction: async (fn: (tx: unknown) => Promise<unknown>) => {
      const snapshot = new Map([...db].map(([id, row]) => [id, structuredClone(row)]));
      const before = notified.length;
      try {
        return await fn({});
      } catch (error) {
        db = snapshot;
        notified.length = before;
        throw error;
      }
    },
  };
  const service = new InterviewsService({
    prisma: prisma as never,
    interviewsRepository: repo as never,
    applicationsRepository: {} as never,
    employerIdentityCache: { require: async () => EMPLOYER } as never,
    notificationsService: {
      notify: async (type: string, userId: string, payload: Record<string, unknown>) => {
        notified.push({ type, userId, payload });
      },
    } as never,
  });
  return { service, notified, get: (id: string) => db.get(id)! };
}

function dto(input: Record<string, unknown>) {
  return batchRescheduleInterviewsSchema.parse(input);
}

const START = () => new Date(Math.ceil((Date.now() + 3 * DAY) / HOUR) * HOUR);

test("xếp lần lượt: giờ theo thứ tự interviewIds, cách nhau thời lượng + khoảng nghỉ", async () => {
  const { service, get } = build([interview("a"), interview("b"), interview("c")]);
  const start = START();
  const result = await service.rescheduleBatch(
    EMPLOYER.userId,
    dto({ interviewIds: ["c", "a", "b"], arrangement: "SEQUENTIAL", startAt: start.toISOString(), durationMinutes: 30, gapMinutes: 10 }),
  );
  assert.ok(result.ok);
  assert.equal(result.changedCount, 3);
  assert.deepEqual(result.items.map((item) => item.id), ["c", "a", "b"]);
  assert.equal(get("c").scheduledAt.getTime(), start.getTime());
  assert.equal(get("a").scheduledAt.getTime(), start.getTime() + 40 * 60 * 1000);
  assert.equal(get("b").scheduledAt.getTime(), start.getTime() + 80 * 60 * 1000);
  // Không gửi mode/location/note ⇒ giữ nguyên của từng lịch.
  assert.equal(get("a").location, "https://meet.example.com/old");
  assert.equal(get("a").note, "Mang laptop");
  assert.equal(get("a").durationMinutes, 30);
});

test("cùng giờ: mọi lịch cùng giờ bắt đầu; gửi mode + location thì áp cho cả lô", async () => {
  const { service, get } = build([interview("a"), interview("b")]);
  const start = START();
  const result = await service.rescheduleBatch(
    EMPLOYER.userId,
    dto({ interviewIds: ["a", "b"], arrangement: "GROUP", startAt: start.toISOString(), mode: "ONSITE", location: "Tầng 5, 12 Lê Lợi" }),
  );
  assert.ok(result.ok);
  for (const id of ["a", "b"]) {
    assert.equal(get(id).scheduledAt.getTime(), start.getTime());
    assert.equal(get(id).mode, "ONSITE");
    assert.equal(get(id).location, "Tầng 5, 12 Lê Lợi");
  }
});

test("mỗi lịch đổi một INTERVIEW_RESCHEDULED kèm giờ cũ, không có thông báo huỷ", async () => {
  const a = interview("a");
  const { service, notified } = build([a, interview("b")]);
  await service.rescheduleBatch(EMPLOYER.userId, dto({ interviewIds: ["a", "b"], arrangement: "SEQUENTIAL", startAt: START().toISOString() }));
  assert.deepEqual(notified.map((n) => [n.type, n.userId]), [
    ["INTERVIEW_RESCHEDULED", "user-a"],
    ["INTERVIEW_RESCHEDULED", "user-b"],
  ]);
  assert.equal((notified[0]!.payload.previousScheduledAt as Date).getTime(), a.scheduledAt.getTime());
});

test("lịch không khác gì: không ghi, không thông báo, vẫn có trong items", async () => {
  const start = START();
  const { service, notified } = build([interview("a", { scheduledAt: start } as never)]);
  const result = await service.rescheduleBatch(EMPLOYER.userId, dto({ interviewIds: ["a"], arrangement: "GROUP", startAt: start.toISOString() }));
  assert.ok(result.ok);
  assert.equal(result.changedCount, 0);
  assert.equal(result.items.length, 1);
  assert.equal(notified.length, 0);
});

test("có lịch lỗi: trả lỗi từng lịch đúng lý do, không lịch nào bị đổi", async () => {
  const seed = [
    interview("ok"),
    interview("cancelled", { status: "CANCELLED" } as never),
    interview("past", { scheduledAt: new Date(Date.now() - HOUR) } as never),
    interview("closed", { appStatus: "ACCEPTED" }),
    interview("other", { companyId: "co-2" }),
  ];
  const { service, notified, get } = build(seed);
  const before = get("ok").scheduledAt.getTime();
  const result = await service.rescheduleBatch(
    EMPLOYER.userId,
    dto({ interviewIds: ["ok", "cancelled", "past", "closed", "other", "missing"], arrangement: "GROUP", startAt: START().toISOString() }),
  );
  assert.equal(result.ok, false);
  assert.deepEqual(!result.ok && result.failures, [
    { interviewId: "cancelled", reason: "CANCELLED" },
    { interviewId: "past", reason: "ALREADY_TAKEN_PLACE" },
    { interviewId: "closed", reason: "APPLICATION_CLOSED" },
    { interviewId: "other", reason: "NOT_FOUND" },
    { interviewId: "missing", reason: "NOT_FOUND" },
  ]);
  assert.equal(get("ok").scheduledAt.getTime(), before);
  assert.equal(notified.length, 0);
});

test("một lịch bị đổi chen vào giữa: 409 và rollback cả lô, không thông báo", async () => {
  const { service, notified, get } = build([interview("a"), interview("b")], { raceOn: "b" });
  const before = get("a").scheduledAt.getTime();
  await assert.rejects(
    service.rescheduleBatch(EMPLOYER.userId, dto({ interviewIds: ["a", "b"], arrangement: "SEQUENTIAL", startAt: START().toISOString() })),
    (error: { statusCode?: number }) => error.statusCode === 409,
  );
  assert.equal(get("a").scheduledAt.getTime(), before);
  assert.equal(notified.length, 0);
});

test("giờ mới đã qua hoặc quá 180 ngày: 400", async () => {
  const { service } = build([interview("a")]);
  for (const startAt of [new Date(Date.now() - HOUR), new Date(Date.now() + 181 * DAY)]) {
    await assert.rejects(
      service.rescheduleBatch(EMPLOYER.userId, dto({ interviewIds: ["a"], arrangement: "GROUP", startAt: startAt.toISOString() })),
      (error: { statusCode?: number }) => error.statusCode === 400,
    );
  }
});

test("schema: mode thiếu location, location thiếu mode, id trùng, quá 20 lịch đều bị từ chối", () => {
  const base = { arrangement: "GROUP", startAt: START().toISOString() };
  const bad = [
    { ...base, interviewIds: ["a"], mode: "ONLINE" },
    { ...base, interviewIds: ["a"], location: "Phòng 3" },
    { ...base, interviewIds: ["a", "a"] },
    { ...base, interviewIds: Array.from({ length: 21 }, (_, i) => `i-${i}`) },
    { ...base, interviewIds: [] },
  ];
  for (const input of bad) assert.equal(batchRescheduleInterviewsSchema.safeParse(input).success, false, JSON.stringify(input).slice(0, 80));
  assert.equal(batchRescheduleInterviewsSchema.safeParse({ ...base, interviewIds: Array.from({ length: 20 }, (_, i) => `i-${i}`) }).success, true);
});
