// Dựng dữ liệu kịch bản demo (sau buổi demo 30/11/2026) — đặc tả: docs/06-backend/demo-scenarios/PLAN.md phần A.
//
//   npm run prepare-demo --workspace=apps/server -- --dry-run        in sẽ làm gì, không ghi
//   npm run prepare-demo --workspace=apps/server                     xoá dữ liệu kịch bản cũ rồi dựng lại, in bảng sẵn sàng
//   npm run prepare-demo --workspace=apps/server -- --reset          chỉ xoá dữ liệu kịch bản (thêm --dry-run để chỉ đếm)
//   npm run prepare-demo --workspace=apps/server -- --only <phần>    expiry (A1) | jobs (A2 + A4) | quality (A5) | check (A6, chỉ đọc)
//   npm run prepare-demo --workspace=apps/server -- --report         ghi report-matching.md (A3) và report-quality.md (A5), không sửa dữ liệu
//   thêm `--days <số>` để đổi số ngày dời hạn ở A1 (mặc định 21).
//
// A5 gửi tin qua HTTP API (gateway `SIMULATE_BASE_URL`, mặc định http://localhost:8080) nên cần server
// đang chạy; lần chạy đủ (không --only) gặp server tắt thì bỏ qua A5 và báo trong bảng sẵn sàng.
//
// Dấu nhận dữ liệu kịch bản: tiêu đề tin bắt đầu bằng `[Kịch bản] `, email `@demo-scenario.local`.
// Script không đụng bộ `@match-demo.local`; với bộ `@large-demo.local` chỉ dời `expiresAt` (A1),
// còn lại chỉ đọc (hồ sơ, CV của ứng viên được dùng lại để tạo đơn trên tin kịch bản).
//
// Ghi thẳng bằng Prisma (không qua API) nên không đẩy realtime và không tạo job alert, thông báo.
// Lần chạy đủ, `--only jobs` và `--reset` còn đưa ba lượt tự động về như chưa tập, để tập lại được:
// - xoá thông báo nhắc tuần (tuần hiện tại, người nhận `@large-demo.local` / `@demo-scenario.local`);
// - trả lại hạn mức lời mời hôm nay của Mây Xanh, đúng bằng số lời mời trên tin kịch bản tạo hôm nay;
// - mở lại mọi cặp ứng viên–tin đã gộp email và nhắc thêm kỹ năng của ứng viên `@large-demo.local`.
// A2 chấm bảng điểm của tin kịch bản ngay trong process này, bằng cùng hàm với job đêm 03:30
// (như `rescore-match-scores --job`), và lưu embedding còn thiếu của tin.
// Chỉ in số đếm, id và tiêu đề tin; không in tên hay email ứng viên.
import { Prisma, PrismaClient, type ApplicationStatus } from "@prisma/client";
import { SkillEmbeddingProvider } from "../src/infrastructure/skill-embedding-provider";
import { effectiveRejectThreshold, vnWeekKey, weeklyReminderDedupeKey } from "../src/modules/application-automation/application-automation.policy";
import { ApplicationAutomationRepository } from "../src/modules/application-automation/application-automation.repository";
import { autoRunRemaining } from "../src/modules/candidate-outreach/auto-outreach.policy";
import { AutoOutreachRepository } from "../src/modules/candidate-outreach/auto-outreach.repository";
import {
  DEFAULT_OUTREACH_DAILY_QUOTA,
  DEFAULT_POOL_MULTIPLIER,
  INVITATION_EXPIRY_DAYS,
} from "../src/modules/candidate-outreach/candidate-outreach.config";
import {
  autoDailyLimit,
  companyAutoDayKey,
  companyDayKey,
  type OutreachUsage,
} from "../src/modules/candidate-outreach/candidate-outreach-rate-limit.service";
import { CandidateOutreachService } from "../src/modules/candidate-outreach/candidate-outreach.service";
import { CandidateMatchProfileLoader } from "../src/modules/job-matching/candidate-match-profile.loader";
import { JobMatchProfileLoader } from "../src/modules/job-matching/job-match-profile.loader";
import { OUTBOX_AGGREGATE_CANDIDATE, SKILLS_REMINDER_DEDUPE_PREFIX } from "../src/modules/job-alerts/job-alert.service";
import { HYBRID_WEIGHTS_V2, RULE_WEIGHTS_V1 } from "../src/modules/job-matching/job-matching.config";
import { MatchEmbeddingRepository } from "../src/modules/job-matching/match-embedding.repository";
import { MatchEmbeddingService } from "../src/modules/job-matching/match-embedding.service";
import { ScoringJobMatcher } from "../src/modules/job-matching/scoring-job-matcher";
import { MatchScoreRepository } from "../src/modules/match-scores/match-score.repository";
import { MatchScoreService } from "../src/modules/match-scores/match-score.service";
import { SkillEmbeddingService } from "../src/modules/skills/skill-embedding.service";
import { config } from "../src/shared/config/env";
import { logger } from "../src/shared/logger";
import { writeMatchingReport } from "./lib/demo-scenarios/matching-report";
import { qualityStatus, submitQualityCases, writeQualityReport } from "./lib/demo-scenarios/quality-cases";

// ─── Hằng số kịch bản ───────────────────────────────────────────────────────

const SCENARIO_PREFIX = "[Kịch bản] ";
const SCENARIO_DOMAIN = "demo-scenario.local";
const LARGE_DEMO_DOMAIN = "large-demo.local";
const MAY_XANH_COMPANY_ID = "clargedemocompmayxanhtech";
const MAY_XANH_EMPLOYER_EMAIL = "tuyendung-mayxanh@large-demo.local";
/** Ứng viên trưng bày của bộ demo lớn (PROJECT_OVERVIEW), nhận lời mời ở A4 (0.7). */
const SHOWCASE_CANDIDATE_EMAIL = "uv-backend-1@large-demo.local";
/** Công ty của bộ đánh giá Job Matcher, điều kiện của A3b. */
const MATCH_DEMO_COMPANY_NAME = "Công ty Demo Job Matcher";

const BASE_URL = (process.env.SIMULATE_BASE_URL ?? "http://localhost:8080").replace(/\/$/, "");
const DAY_MS = 24 * 60 * 60 * 1000;
const SCENARIO_JOB_EXPIRES_DAYS = 30;
/** A6: tin hết hạn trong bấy nhiêu ngày tới thì báo "chưa đạt" (tuần demo). */
const DEMO_WEEK_DAYS = 7;
const SCENARIO_JOB_PUBLISHED_DAYS_AGO = 14;
const MIN_SCORE = 80;

/**
 * A2 — tin tự mời, mỗi tin chép nội dung (mô tả, kỹ năng, ngành…) của tin demo lớn có nhiều ứng
 * viên ≥ 80 nhất theo mẫu tiêu đề. Chỉ tiêu × H (Doanh nghiệp: H = 6) là số lời mời tin giữ:
 * 4 + 3 + 2 + 2 = 11 ⇒ 66 lời mời, vừa trong 68 lượt tự động/ngày của Mây Xanh (B0),
 * nên bật cả bốn tin cùng lúc vẫn đủ lượt.
 */
const OUTREACH_JOBS = [
  { key: "backend", titlePattern: "%Backend%", hiringTarget: 4 },
  { key: "frontend", titlePattern: "%Frontend%", hiringTarget: 3 },
  { key: "data", titlePattern: "%Data%", hiringTarget: 2 },
  { key: "marketing", titlePattern: "%Marketing%", hiringTarget: 2 },
] as const;
type OutreachJobKey = (typeof OUTREACH_JOBS)[number]["key"];

/** A4 — đơn trên tin Backend kịch bản. Điểm đọc từ bảng điểm của tin. */
const APPLICATION_GROUPS = [
  // Tự chuyển "Đang xem xét" ở lượt 8h30 (điểm ≥ X = 80).
  { key: "autoReview", count: 3, minScore: 85, maxScore: 100, status: "PENDING", appliedDaysAgo: 2 },
  // Nhóm đề xuất từ chối (điểm < Y = 50).
  { key: "rejectSuggest", count: 3, minScore: 0, maxScore: 44, status: "PENDING", appliedDaysAgo: 1 },
  // Nhắc thứ Hai: Chờ duyệt đứng yên quá 7 ngày (điểm giữa, không tự chuyển, không đề xuất từ chối).
  { key: "stalePending", count: 2, minScore: 55, maxScore: 75, status: "PENDING", appliedDaysAgo: 10 },
  // Nhắc thứ Hai: Đang xem xét đứng yên quá 7 ngày.
  { key: "staleReviewing", count: 2, minScore: 55, maxScore: 75, status: "REVIEWING", appliedDaysAgo: 12 },
] as const satisfies ReadonlyArray<{ key: string; count: number; minScore: number; maxScore: number; status: ApplicationStatus; appliedDaysAgo: number }>;

/**
 * A4 — tin đã đóng 1 / 15 / 31 ngày, mỗi tin ba đơn: Chờ duyệt (đóng ngay), Đang xem xét (đóng sau
 * 14 ngày), Mời phỏng vấn đã phỏng vấn (đóng sau 30 ngày, tin bật công tắc). Số đơn sẽ đóng ở lượt
 * 8h30 kế tiếp: 1 + 2 + 3 = 6 (AUTO_CLOSE_GRACE_DAYS, AUTO_CLOSE_INTERVIEWED_DAYS).
 */
const CLOSED_JOBS = [
  { daysAgo: 1, expectedClosed: 1 },
  { daysAgo: 15, expectedClosed: 2 },
  { daysAgo: 31, expectedClosed: 3 },
] as const;

/** A4 (0.7) — lời mời đang chờ cho ứng viên trưng bày, trên các tin kịch bản này. */
const SHOWCASE_INVITE_JOBS: readonly OutreachJobKey[] = ["backend", "frontend", "data"];

// ─── Tham số ────────────────────────────────────────────────────────────────

type Part = "expiry" | "jobs" | "quality" | "check";
const PARTS: readonly Part[] = ["expiry", "jobs", "quality", "check"];

interface Args {
  mode: "run" | "reset" | "report";
  dryRun: boolean;
  only: Part | null;
  days: number;
}

function fail(message: string): never {
  throw new Error(message);
}

function parseArgs(argv: readonly string[]): Args {
  const args: Args = { mode: "run", dryRun: false, only: null, days: 21 };
  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i]!;
    if (arg === "--dry-run") args.dryRun = true;
    else if (arg === "--reset") args.mode = "reset";
    else if (arg === "--report") args.mode = "report";
    else if (arg === "--only") {
      const part = argv[++i] as Part | undefined;
      if (!part || !PARTS.includes(part)) fail(`--only cần một trong: ${PARTS.join(", ")}`);
      args.only = part;
    } else if (arg === "--days") {
      const value = Number(argv[++i]);
      if (!Number.isInteger(value) || value < 1 || value > 80) fail("--days cần số nguyên 1–80");
      args.days = value;
    } else fail(`Tham số lạ: ${arg}`);
  }
  return args;
}

// ─── Hạ tầng ────────────────────────────────────────────────────────────────

const prisma = new PrismaClient();
const matchScoreRepository = new MatchScoreRepository({ prisma });
const autoOutreachRepository = new AutoOutreachRepository({ prisma });
const automationRepository = new ApplicationAutomationRepository({ prisma });

const now = new Date();

/** Nạp Redis khi cần (import là mở kết nối), đóng ở cuối `main`. */
let redisClient: (typeof import("../src/infrastructure/redis"))["redis"] | null = null;
async function getRedis() {
  if (!redisClient) redisClient = (await import("../src/infrastructure/redis")).redis;
  return redisClient;
}
const daysAgo = (days: number, from: Date = now) => new Date(from.getTime() - days * DAY_MS);
const daysLater = (days: number, from: Date = now) => new Date(from.getTime() + days * DAY_MS);
const vnDate = (date: Date | null | undefined) => (date ? date.toLocaleDateString("vi-VN", { timeZone: "Asia/Ho_Chi_Minh" }) : "—");

/** Cùng cách dựng với `rescore-match-scores.ts`: MatchScoreService chỉ cần loadJobProfile + scoreProfiles. */
function buildMatchScoreService(): MatchScoreService {
  const candidateMatchProfileLoader = new CandidateMatchProfileLoader({ prisma });
  const matchEmbeddingService = new MatchEmbeddingService({
    matchEmbeddingRepository: new MatchEmbeddingRepository({ prisma }),
    embeddingProvider: new SkillEmbeddingProvider({
      skillEmbeddingService: new SkillEmbeddingService({ prisma, logger }),
      config,
    }),
    config,
    logger,
  });
  const candidateOutreachService = new CandidateOutreachService({
    prisma,
    ruleJobMatcher: new ScoringJobMatcher(RULE_WEIGHTS_V1),
    hybridJobMatcher: new ScoringJobMatcher(HYBRID_WEIGHTS_V2),
    matchEmbeddingService,
    candidateMatchProfileLoader,
    jobMatchProfileLoader: new JobMatchProfileLoader({ prisma }),
    logger,
    config,
  } as unknown as ConstructorParameters<typeof CandidateOutreachService>[0]);
  // jobScoredListener rỗng ⇒ không sinh job alert cho tin kịch bản (AD-26 D7).
  return new MatchScoreService({
    matchScoreRepository,
    candidateOutreachService,
    candidateMatchProfileLoader,
    logger,
    jobScoredListener: () => {},
  });
}

// ─── Đọc chung ──────────────────────────────────────────────────────────────

interface MayXanh {
  employerId: string;
  employerUserId: string;
  dailyQuota: number | null;
  poolMultiplier: number;
  sharePercent: number;
  subscriptionEnd: Date | null;
}

async function loadMayXanh(): Promise<MayXanh> {
  const employer = await prisma.employer.findFirst({
    where: { companyId: MAY_XANH_COMPANY_ID, user: { email: MAY_XANH_EMPLOYER_EMAIL, status: "ACTIVE" } },
    select: { id: true, userId: true, company: { select: { outreachAutoSharePercent: true } } },
  });
  if (!employer) fail(`Không thấy ${MAY_XANH_EMPLOYER_EMAIL} của Mây Xanh — chạy seed-large-demo trước`);
  // Cùng nguồn với CandidateOutreachService.lookupDailyQuota (gói ACTIVE còn hạn).
  const subscription = await prisma.companySubscription.findFirst({
    where: { companyId: MAY_XANH_COMPANY_ID, status: "ACTIVE", startDate: { lte: now }, endDate: { gt: now } },
    orderBy: { createdAt: "desc" },
    select: { endDate: true, plan: { select: { outreachInvitationDailyQuota: true, outreachPoolMultiplier: true } } },
  });
  return {
    employerId: employer.id,
    employerUserId: employer.userId,
    dailyQuota: subscription ? (subscription.plan.outreachInvitationDailyQuota ?? DEFAULT_OUTREACH_DAILY_QUOTA) : null,
    poolMultiplier: subscription?.plan.outreachPoolMultiplier ?? DEFAULT_POOL_MULTIPLIER,
    sharePercent: employer.company.outreachAutoSharePercent,
    subscriptionEnd: subscription?.endDate ?? null,
  };
}

interface SourceJob {
  id: string;
  title: string;
  eligible: number;
}

/** Tin demo lớn đang hiển thị khớp mẫu tiêu đề, có nhiều ứng viên ≥ 80 bật cho liên hệ nhất. */
async function findSourceJob(titlePattern: string): Promise<SourceJob | null> {
  const [row] = await prisma.$queryRaw<SourceJob[]>(Prisma.sql`
    SELECT j."id", j."title",
           (SELECT COUNT(*)::int FROM job_candidate_match_scores s
            JOIN candidates c ON c."id" = s."candidateId" AND c."isOpenToOutreach"
            WHERE s."jobPostId" = j."id" AND s."score" >= ${MIN_SCORE}) AS "eligible"
    FROM job_posts j
    JOIN employers e ON e."id" = j."employerId"
    JOIN users u ON u."id" = e."userId"
    WHERE j."status" = 'PUBLISHED' AND j."title" ILIKE ${titlePattern} AND j."title" NOT LIKE '[%'
      AND u."email" LIKE ${`%@${LARGE_DEMO_DOMAIN}`}
    ORDER BY "eligible" DESC, j."id"
    LIMIT 1
  `);
  return row ?? null;
}

interface PickedCandidate {
  candidateId: string;
  cvId: string;
  score: number | null;
}

/**
 * Ứng viên demo lớn có CV đang hiện, để tạo đơn. Có `score` thì chỉ lấy người trong dải điểm của tin
 * đó. Thứ tự theo md5(id): rải đều trong dải, chạy lại vẫn ra cùng người. Bỏ ứng viên trưng bày và
 * người trong `exclude`.
 */
async function pickCandidates(options: {
  count: number;
  exclude: string[];
  score?: { jobPostId: string; min: number; max: number };
}): Promise<PickedCandidate[]> {
  const exclude = options.exclude.length > 0 ? Prisma.sql`AND c."id" NOT IN (${Prisma.join(options.exclude)})` : Prisma.empty;
  const base = Prisma.sql`
    JOIN users u ON u."id" = c."userId" AND u."status" = 'ACTIVE'
      AND u."email" LIKE ${`%@${LARGE_DEMO_DOMAIN}`} AND u."email" <> ${SHOWCASE_CANDIDATE_EMAIL}
    JOIN LATERAL (
      SELECT cv."id" FROM cvs cv WHERE cv."candidateId" = c."id" AND NOT cv."isHidden"
      ORDER BY cv."isDefault" DESC, cv."uploadedAt" DESC LIMIT 1
    ) cv ON true`;
  if (options.score) {
    const { jobPostId, min, max } = options.score;
    return prisma.$queryRaw<PickedCandidate[]>(Prisma.sql`
      SELECT c."id" AS "candidateId", cv."id" AS "cvId", s."score"
      FROM job_candidate_match_scores s
      JOIN candidates c ON c."id" = s."candidateId"
      ${base}
      WHERE s."jobPostId" = ${jobPostId} AND s."score" BETWEEN ${min} AND ${max} ${exclude}
      ORDER BY md5(c."id"), c."id"
      LIMIT ${options.count}
    `);
  }
  return prisma.$queryRaw<PickedCandidate[]>(Prisma.sql`
    SELECT c."id" AS "candidateId", cv."id" AS "cvId", NULL::int AS "score"
    FROM candidates c
    ${base}
    WHERE true ${exclude}
    ORDER BY md5(c."id"), c."id"
    LIMIT ${options.count}
  `);
}

async function scenarioJobs() {
  return prisma.jobPost.findMany({
    // Tin A2 / A4 đều của Mây Xanh; tin A5 thuộc công ty khác.
    where: { title: { startsWith: SCENARIO_PREFIX }, companyId: MAY_XANH_COMPANY_ID },
    select: {
      id: true, title: true, status: true, hiringTarget: true, autoOutreachEnabled: true, matchScoresAt: true,
      _count: { select: { applications: true } },
    },
    orderBy: [{ createdAt: "asc" }, { id: "asc" }],
  });
}

// ─── Xoá dữ liệu kịch bản ───────────────────────────────────────────────────

/** Xoá dữ liệu kịch bản. `scope` = "jobs" chỉ xoá tin A2 / A4 (của Mây Xanh), "quality" chỉ xoá tin A5 + công ty mới. */
async function reset(dryRun: boolean, scope: "all" | "jobs" | "quality" = "all"): Promise<void> {
  const companyFilter = scope === "jobs"
    ? { companyId: MAY_XANH_COMPANY_ID }
    : scope === "quality"
      ? { companyId: { not: MAY_XANH_COMPANY_ID } }
      : {};
  const jobs = await prisma.jobPost.findMany({ where: { title: { startsWith: SCENARIO_PREFIX }, ...companyFilter }, select: { id: true } });
  const jobIds = jobs.map((job) => job.id);
  const users = scope === "jobs"
    ? []
    : await prisma.user.findMany({ where: { email: { endsWith: `@${SCENARIO_DOMAIN}` } }, select: { id: true, employer: { select: { companyId: true } } } });
  const userIds = users.map((user) => user.id);
  const companyIds = [...new Set(users.flatMap((user) => (user.employer ? [user.employer.companyId] : [])))];
  const [invitations, applications] = await Promise.all([
    prisma.candidateOutreachInvitation.count({ where: { jobPostId: { in: jobIds } } }),
    prisma.application.count({ where: { jobPostId: { in: jobIds } } }),
  ]);
  console.log(
    `Dữ liệu kịch bản: ${jobIds.length} tin "${SCENARIO_PREFIX.trim()}", ${applications} đơn, ${invitations} lời mời,`
      + ` ${userIds.length} tài khoản @${SCENARIO_DOMAIN}`,
  );
  if (dryRun || (jobIds.length === 0 && userIds.length === 0)) return;
  await prisma.$transaction(async (tx) => {
    // Khoá ngoại không cascade: lời mời và hội thoại gắn với tin.
    await tx.message.deleteMany({ where: { conversation: { jobPostId: { in: jobIds } } } });
    await tx.conversation.deleteMany({ where: { jobPostId: { in: jobIds } } });
    await tx.candidateOutreachInvitation.deleteMany({ where: { jobPostId: { in: jobIds } } });
    await tx.auditLog.deleteMany({ where: { entityType: "JobPost", entityId: { in: jobIds } } });
    // Tin xoá kéo theo kỹ năng, ngành, điểm, embedding, job alert, đơn (cùng lịch sử, lịch phỏng vấn).
    await tx.jobPost.deleteMany({ where: { id: { in: jobIds } } });
    // User xoá kéo theo employer; công ty kịch bản (A5) xoá sau cùng cùng gói của nó.
    await tx.user.deleteMany({ where: { id: { in: userIds } } });
    await tx.companySubscription.deleteMany({ where: { companyId: { in: companyIds } } });
    await tx.company.deleteMany({ where: { id: { in: companyIds } } });
  }, { timeout: 120_000 });
  console.log("Đã xoá dữ liệu kịch bản cũ.");
}

// ─── Nhắc tuần ──────────────────────────────────────────────────────────────

/**
 * `dedupeKey` nhắc tuần của tuần hiện tại cho mọi người nhận thuộc bộ demo. Dựng bằng chính
 * `weeklyReminderDedupeKey` của lượt nhắc nên luôn khớp khoá lượt nhắc tạo ra (kể cả cách tính tuần
 * theo giờ Việt Nam). Chỉ lấy NTD có email demo: thông báo của tài khoản khác không bị đụng.
 */
async function demoWeeklyReminderKeys(companyId?: string): Promise<string[]> {
  const employers = await prisma.employer.findMany({
    where: {
      ...(companyId ? { companyId } : {}),
      OR: [{ user: { email: { endsWith: `@${LARGE_DEMO_DOMAIN}` } } }, { user: { email: { endsWith: `@${SCENARIO_DOMAIN}` } } }],
    },
    select: { userId: true, companyId: true },
  });
  return employers.map((employer) => weeklyReminderDedupeKey(employer.companyId, employer.userId, now));
}

/**
 * Lượt nhắc chống trùng bằng `notifications.dedupeKey` (một thông báo mỗi công ty + người nhận + tuần),
 * nên bấm lần hai trong tuần ra 0. Xoá các thông báo đó (cùng dòng outbox email) để lượt nhắc kế tiếp
 * gửi lại. Không đụng tuần khác.
 */
async function resetWeeklyReminder(dryRun: boolean): Promise<void> {
  const keys = await demoWeeklyReminderKeys();
  const notifications = await prisma.notification.findMany({ where: { dedupeKey: { in: keys } }, select: { id: true } });
  const ids = notifications.map((notification) => notification.id);
  console.log(`Nhắc tuần (tuần từ ${vnWeekKey(now)}): ${ids.length} thông báo đã gửi cho NTD bộ demo`);
  if (dryRun || ids.length === 0) return;
  await prisma.$transaction(async (tx) => {
    await tx.outboxEvent.deleteMany({ where: { aggregateId: { in: ids } } });
    await tx.notification.deleteMany({ where: { id: { in: ids } } });
  });
  console.log("Đã xoá, nút nhắc tuần gửi lại được.");
}

/**
 * Trả lại hạn mức lời mời hôm nay (Redis, theo ngày UTC) của Mây Xanh, đúng bằng số lời mời trên tin
 * kịch bản tạo hôm nay — gọi TRƯỚC `reset` (reset xoá các lời mời đó). Lời mời cho tin khác vẫn được
 * tính. Lời mời tay cho ứng viên trưng bày (A4) ghi thẳng DB, ngày hôm qua, không tăng bộ đếm nên
 * không bị trừ. Hôm qua tập thì khoá hôm qua tự hết hạn, không cần trả.
 */
async function giveBackOutreachQuota(dryRun: boolean): Promise<void> {
  const day = now.toISOString().slice(0, 10);
  const where = {
    createdAt: { gte: new Date(`${day}T00:00:00Z`) },
    jobPost: { companyId: MAY_XANH_COMPANY_ID, title: { startsWith: SCENARIO_PREFIX } },
  };
  const [total, auto] = await Promise.all([
    prisma.candidateOutreachInvitation.count({ where }),
    prisma.candidateOutreachInvitation.count({ where: { ...where, source: "AUTO" } }),
  ]);
  const usage = await readUsage();
  if (!usage) {
    console.log("Hạn mức lời mời: không đọc được Redis, bỏ qua phần trả lại.");
    return;
  }
  console.log(
    `Hạn mức lời mời hôm nay (Mây Xanh): đã dùng ${usage.total} (tự động ${usage.auto});`
      + ` trả lại ${total} (tự động ${auto}) — lời mời trên tin kịch bản tạo hôm nay`,
  );
  if (dryRun || total === 0) return;
  const redis = await getRedis();
  const giveBack = async (key: string, used: number, count: number) => {
    // KEEPTTL: giữ hạn 2 ngày của bộ đếm. Không xuống dưới 0.
    if (count > 0 && used > 0) await redis.set(key, String(Math.max(0, used - count)), "KEEPTTL");
  };
  await giveBack(companyDayKey(MAY_XANH_COMPANY_ID, day), usage.total, total);
  await giveBack(companyAutoDayKey(MAY_XANH_COMPANY_ID, day), usage.auto, auto);
  console.log("Đã trả lại lượt lời mời.");
}

/**
 * Email gộp chỉ lấy dòng `job_alerts` có `emailedAt IS NULL`; nhắc thêm kỹ năng chống trùng bằng
 * thông báo `dedupeKey` = tiền tố + id ứng viên (một lần cho mỗi ứng viên). Với ứng viên bộ demo lớn:
 * đặt lại `emailedAt` của MỌI dòng đã xét (bộ demo chỉ có vài trăm dòng; email gộp tự bỏ tin đã hết
 * hiển thị, đã ứng tuyển, đã được mời), xoá email gộp còn chờ gửi trong outbox và thông báo nhắc kỹ
 * năng (cùng email của nó), để nút "Email gộp việc phù hợp, nhắc thêm kỹ năng" chạy lại được.
 * Không giới hạn theo ngày: dòng của bộ demo lớn được xét lần cuối ở các buổi tập trước, mốc
 * "từ hôm qua" sẽ không mở lại được gì (kiểm 03/12).
 */
async function resetJobAlertDigest(dryRun: boolean): Promise<void> {
  const candidates = await prisma.candidate.findMany({
    where: { user: { email: { endsWith: `@${LARGE_DEMO_DOMAIN}` } } },
    select: { id: true },
  });
  const candidateIds = candidates.map((candidate) => candidate.id);
  const alertWhere = { candidateId: { in: candidateIds }, emailedAt: { not: null } };
  // Email đã gửi / đã bỏ qua là lịch sử, giữ lại; chỉ xoá email còn chờ để không gửi thư cũ.
  const digestWhere = {
    aggregateType: OUTBOX_AGGREGATE_CANDIDATE,
    aggregateId: { in: candidateIds },
    status: "PENDING" as const,
    payload: { path: ["notificationType"], equals: "JOB_ALERT" },
  };
  const reminders = await prisma.notification.findMany({
    where: { dedupeKey: { in: candidateIds.map((id) => `${SKILLS_REMINDER_DEDUPE_PREFIX}${id}`) } },
    select: { id: true },
  });
  const reminderIds = reminders.map((reminder) => reminder.id);
  const [alerts, digests] = await Promise.all([
    prisma.jobAlert.count({ where: alertWhere }),
    prisma.outboxEvent.count({ where: digestWhere }),
  ]);
  console.log(
    `Email gộp (ứng viên @${LARGE_DEMO_DOMAIN}): ${alerts} cặp ứng viên–tin đã xét, ${digests} email gộp đang chờ gửi,`
      + ` ${reminderIds.length} thông báo nhắc thêm kỹ năng`,
  );
  if (dryRun || alerts + digests + reminderIds.length === 0) return;
  await prisma.$transaction(async (tx) => {
    await tx.jobAlert.updateMany({ where: alertWhere, data: { emailedAt: null } });
    await tx.outboxEvent.deleteMany({ where: digestWhere });
    await tx.outboxEvent.deleteMany({ where: { aggregateId: { in: reminderIds } } });
    await tx.notification.deleteMany({ where: { id: { in: reminderIds } } });
  }, { timeout: 60_000 });
  console.log("Đã mở lại, nút email gộp chạy lại được.");
}

// ─── A1 — Làm mới hạn tin ───────────────────────────────────────────────────

/** Q5: mọi tin demo lớn đang hiển thị, hạn sớm hơn `days` ngày tới ⇒ dời ra đúng `days` ngày. Chỉ đổi `expiresAt`. */
async function extendExpiry(days: number, dryRun: boolean): Promise<void> {
  const target = daysLater(days);
  const condition = Prisma.sql`
    j."status" = 'PUBLISHED' AND j."expiresAt" IS NOT NULL AND j."expiresAt" < ${target}
    AND j."title" NOT LIKE ${`${SCENARIO_PREFIX}%`}
    AND EXISTS (SELECT 1 FROM employers e JOIN users u ON u."id" = e."userId"
                WHERE e."id" = j."employerId" AND u."email" LIKE ${`%@${LARGE_DEMO_DOMAIN}`})`;
  const [count] = await prisma.$queryRaw<Array<{ total: number; expired: number }>>(Prisma.sql`
    SELECT COUNT(*)::int AS "total", COUNT(*) FILTER (WHERE j."expiresAt" <= ${now})::int AS "expired"
    FROM job_posts j WHERE ${condition}
  `);
  console.log(`A1: ${count?.total ?? 0} tin demo lớn đang hiển thị hết hạn trước ${vnDate(target)} (đã quá hạn: ${count?.expired ?? 0}) ⇒ dời hạn tới ${vnDate(target)}`);
  if (dryRun || !count?.total) return;
  // SQL thẳng để không đổi `updatedAt` (mốc "ngày tin đóng" của tin EXPIRED, xem JOB_CLOSED_AT).
  const updated = await prisma.$executeRaw(Prisma.sql`UPDATE job_posts j SET "expiresAt" = ${target} WHERE ${condition}`);
  console.log(`A1: đã dời ${updated} tin.`);
}

// ─── A2 — Tin tự mời ────────────────────────────────────────────────────────

interface CreatedJob {
  key: OutreachJobKey;
  id: string;
  title: string;
}

/** Chép nội dung tin nguồn sang tin kịch bản của Mây Xanh (kỹ năng, ngành, yêu cầu đã xác nhận). */
async function cloneJob(
  sourceId: string,
  mayXanh: MayXanh,
  options: { title: string; status: "PUBLISHED" | "CLOSED"; publishedAt: Date; expiresAt: Date; closedAt?: Date; hiringTarget: number; autoCloseInterviewedEnabled?: boolean },
): Promise<{ id: string; title: string }> {
  const source = await prisma.jobPost.findUniqueOrThrow({
    where: { id: sourceId },
    include: { skills: true, majors: true },
  });
  return prisma.jobPost.create({
    data: {
      companyId: MAY_XANH_COMPANY_ID,
      employerId: mayXanh.employerId,
      title: options.title,
      description: source.description,
      jobType: source.jobType,
      status: options.status,
      salaryMin: source.salaryMin,
      salaryMax: source.salaryMax,
      isNegotiable: source.isNegotiable,
      requirements: source.requirements,
      benefits: source.benefits,
      cityId: source.cityId,
      address: source.address,
      industryId: source.industryId,
      minExperienceYears: source.minExperienceYears,
      ...(source.requirementsExtra !== null ? { requirementsExtra: source.requirementsExtra as Prisma.InputJsonValue } : {}),
      requirementsConfirmedAt: source.requirementsConfirmedAt,
      createdAt: options.publishedAt,
      submittedAt: options.publishedAt,
      publishedAt: options.publishedAt,
      listedAt: options.publishedAt,
      expiresAt: options.expiresAt,
      closedAt: options.closedAt ?? null,
      autoOutreachEnabled: false,
      autoOutreachMinScore: MIN_SCORE,
      hiringTarget: options.hiringTarget,
      autoCloseInterviewedEnabled: options.autoCloseInterviewedEnabled ?? false,
      skills: { create: source.skills.map((s) => ({ skillId: s.skillId, importance: s.importance, minYears: s.minYears })) },
      majors: { create: source.majors.map((m) => ({ majorId: m.majorId, relevance: m.relevance })) },
    },
    select: { id: true, title: true },
  });
}

async function buildOutreachJobs(mayXanh: MayXanh, dryRun: boolean): Promise<{ created: CreatedJob[]; sources: Map<OutreachJobKey, SourceJob> }> {
  const sources = new Map<OutreachJobKey, SourceJob>();
  for (const spec of OUTREACH_JOBS) {
    const source = await findSourceJob(spec.titlePattern);
    if (!source) {
      console.log(`A2: không có tin demo lớn nào khớp "${spec.titlePattern}" — bỏ tin ${spec.key}`);
      continue;
    }
    sources.set(spec.key, source);
    console.log(
      `A2: ${spec.key}: chép "${source.title}" (${source.id}, ${source.eligible} ứng viên ≥ ${MIN_SCORE} bật cho liên hệ),`
        + ` chỉ tiêu ${spec.hiringTarget} ⇒ giữ ${spec.hiringTarget * mayXanh.poolMultiplier} lời mời`,
    );
  }
  if (dryRun) return { created: [], sources };

  const created: CreatedJob[] = [];
  for (const spec of OUTREACH_JOBS) {
    const source = sources.get(spec.key);
    if (!source) continue;
    const job = await cloneJob(source.id, mayXanh, {
      title: `${SCENARIO_PREFIX}${source.title}`,
      status: "PUBLISHED",
      publishedAt: daysAgo(SCENARIO_JOB_PUBLISHED_DAYS_AGO),
      expiresAt: daysLater(SCENARIO_JOB_EXPIRES_DAYS),
      hiringTarget: spec.hiringTarget,
    });
    created.push({ key: spec.key, ...job });
  }

  // Chấm bảng điểm ngay (cùng hàm với job đêm), để A4 chọn ứng viên theo điểm và lượt tự mời có hàng chờ.
  const service = buildMatchScoreService();
  for (const job of created) {
    const started = Date.now();
    const result = await service.rescoreAll({ budgetMs: Number.POSITIVE_INFINITY, jobPostId: job.id });
    if (result.status !== "DONE" || result.jobsScored !== 1) fail(`A2: chấm điểm tin ${job.id} không xong (${JSON.stringify(result)})`);
    console.log(`A2: đã tạo và chấm "${job.title}" (${job.id}): ${result.rows} dòng điểm trong ${((Date.now() - started) / 1000).toFixed(1)} s`);
  }
  return { created, sources };
}

// ─── A4 — Hồ sơ chờ lâu (0.4) và lời mời (0.7) ──────────────────────────────

interface ApplicationPlan {
  jobPostId: string;
  candidate: PickedCandidate;
  appliedAt: Date;
  /** Các lần đổi trạng thái sau khi nộp, theo thứ tự. */
  steps: Array<{ to: ApplicationStatus; at: Date }>;
  interviewAt?: Date;
}

async function createApplication(plan: ApplicationPlan, actorUserId: string): Promise<void> {
  const finalStatus = plan.steps.at(-1)?.to ?? "PENDING";
  let from: ApplicationStatus = "PENDING";
  const history: Prisma.ApplicationStatusHistoryCreateWithoutApplicationInput[] = [
    { fromStatus: null, toStatus: "PENDING", actorId: null, createdAt: plan.appliedAt },
  ];
  for (const step of plan.steps) {
    history.push({ fromStatus: from, toStatus: step.to, actorId: actorUserId, createdAt: step.at });
    from = step.to;
  }
  await prisma.application.create({
    data: {
      jobPostId: plan.jobPostId,
      candidateId: plan.candidate.candidateId,
      cvId: plan.candidate.cvId,
      status: finalStatus,
      createdAt: plan.appliedAt,
      statusHistory: { create: history },
      ...(plan.interviewAt
        ? { interviews: { create: { scheduledAt: plan.interviewAt, mode: "ONSITE", location: "Văn phòng Mây Xanh", createdById: actorUserId } } }
        : {}),
    },
  });
}

async function buildApplications(mayXanh: MayXanh, jobs: { backendId: string | null; byKey: Map<OutreachJobKey, string> }, dryRun: boolean): Promise<void> {
  const used: string[] = [];
  if (!jobs.backendId) {
    console.log("A4: không có tin Backend kịch bản — bỏ các đơn trên tin đang tuyển");
  } else {
    for (const group of APPLICATION_GROUPS) {
      const picked = await pickCandidates({
        count: group.count,
        exclude: used,
        score: { jobPostId: jobs.backendId, min: group.minScore, max: group.maxScore },
      });
      used.push(...picked.map((c) => c.candidateId));
      const scores = picked.map((c) => c.score).join(", ");
      console.log(`A4: ${group.key}: ${picked.length}/${group.count} đơn ${group.status}, nộp ${group.appliedDaysAgo} ngày trước, điểm [${scores}]`);
      if (dryRun) continue;
      for (const candidate of picked) {
        const appliedAt = daysAgo(group.appliedDaysAgo);
        await createApplication({
          jobPostId: jobs.backendId,
          candidate,
          appliedAt,
          steps: group.status === "REVIEWING" ? [{ to: "REVIEWING", at: daysAgo(group.appliedDaysAgo - 3) }] : [],
        }, mayXanh.employerUserId);
      }
    }
  }

  // Tin đã đóng: chép tin Backend nguồn (hoặc tin đầu tiên có), ba đơn mỗi tin.
  const closedSource = await findSourceJob(OUTREACH_JOBS[0].titlePattern);
  if (!closedSource) {
    console.log("A4: không có tin nguồn cho tin đã đóng — bỏ");
  } else {
    for (const spec of CLOSED_JOBS) {
      const closedAt = daysAgo(spec.daysAgo);
      const picked = await pickCandidates({ count: 3, exclude: used });
      used.push(...picked.map((c) => c.candidateId));
      console.log(`A4: tin đã đóng ${spec.daysAgo} ngày: ${picked.length}/3 đơn (Chờ duyệt, Đang xem xét, đã phỏng vấn) ⇒ lượt 8h30 đóng ${spec.expectedClosed}`);
      if (dryRun || picked.length < 3) continue;
      const job = await cloneJob(closedSource.id, mayXanh, {
        title: `${SCENARIO_PREFIX}Tin đã đóng ${spec.daysAgo} ngày — ${closedSource.title}`,
        status: "CLOSED",
        publishedAt: daysAgo(30, closedAt),
        expiresAt: daysLater(30, closedAt),
        closedAt,
        hiringTarget: 1,
        autoCloseInterviewedEnabled: true,
      });
      const [pending, reviewing, interviewed] = picked as [PickedCandidate, PickedCandidate, PickedCandidate];
      const appliedAt = daysAgo(10, closedAt);
      await createApplication({ jobPostId: job.id, candidate: pending, appliedAt, steps: [] }, mayXanh.employerUserId);
      await createApplication({
        jobPostId: job.id, candidate: reviewing, appliedAt, steps: [{ to: "REVIEWING", at: daysAgo(8, closedAt) }],
      }, mayXanh.employerUserId);
      await createApplication({
        jobPostId: job.id,
        candidate: interviewed,
        appliedAt,
        steps: [
          { to: "REVIEWING", at: daysAgo(8, closedAt) },
          { to: "SHORTLISTED", at: daysAgo(6, closedAt) },
          { to: "INTERVIEWING", at: daysAgo(5, closedAt) },
        ],
        interviewAt: daysAgo(3, closedAt),
      }, mayXanh.employerUserId);
    }
  }

  // 0.7 — lời mời tay đang chờ cho ứng viên trưng bày, gửi hôm qua để không chiếm hạn mức / trần hôm nay.
  const showcase = await prisma.candidate.findFirst({ where: { user: { email: SHOWCASE_CANDIDATE_EMAIL } }, select: { id: true } });
  const inviteJobIds = SHOWCASE_INVITE_JOBS.map((key) => jobs.byKey.get(key)).filter((id): id is string => Boolean(id));
  if (!showcase) {
    console.log(`A4: không thấy ứng viên trưng bày ${SHOWCASE_CANDIDATE_EMAIL} — bỏ lời mời 0.7`);
    return;
  }
  console.log(`A4: ${inviteJobIds.length || SHOWCASE_INVITE_JOBS.length} lời mời đang chờ cho ứng viên trưng bày (đăng nhập ${SHOWCASE_CANDIDATE_EMAIL})`);
  if (dryRun) return;
  const sentAt = daysAgo(1);
  for (const jobPostId of inviteJobIds) {
    const score = await prisma.jobCandidateMatchScore.findUnique({
      where: { jobPostId_candidateId: { jobPostId, candidateId: showcase.id } },
      select: { score: true, weightsVersion: true },
    });
    await prisma.candidateOutreachInvitation.create({
      data: {
        companyId: MAY_XANH_COMPANY_ID,
        employerId: mayXanh.employerId,
        jobPostId,
        candidateId: showcase.id,
        status: "PENDING",
        source: "MANUAL",
        createdAt: sentAt,
        expiresAt: daysLater(INVITATION_EXPIRY_DAYS, sentAt),
        matchScore: score?.score ?? null,
        matchWeightsVersion: score?.weightsVersion ?? null,
      },
    });
  }
}

// ─── A6 — Bảng sẵn sàng ─────────────────────────────────────────────────────

interface Check {
  ok: boolean;
  item: string;
  detail: string;
  fix?: string;
}

async function readUsage(): Promise<OutreachUsage | null> {
  // Hạn mức lời mời/ngày đếm ở Redis (CandidateOutreachRateLimitService), chỉ đọc.
  const { CandidateOutreachRateLimitService } = await import("../src/modules/candidate-outreach/candidate-outreach-rate-limit.service");
  try {
    return await new CandidateOutreachRateLimitService({ redis: await getRedis() }).getUsage(MAY_XANH_COMPANY_ID);
  } catch {
    return null;
  }
}

async function readinessChecks(days: number): Promise<Check[]> {
  const checks: Check[] = [];
  const add = (check: Check) => checks.push(check);

  add({
    ok: process.env.DEV_SKIP_EMAIL_SENDING === "true",
    item: "Chặn email",
    detail: `DEV_SKIP_EMAIL_SENDING=${process.env.DEV_SKIP_EMAIL_SENDING ?? "(chưa đặt)"}`,
    fix: "Đặt DEV_SKIP_EMAIL_SENDING=true trong .env rồi khởi động lại server",
  });

  // A1 — kiểm "không tin nào hết hạn trong tuần demo". Không so với đúng `days` ngày: A1 dời tới
  // mốc lúc chạy + `days`, nên chỉ vài phút sau mọi tin đã dời đều rơi vào cửa sổ `days` ngày.
  const safeDays = Math.min(DEMO_WEEK_DAYS, days);
  const [expiry] = await prisma.$queryRaw<Array<{ soon: number; unscored: number }>>(Prisma.sql`
    SELECT COUNT(*) FILTER (WHERE j."expiresAt" < ${daysLater(safeDays)})::int AS "soon",
           COUNT(*) FILTER (WHERE j."matchScoresAt" IS NULL)::int AS "unscored"
    FROM job_posts j JOIN employers e ON e."id" = j."employerId" JOIN users u ON u."id" = e."userId"
    WHERE j."status" = 'PUBLISHED' AND u."email" LIKE ${`%@${LARGE_DEMO_DOMAIN}`}
  `);
  add({
    ok: (expiry?.soon ?? 0) === 0,
    item: "A1 hạn tin",
    detail: `${expiry?.soon ?? 0} tin demo lớn đang hiển thị hết hạn trong ${safeDays} ngày tới`,
    fix: "npm run prepare-demo --workspace=apps/server -- --only expiry",
  });
  add({
    ok: (expiry?.unscored ?? 0) === 0,
    item: "A1 bảng điểm",
    detail: `${expiry?.unscored ?? 0} tin demo lớn đang hiển thị chưa có bảng điểm`,
    fix: "npm run rescore-match-scores --workspace=apps/server (hoặc chờ job đêm 03:30)",
  });

  // A2
  const mayXanh = await loadMayXanh();
  const usage = await readUsage();
  const autoLimit = mayXanh.dailyQuota === null ? 0 : autoDailyLimit(mayXanh.dailyQuota, mayXanh.sharePercent);
  const autoRemaining = mayXanh.dailyQuota === null || !usage ? null : autoRunRemaining(mayXanh.dailyQuota, autoLimit, usage);
  add({
    ok: mayXanh.dailyQuota !== null && autoLimit > 0,
    item: "Mây Xanh gói",
    detail: mayXanh.dailyQuota === null
      ? "không có gói ACTIVE còn hạn"
      : `hạn mức ${mayXanh.dailyQuota}/ngày, H = ${mayXanh.poolMultiplier}, tỉ lệ tự động ${mayXanh.sharePercent}% ⇒ ${autoLimit} lời mời tự động/ngày; gói hết hạn ${vnDate(mayXanh.subscriptionEnd)}`,
    fix: "Gia hạn gói Doanh nghiệp cho Mây Xanh (chạy lại seed-large-demo hoặc mua gói trên web)",
  });

  const jobs = await scenarioJobs();
  const openJobs = jobs.filter((job) => job.status === "PUBLISHED");
  let pools = 0;
  for (const job of openJobs) {
    const target = job.hiringTarget * mayXanh.poolMultiplier;
    pools += target;
    const queue = await autoOutreachRepository.findScoredQueue(job.id, MIN_SCORE, 1_000);
    const counts = await autoOutreachRepository.countJob(job.id);
    const active = counts.pending + counts.acceptedInvitations;
    add({
      ok: job.matchScoresAt !== null && queue.length >= target - active,
      item: `A2 ${job.title.slice(SCENARIO_PREFIX.length, SCENARIO_PREFIX.length + 40)}`,
      detail: `${queue.length} ứng viên ≥ ${MIN_SCORE} còn mời được; giữ ${active}/${target} lời mời; tự mời ${job.autoOutreachEnabled ? "ĐANG BẬT" : "tắt (bật lúc demo)"}`,
      fix: job.matchScoresAt === null ? "Tin chưa chấm điểm: chạy lại --only jobs" : "Hạ chỉ tiêu của tin hoặc chọn tin nguồn khác",
    });
  }
  if (openJobs.length === 0) {
    add({ ok: false, item: "A2 tin tự mời", detail: "chưa có tin kịch bản", fix: "npm run prepare-demo --workspace=apps/server" });
  }
  add({
    ok: autoRemaining !== null && autoRemaining >= pools,
    item: "A2 lượt tự động hôm nay",
    detail: autoRemaining === null
      ? "không đọc được bộ đếm hạn mức (Redis)"
      : `còn ${autoRemaining} lượt (đã dùng ${usage!.total}, tự động ${usage!.auto}); bật cả ${openJobs.length} tin cần ${pools}`,
    fix: "Bộ đếm về 0 lúc 7h sáng (0h UTC); hoặc chỉ bật một vài tin lúc demo",
  });
  const [capped] = await prisma.$queryRaw<Array<{ n: number }>>(Prisma.sql`
    SELECT COUNT(*)::int AS "n" FROM (
      SELECT r."candidateId" FROM candidate_outreach_invitations r
      WHERE r."createdAt" >= date_trunc('day', now() AT TIME ZONE 'UTC') AT TIME ZONE 'UTC'
      GROUP BY r."candidateId" HAVING COUNT(*) >= 10) x
  `);
  add({ ok: true, item: "A2 ứng viên chạm trần", detail: `${capped?.n ?? 0} ứng viên đã nhận đủ 10 lời mời hôm nay (bị bỏ qua khi tự mời)` });
  const [digest] = await prisma.$queryRaw<Array<{ pairs: number; candidates: number }>>(Prisma.sql`
    SELECT COUNT(*)::int AS "pairs", COUNT(DISTINCT a."candidateId")::int AS "candidates"
    FROM job_alerts a JOIN candidates c ON c."id" = a."candidateId" JOIN users u ON u."id" = c."userId"
    WHERE a."emailedAt" IS NULL AND u."email" LIKE ${`%@${LARGE_DEMO_DOMAIN}`}
  `);
  add({
    ok: (digest?.pairs ?? 0) > 0,
    item: "Email gộp (0.5)",
    detail: `${digest?.pairs ?? 0} cặp ứng viên–tin chờ gộp, của ${digest?.candidates ?? 0} ứng viên bộ demo lớn`,
    fix: "Chạy lại --only jobs (mở lại email gộp đã xét); vẫn 0 thì chạy simulate-inflow để có cặp mới",
  });

  // A4 — đơn trên tin đang tuyển chỉ nằm ở tin Backend kịch bản (tin đang tuyển có nhiều đơn nhất).
  const backend = [...openJobs].sort((a, b) => b._count.applications - a._count.applications)[0];
  if (backend) {
    const autoReview = await automationRepository.findAutoReviewTargets({ jobPostId: backend.id }, 1_000);
    const [reject] = await prisma.$queryRaw<Array<{ n: number }>>(Prisma.sql`
      SELECT COUNT(*)::int AS "n" FROM applications a
      JOIN job_posts j ON j."id" = a."jobPostId"
      JOIN job_candidate_match_scores s ON s."jobPostId" = a."jobPostId" AND s."candidateId" = a."candidateId"
      WHERE a."jobPostId" = ${backend.id} AND a."status" = 'PENDING'
        AND s."score" < ${effectiveRejectThreshold(MIN_SCORE, 50)}
    `);
    const expected = APPLICATION_GROUPS.find((g) => g.key === "autoReview")!.count;
    add({
      ok: autoReview.length >= expected,
      item: "A4 tự chuyển",
      detail: `${autoReview.length} đơn Chờ duyệt ≥ ${MIN_SCORE} sẽ tự chuyển "Đang xem xét" ở lượt 8h30; ${reject?.n ?? 0} đơn trong nhóm đề xuất từ chối`,
      fix: "Chạy lại --only jobs",
    });
  }
  const closedJobs = jobs.filter((job) => job.status === "CLOSED");
  let closeTargets = 0;
  for (const job of closedJobs) closeTargets += (await automationRepository.findCloseTargets({ jobPostId: job.id }, 1_000)).length;
  const expectedClose = CLOSED_JOBS.reduce((sum, spec) => sum + spec.expectedClosed, 0);
  add({
    ok: closedJobs.length === CLOSED_JOBS.length && closeTargets === expectedClose,
    item: "A4 tự đóng",
    detail: `${closedJobs.length} tin kịch bản đã đóng, ${closeTargets}/${expectedClose} đơn tới hạn đóng ở lượt 8h30`,
    fix: "Chạy lại --only jobs",
  });
  const [backlog] = await automationRepository.backlogByCompany({ companyId: MAY_XANH_COMPANY_ID });
  add({
    ok: (backlog?.pendingStale ?? 0) > 0 && (backlog?.reviewingStale ?? 0) > 0,
    item: "A4 nhắc thứ Hai",
    detail: backlog
      ? `Mây Xanh: ${backlog.pendingStale} Chờ duyệt và ${backlog.reviewingStale} Đang xem xét đứng yên > 7 ngày, ${backlog.closingSoon} sắp tự đóng`
      : "Mây Xanh không có hồ sơ tồn",
    fix: "Chạy lại --only jobs",
  });
  const reminded = await prisma.notification.count({ where: { dedupeKey: { in: await demoWeeklyReminderKeys(MAY_XANH_COMPANY_ID) } } });
  add({
    ok: reminded === 0,
    item: "A4 lượt nhắc tuần này",
    detail: reminded === 0
      ? `Mây Xanh chưa được nhắc trong tuần từ ${vnDate(new Date(`${vnWeekKey(now)}T00:00:00+07:00`))}`
      : `Mây Xanh đã có ${reminded} thông báo nhắc tuần này, bấm nhắc sẽ ra 0`,
    fix: "Chạy lại --only jobs (xoá thông báo nhắc tuần này)",
  });
  const invitations = await prisma.candidateOutreachInvitation.count({
    where: { status: "PENDING", expiresAt: { gt: now }, jobPost: { title: { startsWith: SCENARIO_PREFIX } }, candidate: { user: { email: SHOWCASE_CANDIDATE_EMAIL } } },
  });
  add({
    ok: invitations >= 2,
    item: "A4 lời mời (0.7)",
    detail: `${invitations} lời mời đang chờ cho ${SHOWCASE_CANDIDATE_EMAIL}`,
    fix: "Chạy lại --only jobs",
  });

  // A3, A5
  const matchDemo = await prisma.company.count({ where: { name: MATCH_DEMO_COMPANY_NAME } });
  add({
    ok: matchDemo > 0,
    item: "A3 bộ đánh giá",
    detail: matchDemo > 0 ? `còn "${MATCH_DEMO_COMPANY_NAME}"` : `không còn "${MATCH_DEMO_COMPANY_NAME}"`,
    fix: "Báo chủ dự án (không tự seed lại)",
  });
  const quality = await qualityStatus(prisma, SCENARIO_PREFIX);
  add({
    ok: quality.inDb === quality.total && quality.scored === quality.total,
    item: "A5 tin kiểm duyệt",
    detail: `${quality.inDb}/${quality.total} tin đã gửi, ${quality.pending} đang chờ duyệt, ${quality.scored} có điểm chất lượng`,
    fix: "Bật server (cổng 8080) rồi chạy --only quality",
  });
  return checks;
}

function printChecks(checks: Check[]): void {
  console.log("\nBảng sẵn sàng (A6):");
  for (const check of checks) {
    console.log(`  ${check.ok ? "ĐẠT " : "CHƯA"}  ${check.item}: ${check.detail}`);
    if (!check.ok && check.fix) console.log(`        ⇒ ${check.fix}`);
  }
  const missing = checks.filter((check) => !check.ok).length;
  console.log(missing === 0 ? "Mọi mục đều đạt." : `${missing} mục chưa đạt.`);
}

// ─── Chạy ───────────────────────────────────────────────────────────────────

async function buildJobs(dryRun: boolean): Promise<void> {
  const mayXanh = await loadMayXanh();
  const { created, sources } = await buildOutreachJobs(mayXanh, dryRun);
  const byKey = new Map(created.map((job) => [job.key, job.id] as const));
  // Dry-run: chưa có tin kịch bản ⇒ ước lượng đơn theo bảng điểm của tin nguồn Backend.
  const backendId = dryRun ? sources.get("backend")?.id ?? null : byKey.get("backend") ?? null;
  if (dryRun) console.log("A4 (ước lượng theo điểm của tin nguồn):");
  await buildApplications(mayXanh, { backendId, byKey }, dryRun);
}

/** Đưa các lượt tự động về như chưa tập: hạn mức lời mời, nhắc tuần, email gộp. */
async function resetAutomationRuns(dryRun: boolean): Promise<void> {
  await giveBackOutreachQuota(dryRun);
  await resetWeeklyReminder(dryRun);
  await resetJobAlertDigest(dryRun);
}

async function main(): Promise<void> {
  const args = parseArgs(process.argv.slice(2));
  if (process.env.NODE_ENV === "production") fail("NODE_ENV=production — script dữ liệu kịch bản không chạy trên production");
  if (args.mode === "report") {
    // A3 chỉ đọc (trừ embedding còn thiếu); A5 đọc điểm đã chấm lúc gửi duyệt.
    await writeMatchingReport(prisma, SCENARIO_PREFIX);
    await writeQualityReport(prisma, SCENARIO_PREFIX);
    return;
  }
  if (args.mode === "reset") {
    await resetAutomationRuns(args.dryRun);
    await reset(args.dryRun);
    return;
  }
  if (args.dryRun) console.log("--dry-run: chỉ đọc, không ghi.\n");

  const run = (part: Part) => args.only === null || args.only === part;
  // Trả lại lượt trước khi `reset` xoá lời mời kịch bản (phải đếm chúng trước).
  if (args.only === null || args.only === "jobs") await resetAutomationRuns(args.dryRun);
  if (args.only === null) await reset(args.dryRun);
  else if (args.only === "jobs" || args.only === "quality") await reset(args.dryRun, args.only);
  if (run("expiry")) await extendExpiry(args.days, args.dryRun);
  if (run("jobs")) await buildJobs(args.dryRun);
  if (run("quality")) {
    try {
      await submitQualityCases(prisma, { titlePrefix: SCENARIO_PREFIX, baseUrl: BASE_URL, dryRun: args.dryRun });
    } catch (error) {
      // Lần chạy đủ vẫn dựng xong các phần khác khi server tắt; `--only quality` thì báo lỗi.
      if (args.only === "quality") throw error;
      console.log(`A5: bỏ qua — ${error instanceof Error ? error.message : String(error)}`);
    }
  }
  if (run("check")) printChecks(await readinessChecks(args.days));
}

main()
  .catch((error: unknown) => {
    console.error(error instanceof Error ? error.message : error);
    process.exitCode = 1;
  })
  .finally(async () => {
    redisClient?.disconnect();
    await prisma.$disconnect();
  });
