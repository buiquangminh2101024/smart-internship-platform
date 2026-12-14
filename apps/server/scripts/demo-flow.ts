// Đặt lại dữ liệu cho luồng demo phản biện 18/12 — docs/06-backend/demo-scenarios/PHAN_BIEN_18-12.md mục 7.
//
//   npm run demo-flow --workspace=apps/server -- --snapshot [--dry-run]
//       chụp hồ sơ ban đầu (kỹ năng, trường cá nhân, CV mặc định) của các ứng viên trong danh sách,
//       ghi scripts/data/demo-flow/snapshot.json. Chỉ đọc DB. Chụp lúc hồ sơ còn sạch (chưa tập).
//   npm run demo-flow --workspace=apps/server -- --reset-candidate <email> [--clear-cv-quota] [--dry-run]
//       đưa hồ sơ ứng viên về bản chụp: xoá học vấn / kinh nghiệm / dự án / chứng chỉ / giải thưởng
//       và CV không do seed tạo (id không bắt đầu "clargedemo"), trả kỹ năng + trường cá nhân + CV
//       mặc định, đánh dấu chấm lại điểm. --clear-cv-quota xoá bộ đếm "Phân tích CV" tuần/tháng
//       của đúng tài khoản đó (không đụng bộ đếm toàn hệ thống).
//   npm run demo-flow --workspace=apps/server -- --drafts [--rehearsal] [--dry-run]
//       tạo hai tin nháp của tuyendung-mayxanh: tin Frontend (bật tự mời, ngưỡng 80, cần tuyển 2)
//       và tin có thu phí (ca bất thường). --rehearsal thêm tiền tố "[Kịch bản] " để
//       `prepare-demo --only jobs` dọn được sau buổi tập.
//
// Tin, đơn, lời mời, lịch phỏng vấn của buổi tập và lượt tự mời trong ngày: dùng `prepare-demo --only jobs`.
//
// DB và Redis trong .env của máy Minh cũng là của minhbqinternhub.xyz: mọi lệnh ghi thẳng lên
// production. Script chỉ đụng các email trong CANDIDATE_EMAILS và EMPLOYER_EMAIL.
import fs from "node:fs";
import path from "node:path";
import { Prisma, PrismaClient, type Gender } from "@prisma/client";
import { userMonthKey, userWeekKey } from "../src/modules/cv/cv-extraction-rate-limit.service";
import { LiveRescoreRepository } from "../src/modules/live-rescore/live-rescore.repository";

// ─── Hằng số ────────────────────────────────────────────────────────────────

/** Ứng viên dùng để quay video / phản biện (frontend-3) và để tập (frontend-7, frontend-8). */
const CANDIDATE_EMAILS = [
  "uv-frontend-3@large-demo.local",
  "uv-frontend-7@large-demo.local",
  "uv-frontend-8@large-demo.local",
] as const;
const EMPLOYER_EMAIL = "tuyendung-mayxanh@large-demo.local";
const MAY_XANH_COMPANY_ID = "clargedemocompmayxanhtech";
/** Mọi dòng do seed-large-demo tạo có id bắt đầu bằng tiền tố này. */
const SEED_ID_PREFIX = "clargedemo";
const REHEARSAL_PREFIX = "[Kịch bản] ";
const SNAPSHOT_FILE = path.join(__dirname, "data", "demo-flow", "snapshot.json");
const DAY_MS = 24 * 60 * 60 * 1000;

interface DraftSpec {
  key: string;
  title: string;
  description: string;
  requirements: string;
  benefits: string;
  address: string;
  salaryMin: number;
  salaryMax: number;
  skills: string[];
  hiringTarget: number;
  autoOutreachEnabled: boolean;
}

/** Nội dung theo bản đề xuất của Lưu Văn Phát (Frontend) và tin "[Kiểm AD-29] … có phí đào tạo" (thu phí). */
const DRAFTS: DraftSpec[] = [
  {
    key: "frontend",
    title: "Thực tập sinh Frontend Developer (React / Next.js)",
    description:
      "Tham gia phát triển giao diện người dùng (UI/UX) cho các ứng dụng web thương mại điện tử và quản lý doanh nghiệp bằng React, Next.js và TypeScript. Phối hợp cùng đội ngũ Backend tích hợp RESTful API và tối ưu hiệu năng hiển thị đa thiết bị (Responsive).",
    requirements: [
      "- Sinh viên năm cuối hoặc mới tốt nghiệp chuyên ngành Kỹ thuật phần mềm, Công nghệ thông tin.",
      "- Có kiến thức vững về JavaScript, TypeScript, HTML5, CSS3.",
      "- Đã từng làm dự án thực tế với React, Next.js, Tailwind CSS hoặc shadcn/ui.",
      "- Biết sử dụng RESTful API, Axios, Git và GitHub để làm việc nhóm.",
      "- Có chứng chỉ tiếng Anh (TOEIC >= 500) là một lợi thế.",
    ].join("\n"),
    benefits: [
      "- Phụ cấp thực tập hàng tháng, được mentor hướng dẫn trực tiếp 1-1.",
      "- Cơ hội trở thành nhân viên chính thức sau kỳ thực tập.",
    ].join("\n"),
    address: "Tầng 5, Tòa nhà TechHub, Quận 1, TP. Hồ Chí Minh",
    salaryMin: 4_000_000,
    salaryMax: 6_000_000,
    // Chỉ một kỹ năng để lưu nháp; lúc demo bấm "Phân tích yêu cầu bằng AI" để bóc thêm.
    skills: ["React"],
    hiringTarget: 2,
    autoOutreachEnabled: true,
  },
  {
    key: "fee",
    title: "Thực tập sinh Backend Node.js",
    description:
      "Tham gia nhóm phát triển API cho nền tảng quản lý bán hàng: viết endpoint mới bằng Node.js và TypeScript, viết test, sửa lỗi theo ticket và tham gia review code hằng ngày. Được người hướng dẫn kèm 1-1 trong 3 tháng, làm theo Scrum hai tuần một sprint, trình bày kết quả ở buổi demo cuối sprint cùng cả nhóm sản phẩm.",
    requirements: "Sinh viên năm 3, năm 4 ngành CNTT; biết JavaScript hoặc TypeScript, hiểu cơ bản về REST API và SQL.",
    benefits:
      "Phụ cấp 4–5 triệu/tháng, laptop làm việc, xác nhận thực tập, cơ hội lên nhân viên chính thức. Ứng viên đóng phí đào tạo 500.000đ trước khi nhận việc.",
    address: "Tầng 8, toà nhà Mây Xanh, 12 Nguyễn Huệ, Quận 1, TP. Hồ Chí Minh",
    salaryMin: 4_000_000,
    salaryMax: 5_000_000,
    skills: ["Node.js", "JavaScript", "Express", "PostgreSQL"],
    hiringTarget: 1,
    autoOutreachEnabled: false,
  },
];

// ─── Tham số ────────────────────────────────────────────────────────────────

type Command =
  | { kind: "snapshot" }
  | { kind: "reset-candidate"; email: string; clearCvQuota: boolean }
  | { kind: "drafts"; rehearsal: boolean };

function fail(message: string): never {
  throw new Error(message);
}

function parseArgs(argv: readonly string[]): { command: Command; dryRun: boolean } {
  let command: Command | null = null;
  let dryRun = false;
  let clearCvQuota = false;
  let rehearsal = false;
  const setCommand = (next: Command) => {
    if (command) fail("Mỗi lần chỉ chạy một lệnh: --snapshot, --reset-candidate hoặc --drafts");
    command = next;
  };
  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i]!;
    if (arg === "--dry-run") dryRun = true;
    else if (arg === "--clear-cv-quota") clearCvQuota = true;
    else if (arg === "--rehearsal") rehearsal = true;
    else if (arg === "--snapshot") setCommand({ kind: "snapshot" });
    else if (arg === "--drafts") setCommand({ kind: "drafts", rehearsal: false });
    else if (arg === "--reset-candidate") {
      const raw = argv[++i] ?? fail("--reset-candidate cần email, vd. uv-frontend-7@large-demo.local");
      const email = raw.includes("@") ? raw : `${raw}@large-demo.local`;
      if (!(CANDIDATE_EMAILS as readonly string[]).includes(email)) {
        fail(`Chỉ đặt lại được: ${CANDIDATE_EMAILS.join(", ")}`);
      }
      setCommand({ kind: "reset-candidate", email, clearCvQuota: false });
    } else fail(`Tham số lạ: ${arg}`);
  }
  const chosen = command as Command | null;
  if (!chosen) fail("Cần một lệnh: --snapshot, --reset-candidate <email> hoặc --drafts");
  if (clearCvQuota && chosen.kind !== "reset-candidate") fail("--clear-cv-quota chỉ đi với --reset-candidate");
  if (rehearsal && chosen.kind !== "drafts") fail("--rehearsal chỉ đi với --drafts");
  if (chosen.kind === "reset-candidate") chosen.clearCvQuota = clearCvQuota;
  if (chosen.kind === "drafts") chosen.rehearsal = rehearsal;
  return { command: chosen, dryRun };
}

// ─── Hạ tầng ────────────────────────────────────────────────────────────────

const prisma = new PrismaClient();

/** Nạp Redis khi cần (import là mở kết nối), đóng ở cuối `main`. */
let redisClient: (typeof import("../src/infrastructure/redis"))["redis"] | null = null;
async function getRedis() {
  if (!redisClient) redisClient = (await import("../src/infrastructure/redis")).redis;
  return redisClient;
}

// ─── Bản chụp hồ sơ ─────────────────────────────────────────────────────────

interface CandidateSnapshot {
  candidateId: string;
  userId: string;
  fullName: string | null;
  headline: string | null;
  bio: string | null;
  phone: string | null;
  dateOfBirth: string | null;
  gender: Gender | null;
  cityId: string | null;
  defaultCvId: string | null;
  skills: Array<{ skillId: string; name: string; yearsOfExperience: number }>;
}

interface SnapshotFile {
  takenAt: string;
  candidates: Record<string, CandidateSnapshot>;
}

async function findCandidate(email: string) {
  const user = await prisma.user.findUnique({
    where: { email },
    select: {
      id: true,
      candidate: {
        select: {
          id: true, fullName: true, headline: true, bio: true, phone: true, dateOfBirth: true, gender: true, cityId: true,
          skills: { select: { skillId: true, yearsOfExperience: true, skill: { select: { name: true } } } },
          cvs: { select: { id: true, isDefault: true } },
        },
      },
    },
  });
  if (!user?.candidate) fail(`Không tìm thấy ứng viên ${email}`);
  return { userId: user.id, candidate: user.candidate };
}

/** Các bảng mà "Lưu vào hồ sơ" thêm dòng mới (candidate-cv-import.service.ts). */
async function countNonSeedRows(candidateId: string) {
  const where = { candidateId, NOT: { id: { startsWith: SEED_ID_PREFIX } } };
  const [educations, workExperiences, projects, certificates, awards, cvs] = await Promise.all([
    prisma.education.count({ where }),
    prisma.workExperience.count({ where }),
    prisma.project.count({ where }),
    prisma.certificate.count({ where }),
    prisma.award.count({ where }),
    prisma.cv.count({ where }),
  ]);
  return { educations, workExperiences, projects, certificates, awards, cvs };
}

async function snapshot(dryRun: boolean): Promise<void> {
  const result: SnapshotFile = { takenAt: new Date().toISOString(), candidates: {} };
  for (const email of CANDIDATE_EMAILS) {
    const { userId, candidate } = await findCandidate(email);
    const extra = await countNonSeedRows(candidate.id);
    const extraTotal = Object.values(extra).reduce((sum, n) => sum + n, 0);
    if (extraTotal > 0) {
      console.log(`! ${email}: đã có ${extraTotal} dòng không do seed tạo (${JSON.stringify(extra)}) — hồ sơ có thể đã bị sửa khi tập.`);
    }
    result.candidates[email] = {
      candidateId: candidate.id,
      userId,
      fullName: candidate.fullName,
      headline: candidate.headline,
      bio: candidate.bio,
      phone: candidate.phone,
      dateOfBirth: candidate.dateOfBirth?.toISOString() ?? null,
      gender: candidate.gender,
      cityId: candidate.cityId,
      defaultCvId: candidate.cvs.find((cv) => cv.isDefault)?.id ?? null,
      skills: candidate.skills
        .map((row) => ({ skillId: row.skillId, name: row.skill.name, yearsOfExperience: row.yearsOfExperience }))
        .sort((a, b) => a.name.localeCompare(b.name)),
    };
    console.log(`${email}: ${candidate.skills.length} kỹ năng (${result.candidates[email]!.skills.map((s) => s.name).join(", ")})`);
  }
  if (dryRun) {
    console.log(`(dry-run) Không ghi ${path.relative(process.cwd(), SNAPSHOT_FILE)}`);
    return;
  }
  if (fs.existsSync(SNAPSHOT_FILE)) console.log(`Ghi đè bản chụp cũ.`);
  fs.mkdirSync(path.dirname(SNAPSHOT_FILE), { recursive: true });
  fs.writeFileSync(SNAPSHOT_FILE, `${JSON.stringify(result, null, 2)}\n`, "utf8");
  console.log(`Đã ghi ${path.relative(process.cwd(), SNAPSHOT_FILE)}`);
}

function readSnapshot(email: string): CandidateSnapshot {
  if (!fs.existsSync(SNAPSHOT_FILE)) fail("Chưa có bản chụp: chạy --snapshot trước (lúc hồ sơ còn sạch)");
  const file = JSON.parse(fs.readFileSync(SNAPSHOT_FILE, "utf8")) as SnapshotFile;
  return file.candidates[email] ?? fail(`Bản chụp không có ${email}: chạy lại --snapshot`);
}

// ─── Đặt lại một ứng viên ───────────────────────────────────────────────────

async function resetCandidate(email: string, clearCvQuota: boolean, dryRun: boolean): Promise<void> {
  const snap = readSnapshot(email);
  const { userId, candidate } = await findCandidate(email);
  if (candidate.id !== snap.candidateId) fail(`${email}: id ứng viên khác bản chụp (DB đã seed lại?) — chạy lại --snapshot`);

  const extra = await countNonSeedRows(candidate.id);
  const newCvs = await prisma.cv.findMany({
    where: { candidateId: candidate.id, NOT: { id: { startsWith: SEED_ID_PREFIX } } },
    select: { id: true, fileName: true, _count: { select: { applications: true } } },
  });
  const deletableCvIds = newCvs.filter((cv) => cv._count.applications === 0).map((cv) => cv.id);
  const cvsInUse = newCvs.filter((cv) => cv._count.applications > 0);

  const current = new Map(candidate.skills.map((row) => [row.skillId, row.skill.name]));
  const original = new Map(snap.skills.map((row) => [row.skillId, row.name]));
  const added = [...current].filter(([id]) => !original.has(id)).map(([, name]) => name);
  const removed = [...original].filter(([id]) => !current.has(id)).map(([, name]) => name);

  console.log(`${email}:`);
  console.log(`  kỹ năng: thêm khi tập [${added.join(", ") || "—"}], bị gỡ [${removed.join(", ") || "—"}] → trả về ${snap.skills.length} kỹ năng ban đầu`);
  console.log(
    `  dòng thêm khi tập: ${extra.educations} học vấn, ${extra.workExperiences} kinh nghiệm, ${extra.projects} dự án, `
      + `${extra.certificates} chứng chỉ, ${extra.awards} giải thưởng`,
  );
  console.log(`  CV tải lên khi tập: ${newCvs.length} (xoá ${deletableCvIds.length})`);
  if (cvsInUse.length > 0) {
    console.log(
      `  ! ${cvsInUse.length} CV đang gắn với đơn ứng tuyển nên giữ lại (${cvsInUse.map((cv) => cv.fileName).join(", ")}). `
        + `Nếu đơn nằm trên tin "[Kịch bản]", chạy prepare-demo --only jobs trước rồi đặt lại lần nữa.`,
    );
  }

  if (!dryRun) {
    const notSeed = { candidateId: candidate.id, NOT: { id: { startsWith: SEED_ID_PREFIX } } };
    await prisma.$transaction(async (tx) => {
      await tx.education.deleteMany({ where: notSeed });
      await tx.workExperience.deleteMany({ where: notSeed });
      await tx.project.deleteMany({ where: notSeed });
      await tx.certificate.deleteMany({ where: notSeed });
      await tx.award.deleteMany({ where: notSeed });
      if (deletableCvIds.length > 0) await tx.cv.deleteMany({ where: { id: { in: deletableCvIds } } });

      await tx.candidateSkill.deleteMany({ where: { candidateId: candidate.id } });
      await tx.candidateSkill.createMany({
        data: snap.skills.map((row) => ({ candidateId: candidate.id, skillId: row.skillId, yearsOfExperience: row.yearsOfExperience })),
      });

      await tx.candidate.update({
        where: { id: candidate.id },
        data: {
          fullName: snap.fullName,
          headline: snap.headline,
          bio: snap.bio,
          phone: snap.phone,
          dateOfBirth: snap.dateOfBirth ? new Date(snap.dateOfBirth) : null,
          gender: snap.gender,
          cityId: snap.cityId,
        },
      });
      await tx.cv.updateMany({ where: { candidateId: candidate.id }, data: { isDefault: false } });
      if (snap.defaultCvId) await tx.cv.updateMany({ where: { id: snap.defaultCvId }, data: { isDefault: true } });
    }, { timeout: 30_000 });
    // Cùng dấu với lúc ứng viên sửa hồ sơ: lượt chấm lại (cron 15 phút, hoặc Admin "Chạy ngay"
    // → Chấm lại ứng viên đã sửa hồ sơ) chấm lại điểm với mọi tin.
    await new LiveRescoreRepository({ prisma }).markCandidates([candidate.id]);
    console.log(`  Đã đặt lại. Điểm phù hợp về như cũ sau lượt chấm lại kế tiếp (≤ 15 phút, hoặc Admin "Chạy ngay" → Chấm lại ứng viên đã sửa hồ sơ).`);
  }

  if (clearCvQuota) {
    const redis = await getRedis();
    const keys = [userWeekKey(userId), userMonthKey(userId)];
    const values = await Promise.all(keys.map((key) => redis.get(key)));
    console.log(`  Bộ đếm "Phân tích CV": tuần ${values[0] ?? 0}/5, tháng ${values[1] ?? 0}/15 → ${dryRun ? "(dry-run) không xoá" : "xoá"}`);
    if (!dryRun) await redis.del(...keys);
  }
  if (dryRun) console.log("(dry-run) Không ghi gì.");
}

// ─── Tin nháp ───────────────────────────────────────────────────────────────

async function createDrafts(rehearsal: boolean, dryRun: boolean): Promise<void> {
  const employer = await prisma.employer.findFirst({
    where: { user: { email: EMPLOYER_EMAIL }, companyId: MAY_XANH_COMPANY_ID },
    select: { id: true },
  }) ?? fail(`Không tìm thấy nhà tuyển dụng ${EMPLOYER_EMAIL} của Mây Xanh`);
  const city = await prisma.city.findFirst({ where: { name: "TP. Hồ Chí Minh" }, select: { id: true } }) ?? fail("Không tìm thấy TP. Hồ Chí Minh");
  const industry = await prisma.industry.findFirst({ where: { name: "Công nghệ thông tin" }, select: { id: true } })
    ?? fail("Không tìm thấy ngành Công nghệ thông tin");

  const prefix = rehearsal ? REHEARSAL_PREFIX : "";
  for (const spec of DRAFTS) {
    const title = `${prefix}${spec.title}`;
    const existing = await prisma.jobPost.findFirst({
      where: { companyId: MAY_XANH_COMPANY_ID, title, status: "DRAFT" },
      select: { id: true },
    });
    if (existing) {
      console.log(`Bỏ qua "${title}": đã có tin nháp cùng tiêu đề (${existing.id}).`);
      continue;
    }
    const skills = await prisma.skill.findMany({ where: { name: { in: spec.skills }, status: "APPROVED" }, select: { id: true, name: true } });
    const missing = spec.skills.filter((name) => !skills.some((skill) => skill.name === name));
    if (missing.length > 0) fail(`Thiếu kỹ năng trong danh mục: ${missing.join(", ")}`);

    console.log(
      `${dryRun ? "(dry-run) Sẽ tạo" : "Tạo"} tin nháp "${title}": ${spec.skills.join(", ")}; `
        + `cần tuyển ${spec.hiringTarget}; tự mời ${spec.autoOutreachEnabled ? "bật (ngưỡng 80)" : "tắt"}`,
    );
    if (dryRun) continue;
    const job = await prisma.jobPost.create({
      data: {
        companyId: MAY_XANH_COMPANY_ID,
        employerId: employer.id,
        title,
        description: spec.description,
        requirements: spec.requirements,
        benefits: spec.benefits,
        jobType: "INTERNSHIP",
        status: "DRAFT",
        salaryMin: spec.salaryMin,
        salaryMax: spec.salaryMax,
        cityId: city.id,
        industryId: industry.id,
        address: spec.address,
        expiresAt: new Date(Date.now() + 30 * DAY_MS),
        hiringTarget: spec.hiringTarget,
        autoOutreachEnabled: spec.autoOutreachEnabled,
        autoOutreachMinScore: 80,
        skills: { create: skills.map((skill) => ({ skillId: skill.id, importance: "REQUIRED" as const })) },
      },
      select: { id: true },
    });
    console.log(`  → ${job.id}`);
  }
  if (!rehearsal) {
    console.log("Tiêu đề thật (không tiền tố): prepare-demo --only jobs KHÔNG dọn các tin này.");
  }
}

// ─── main ───────────────────────────────────────────────────────────────────

async function main(): Promise<void> {
  const { command, dryRun } = parseArgs(process.argv.slice(2));
  if (command.kind === "snapshot") await snapshot(dryRun);
  else if (command.kind === "reset-candidate") await resetCandidate(command.email, command.clearCvQuota, dryRun);
  else await createDrafts(command.rehearsal, dryRun);
}

main()
  .catch((error: unknown) => {
    console.error(error instanceof Prisma.PrismaClientKnownRequestError ? `${error.code}: ${error.message}` : error instanceof Error ? error.message : error);
    process.exitCode = 1;
  })
  .finally(async () => {
    redisClient?.disconnect();
    await prisma.$disconnect();
  });
