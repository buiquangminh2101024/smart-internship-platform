// A5 — Bộ tin kiểm duyệt có nhãn (docs/06-backend/demo-scenarios/PLAN.md, AD-29).
//
// Đọc `scripts/data/demo-scenarios/quality-cases.json`, gửi từng tin qua HTTP API bằng tài khoản nhà
// tuyển dụng (tạo nháp rồi gửi duyệt) để đi đúng đường chấm điểm thật lúc gửi duyệt, rồi so vùng hệ
// thống chấm với vùng mong đợi và ghi `docs/06-backend/demo-scenarios/report-quality.md`.
//
// Công ty "chưa có lịch sử" (tiêu chí 6) được tạo thẳng bằng Prisma: tài khoản `@demo-scenario.local`,
// công ty đã xác minh, bắt buộc duyệt tin, gói Doanh nghiệp ACTIVE 90 ngày.
import type { JobQualityBand, PrismaClient } from "@prisma/client";
import bcrypt from "bcryptjs";
import { promises as fs } from "node:fs";
import path from "node:path";
import { z } from "zod";
import { QUALITY_BANDS, QUALITY_CRITERIA, QUALITY_KEYWORDS, QUALITY_PENALTIES, QUALITY_SCORE_VERSION } from "../../../src/modules/job-posts/job-quality.config";

const CASES_PATH = path.resolve(__dirname, "../../data/demo-scenarios/quality-cases.json");
export const QUALITY_REPORT_PATH = path.resolve(__dirname, "../../../../../docs/06-backend/demo-scenarios/report-quality.md");

const BANDS = ["SUGGEST_APPROVE", "NEEDS_REVIEW", "SUGGEST_REJECT"] as const satisfies readonly JobQualityBand[];
const BAND_LABEL: Record<JobQualityBand, string> = {
  SUGGEST_APPROVE: "Đề xuất duyệt",
  NEEDS_REVIEW: "Cần xem kỹ",
  SUGGEST_REJECT: "Đề xuất từ chối",
};
const ISSUE_CODES = Object.keys(QUALITY_PENALTIES) as [string, ...string[]];

/** Tài khoản của công ty chưa có lịch sử (mật khẩu giống bộ demo lớn). */
export const NEW_COMPANY = {
  employerEmail: "ntd-kiem-duyet@demo-scenario.local",
  password: "123456789",
  companyName: "Công ty TNHH Công nghệ Sao Mai",
  planName: "Doanh nghiệp",
  city: "Hà Nội",
  industry: "Công nghệ thông tin",
} as const;
const LARGE_DEMO_PASSWORD = "123456789";

// ─── Đọc file ca ────────────────────────────────────────────────────────────

const majorSchema = z.strictObject({ name: z.string(), relevance: z.enum(["PRIMARY", "RELATED"]) });
const jobFields = {
  title: z.string().min(1),
  jobType: z.enum(["INTERNSHIP", "PART_TIME", "FULL_TIME", "CONTRACT"]),
  industry: z.string(),
  city: z.string(),
  address: z.string(),
  salaryMin: z.number().int().nullable(),
  salaryMax: z.number().int().nullable(),
  isNegotiable: z.boolean(),
  description: z.string().min(1),
  requirements: z.string().nullable(),
  benefits: z.string().nullable(),
  skills: z.array(z.string()).min(1),
  preferredSkills: z.array(z.string()),
  majors: z.array(majorSchema),
  minExperienceYears: z.number().nullable(),
  expiresInDays: z.number().int().min(1).max(90),
};
const baseSchema = z.strictObject({ ...jobFields, isNegotiable: jobFields.isNegotiable.optional() });
const caseSchema = z.strictObject({
  id: z.string(),
  group: z.string(),
  company: z.string(),
  base: z.string(),
  patch: z.strictObject(jobFields).partial(),
  expectedBand: z.enum(BANDS),
  expectedCodes: z.array(z.enum(ISSUE_CODES)),
  why: z.string(),
  /** "holdout" = đợt kiểm tra riêng (PLAN.md A7): nhãn chốt trước khi chạy bộ chấm v2, không dùng để chỉnh luật. */
  split: z.enum(["tuning", "holdout"]).default("tuning"),
  /** Nhãn đã đổi theo chính sách của chủ dự án (không phải đổi cho khớp bộ chấm); báo cáo ghi rõ. */
  relabeled: z.strictObject({ from: z.enum(BANDS), on: z.string(), reason: z.string() }).optional(),
});
const fileSchema = z.strictObject({
  about: z.string(),
  companies: z.record(z.string(), z.strictObject({ employerEmail: z.string() })),
  bases: z.record(z.string(), baseSchema),
  cases: z.array(caseSchema),
});

export type QualityCase = z.infer<typeof caseSchema>;
type JobSpec = z.infer<z.ZodObject<typeof jobFields>>;

export interface QualityCaseFile {
  companies: Record<string, { employerEmail: string }>;
  cases: Array<QualityCase & { job: JobSpec; title: string }>;
}

/** Ghép tin mẫu + phần sửa, thêm tiền tố tiêu đề; kiểm id, công ty, tiêu đề không trùng. */
export async function loadQualityCases(titlePrefix: string): Promise<QualityCaseFile> {
  const file = fileSchema.parse(JSON.parse(await fs.readFile(CASES_PATH, "utf8")));
  const ids = new Set<string>();
  const titles = new Set<string>();
  const cases = file.cases.map((c) => {
    const base = file.bases[c.base];
    if (!base) throw new Error(`Ca ${c.id}: không có tin mẫu "${c.base}"`);
    if (!file.companies[c.company]) throw new Error(`Ca ${c.id}: không có công ty "${c.company}"`);
    if (ids.has(c.id)) throw new Error(`Trùng id ca ${c.id}`);
    ids.add(c.id);
    // JSON không có `undefined`: mọi khoá trong patch đều thay giá trị của tin mẫu (null = bỏ trống).
    const patch = Object.fromEntries(Object.entries(c.patch).filter(([, value]) => value !== undefined)) as Partial<JobSpec>;
    const job: JobSpec = { ...base, isNegotiable: base.isNegotiable ?? false, ...patch };
    const title = `${titlePrefix}${job.title}`;
    if (titles.has(title)) throw new Error(`Ca ${c.id}: trùng tiêu đề "${job.title}" (tiêu đề dùng để nối ca với tin)`);
    titles.add(title);
    return { ...c, job, title };
  });
  return { companies: file.companies, cases };
}

// ─── Danh mục và công ty mới ────────────────────────────────────────────────

interface Catalog {
  skill: (name: string) => string;
  major: (name: string) => string;
  city: (name: string) => string;
  industry: (name: string) => string;
}

async function loadCatalog(prisma: PrismaClient, cases: QualityCaseFile["cases"]): Promise<Catalog> {
  const names = (pick: (job: JobSpec) => string[]) => [...new Set(cases.flatMap((c) => pick(c.job)))];
  const [skills, majors, cities, industries] = await Promise.all([
    prisma.skill.findMany({ where: { status: "APPROVED", name: { in: names((j) => [...j.skills, ...j.preferredSkills]) } }, select: { id: true, name: true } }),
    prisma.major.findMany({ where: { status: "APPROVED", name: { in: names((j) => j.majors.map((m) => m.name)) } }, select: { id: true, name: true } }),
    prisma.city.findMany({ select: { id: true, name: true } }),
    prisma.industry.findMany({ select: { id: true, name: true } }),
  ]);
  const lookup = (kind: string, rows: { id: string; name: string }[]) => {
    const map = new Map(rows.map((r) => [r.name, r.id]));
    return (name: string) => map.get(name) ?? fail(`Không có ${kind} "${name}" trong danh mục`);
  };
  const catalog = {
    skill: lookup("kỹ năng", skills),
    major: lookup("ngành", majors),
    city: lookup("thành phố", cities),
    industry: lookup("lĩnh vực", industries),
  };
  // Kiểm hết tên trước khi gửi tin nào.
  for (const c of cases) toRequestBody(c.job, c.title, catalog, new Date());
  return catalog;
}

function fail(message: string): never {
  throw new Error(message);
}

/** Tạo công ty chưa có lịch sử nếu chưa có. Trả `true` nếu (sẽ) tạo mới. */
export async function ensureNewCompany(prisma: PrismaClient, dryRun: boolean): Promise<boolean> {
  const existing = await prisma.user.findUnique({ where: { email: NEW_COMPANY.employerEmail }, select: { id: true } });
  if (existing) return false;
  if (dryRun) return true;
  const [plan, city, industry] = await Promise.all([
    prisma.subscriptionPlan.findUnique({ where: { name: NEW_COMPANY.planName }, select: { id: true, durationDays: true } }),
    prisma.city.findFirst({ where: { name: NEW_COMPANY.city }, select: { id: true } }),
    prisma.industry.findFirst({ where: { name: NEW_COMPANY.industry }, select: { id: true } }),
  ]);
  if (!plan) fail(`Không có gói "${NEW_COMPANY.planName}"`);
  const now = new Date();
  await prisma.$transaction(async (tx) => {
    const company = await tx.company.create({
      data: {
        name: NEW_COMPANY.companyName,
        description: "Công ty khởi nghiệp phần mềm bán lẻ, thành lập năm 2026 (dữ liệu kịch bản demo).",
        cityId: city?.id ?? null,
        industryId: industry?.id ?? null,
        address: "Tầng 4, 99 Trần Duy Hưng, phường Trung Hòa, Cầu Giấy, Hà Nội",
        foundedYear: 2026,
        isVerified: true,
        verifiedAt: now,
        verificationStatus: "VERIFIED",
        verificationMethod: "MANUAL_REVIEW",
        requiresApproval: true,
      },
    });
    await tx.user.create({
      data: {
        email: NEW_COMPANY.employerEmail,
        passwordHash: await bcrypt.hash(NEW_COMPANY.password, 10),
        role: "EMPLOYER",
        status: "ACTIVE",
        emailVerifiedAt: now,
        employer: { create: { companyId: company.id, isCompanyAdmin: true, title: "Trưởng phòng Nhân sự" } },
      },
    });
    await tx.companySubscription.create({
      data: { companyId: company.id, planId: plan.id, startDate: now, endDate: new Date(now.getTime() + plan.durationDays * 86_400_000), status: "ACTIVE" },
    });
  });
  return true;
}

// ─── Gửi qua API ────────────────────────────────────────────────────────────

function toRequestBody(job: JobSpec, title: string, catalog: Catalog, now: Date): Record<string, unknown> {
  return {
    title,
    description: job.description,
    jobType: job.jobType,
    industryId: catalog.industry(job.industry),
    cityId: catalog.city(job.city),
    address: job.address,
    ...(job.salaryMin !== null ? { salaryMin: job.salaryMin } : {}),
    ...(job.salaryMax !== null ? { salaryMax: job.salaryMax } : {}),
    isNegotiable: job.isNegotiable,
    ...(job.requirements !== null ? { requirements: job.requirements } : {}),
    ...(job.benefits !== null ? { benefits: job.benefits } : {}),
    expiresAt: new Date(now.getTime() + job.expiresInDays * 86_400_000).toISOString(),
    skillIds: job.skills.map(catalog.skill),
    preferredSkillIds: job.preferredSkills.map(catalog.skill),
    minExperienceYears: job.minExperienceYears,
    majors: job.majors.map((m) => ({ majorId: catalog.major(m.name), relevance: m.relevance })),
  };
}

interface Api {
  call<T>(method: string, url: string, token: string | null, body?: unknown): Promise<T>;
}

function createApi(baseUrl: string): Api {
  return {
    async call<T>(method: string, url: string, token: string | null, body?: unknown): Promise<T> {
      const headers: Record<string, string> = {};
      if (token) headers.Authorization = `Bearer ${token}`;
      if (body !== undefined) headers["Content-Type"] = "application/json";
      const res = await fetch(`${baseUrl}/api${url}`, { method, headers, ...(body !== undefined ? { body: JSON.stringify(body) } : {}) });
      const text = await res.text();
      if (!res.ok) throw new Error(`${method} ${url} → ${res.status} ${text.slice(0, 200)}`);
      const json = JSON.parse(text) as { data?: T };
      return (json.data ?? json) as T;
    },
  };
}

export async function submitQualityCases(prisma: PrismaClient, options: { titlePrefix: string; baseUrl: string; dryRun: boolean }): Promise<void> {
  const file = await loadQualityCases(options.titlePrefix);
  const catalog = await loadCatalog(prisma, file.cases);
  const byCompany = new Map<string, number>();
  for (const c of file.cases) byCompany.set(c.company, (byCompany.get(c.company) ?? 0) + 1);
  const api = createApi(options.baseUrl);
  if (!options.dryRun) {
    const health = await fetch(`${options.baseUrl}/api/health`).then((r) => (r.ok ? r.json() : null)).catch(() => null) as { data?: { status?: string } } | null;
    if (health?.data?.status !== "ok") fail(`A5 cần server: ${options.baseUrl}/api/health không trả ok — bật server và nginx rồi chạy lại --only quality`);
  }
  const created = await ensureNewCompany(prisma, options.dryRun);
  console.log(
    `A5: ${file.cases.length} tin có nhãn (${[...byCompany].map(([k, n]) => `${k} ${n}`).join(", ")});`
      + ` công ty chưa có lịch sử ${NEW_COMPANY.employerEmail}: ${created ? (options.dryRun ? "sẽ tạo" : "đã tạo") : "đã có"}`,
  );
  const expected = new Map<string, number>();
  for (const c of file.cases) expected.set(c.expectedBand, (expected.get(c.expectedBand) ?? 0) + 1);
  console.log(`A5: vùng mong đợi — ${BANDS.map((b) => `${BAND_LABEL[b]} ${expected.get(b) ?? 0}`).join(", ")}`);
  if (options.dryRun) return;

  const tokens = new Map<string, string>();
  const tokenFor = async (companyKey: string) => {
    const email = file.companies[companyKey]!.employerEmail;
    let token = tokens.get(email);
    if (!token) {
      const password = email === NEW_COMPANY.employerEmail ? NEW_COMPANY.password : LARGE_DEMO_PASSWORD;
      token = (await api.call<{ accessToken: string }>("POST", "/auth/login", null, { email, password })).accessToken;
      tokens.set(email, token);
    }
    return token;
  };
  const failures: string[] = [];
  let done = 0;
  for (const c of file.cases) {
    try {
      const token = await tokenFor(c.company);
      const draft = await api.call<{ id: string }>("POST", "/employer/job-posts", token, toRequestBody(c.job, c.title, catalog, new Date()));
      await api.call("POST", `/employer/job-posts/${draft.id}/submit`, token);
      done += 1;
      if (done % 20 === 0) console.log(`A5: đã gửi ${done}/${file.cases.length}`);
    } catch (error) {
      failures.push(`${c.id}: ${error instanceof Error ? error.message : String(error)}`);
    }
  }
  console.log(`A5: đã gửi duyệt ${done}/${file.cases.length} tin.`);
  for (const failure of failures) console.log(`  lỗi ${failure}`);
}

// ─── Báo cáo ────────────────────────────────────────────────────────────────

interface Evaluated {
  c: QualityCaseFile["cases"][number];
  jobPostId: string | null;
  status: string | null;
  score: number | null;
  band: JobQualityBand | null;
  codes: string[];
  missingCodes: string[];
  extraCodes: string[];
}

interface Breakdown {
  criteria?: Array<{ key: string; score: number; issues?: Array<{ code: string; message: string }> }>;
}

/** companyId của từng khoá công ty trong file ca (theo email nhà tuyển dụng). */
async function caseCompanyIds(prisma: PrismaClient, file: QualityCaseFile): Promise<Map<string, string>> {
  const employers = await prisma.employer.findMany({
    where: { user: { email: { in: Object.values(file.companies).map((c) => c.employerEmail) } } },
    select: { companyId: true, user: { select: { email: true } } },
  });
  const byEmail = new Map(employers.map((e) => [e.user.email, e.companyId]));
  return new Map(Object.entries(file.companies).flatMap(([key, c]) => {
    const id = byEmail.get(c.employerEmail);
    return id ? [[key, id] as const] : [];
  }));
}

/** Tin A5 trên DB, nối với ca theo (công ty, tiêu đề) — tiêu đề có thể trùng tin A2 của Mây Xanh. */
async function findCaseJobs(prisma: PrismaClient, file: QualityCaseFile) {
  const companyIds = await caseCompanyIds(prisma, file);
  const jobs = await prisma.jobPost.findMany({
    where: { title: { in: file.cases.map((c) => c.title) }, companyId: { in: [...companyIds.values()] } },
    select: { id: true, title: true, companyId: true, status: true, qualityScore: true, qualityBand: true, qualityBreakdown: true },
    orderBy: { createdAt: "desc" },
  });
  const byKey = new Map<string, (typeof jobs)[number]>();
  for (const job of jobs) if (!byKey.has(`${job.companyId}|${job.title}`)) byKey.set(`${job.companyId}|${job.title}`, job);
  return (c: QualityCaseFile["cases"][number]) => byKey.get(`${companyIds.get(c.company)}|${c.title}`);
}

async function evaluate(prisma: PrismaClient, titlePrefix: string): Promise<Evaluated[]> {
  const file = await loadQualityCases(titlePrefix);
  const jobOf = await findCaseJobs(prisma, file);
  return file.cases.map((c) => {
    const job = jobOf(c);
    const breakdown = (job?.qualityBreakdown ?? {}) as Breakdown;
    const codes = [...new Set((breakdown.criteria ?? []).flatMap((cr) => (cr.issues ?? []).map((i) => i.code)))];
    return {
      c,
      jobPostId: job?.id ?? null,
      status: job?.status ?? null,
      score: job?.qualityScore ?? null,
      band: job?.qualityBand ?? null,
      codes,
      missingCodes: c.expectedCodes.filter((code) => !codes.includes(code)),
      extraCodes: codes.filter((code) => !c.expectedCodes.includes(code)),
    };
  });
}

export async function writeQualityReport(prisma: PrismaClient, titlePrefix: string): Promise<{ total: number; scored: number; correct: number }> {
  const rows = await evaluate(prisma, titlePrefix);
  const scored = rows.filter((r) => r.band !== null);
  if (rows.every((r) => r.jobPostId === null)) {
    console.log("A5: chưa có tin kiểm duyệt nào trên DB — chạy --only quality (cần server) rồi --report; không ghi report-quality.md.");
    return { total: rows.length, scored: 0, correct: 0 };
  }
  const correct = scored.filter((r) => r.band === r.c.expectedBand);
  const out: string[] = [
    "# Báo cáo bộ tin kiểm duyệt có nhãn (duyệt tin, AD-29)",
    "",
    `Sinh bởi \`npm run prepare-demo --workspace=apps/server -- --report\` lúc ${new Date().toLocaleString("vi-VN", { timeZone: "Asia/Ho_Chi_Minh" })}. Không sửa tay. Bộ tin: \`apps/server/scripts/data/demo-scenarios/quality-cases.json\`; plan: \`docs/06-backend/demo-scenarios/PLAN.md\` mục A5. Bộ chấm phiên bản ${QUALITY_SCORE_VERSION}.`,
    "",
    "## 1. Phương pháp",
    "",
    `- Mỗi tin được gửi duyệt qua API như nhà tuyển dụng thật, nên điểm là điểm hệ thống chấm lúc gửi duyệt (không chấm riêng trong script). Tin đi vào hàng chờ \`/admin/jobs\`.`,
    `- Điểm 0–100 = tổng có trọng số của sáu tiêu chí: ${QUALITY_CRITERIA.map((c) => `${c.label} ${c.weight}`).join(", ")}. Mỗi tiêu chí bắt đầu từ 100 và bị trừ theo mã lỗi (bảng mức trừ trong \`job-quality.config.ts\`).`,
    `- Ba vùng: **Đề xuất từ chối** nếu tổng < ${QUALITY_BANDS.rejectBelow}, hoặc có cờ chặn (đòi tiền), hoặc tiêu chí 1–5 nào < ${QUALITY_BANDS.criterionHardFloor}; **Đề xuất duyệt** nếu tổng ≥ ${QUALITY_BANDS.approveMin} và không tiêu chí nào < ${QUALITY_BANDS.criterionFloor}; còn lại **Cần xem kỹ**.`,
    `- Từ khoá rủi ro so trên văn bản đã bỏ dấu, theo ranh giới từ. Ví dụ nhóm đòi tiền: ${QUALITY_KEYWORDS.ASKS_FOR_MONEY.slice(0, 6).map((k) => `"${k}"`).join(", ")}…; có từ phủ định đứng trước ("miễn", "không thu"…) thì bỏ qua. Số điện thoại, email, đường link trong nội dung bắt bằng biểu thức chính quy.`,
    "- **Vùng mong đợi** của mỗi tin do người soạn bộ tin gán theo phán đoán của người duyệt, không suy ra từ bộ chấm. Quy ước: *Đề xuất duyệt* = đăng được ngay, lỗi nhỏ; *Cần xem kỹ* = có điểm đáng ngờ hoặc thiếu nhiều; *Đề xuất từ chối* = vi phạm chính sách, dấu hiệu lừa đảo rõ, hoặc thiếu tới mức không dùng được.",
    "",
    "## 2. Kết quả",
    "",
    `- ${rows.length} tin, ${scored.length} tin có điểm. **Đúng vùng: ${correct.length}/${scored.length}${scored.length ? ` (${Math.round((correct.length / scored.length) * 100)}%)` : ""}.**`,
    `- Bắt đủ mã lỗi mong đợi: ${scored.filter((r) => r.missingCodes.length === 0).length}/${scored.length} tin.`,
    `- Tin tốt và ca dễ bắt nhầm (mong đợi không có mã rủi ro nào) bị bắt nhầm: ${scored.filter((r) => r.c.expectedCodes.length === 0 && r.extraCodes.length > 0).length}/${scored.filter((r) => r.c.expectedCodes.length === 0).length}.`,
    "",
    "### Ma trận nhầm lẫn (hàng: mong đợi, cột: hệ thống)",
    "",
    `| Mong đợi \\ Hệ thống | ${BANDS.map((b) => BAND_LABEL[b]).join(" | ")} | Chưa chấm |`,
    "|---|---|---|---|---|",
    ...BANDS.map((expected) => {
      const cells = BANDS.map((actual) => {
        const n = rows.filter((r) => r.c.expectedBand === expected && r.band === actual).length;
        return expected === actual ? `**${n}**` : String(n);
      });
      const unscored = rows.filter((r) => r.c.expectedBand === expected && r.band === null).length;
      return `| ${BAND_LABEL[expected]} | ${cells.join(" | ")} | ${unscored} |`;
    }),
    "",
    "### Theo nhóm",
    "",
    "| Nhóm | Số tin | Đúng vùng | Bắt đủ mã |",
    "|---|---|---|---|",
    ...[...new Set(rows.map((r) => r.c.group))].map((group) => {
      const list = scored.filter((r) => r.c.group === group);
      return `| ${group} | ${rows.filter((r) => r.c.group === group).length} | ${list.filter((r) => r.band === r.c.expectedBand).length} | ${list.filter((r) => r.missingCodes.length === 0).length} |`;
    }),
    "",
    "## 3. Ca lệch vùng",
    "",
  ];
  const mismatched = scored.filter((r) => r.band !== r.c.expectedBand);
  if (mismatched.length === 0) out.push("Không có.", "");
  else {
    out.push("| Ca | Nhóm | Mong đợi | Hệ thống | Điểm | Mã lỗi hệ thống bắt | Lý do mong đợi |", "|---|---|---|---|---|---|---|");
    for (const r of mismatched) {
      out.push(`| ${r.c.id} | ${r.c.group} | ${BAND_LABEL[r.c.expectedBand]} | ${BAND_LABEL[r.band!]} | ${r.score ?? "—"} | ${r.codes.join(", ") || "—"} | ${r.c.why.replace(/\|/g, "/")} |`);
    }
    out.push("", "Với mỗi ca lệch, chủ dự án chốt: **sửa nhãn** (phán đoán ban đầu chưa hợp lý) hay **sửa bộ chấm** (mức trừ, ngưỡng, từ khoá). Sửa bộ chấm thì tăng `QUALITY_SCORE_VERSION`.", "");
  }
  out.push("## 4. Mã lỗi thiếu / thừa", "");
  const codeIssues = scored.filter((r) => r.missingCodes.length > 0 || r.extraCodes.length > 0);
  if (codeIssues.length === 0) out.push("Không có.", "");
  else {
    out.push("| Ca | Mong đợi bắt | Không bắt được | Bắt thêm |", "|---|---|---|---|");
    for (const r of codeIssues) out.push(`| ${r.c.id} | ${r.c.expectedCodes.join(", ") || "—"} | ${r.missingCodes.join(", ") || "—"} | ${r.extraCodes.join(", ") || "—"} |`);
    out.push("");
  }
  out.push("## 5. Toàn bộ tin", "", "| Ca | Nhóm | Tiêu đề | Mong đợi | Hệ thống | Điểm | Mã lỗi |", "|---|---|---|---|---|---|---|");
  for (const r of rows) {
    const mark = r.band === null ? "chưa chấm" : r.band === r.c.expectedBand ? BAND_LABEL[r.band] : `**${BAND_LABEL[r.band]}**`;
    out.push(`| ${r.c.id} | ${r.c.group} | ${r.c.title.replace(/\|/g, "/")} | ${BAND_LABEL[r.c.expectedBand]} | ${mark} | ${r.score ?? "—"} | ${r.codes.join(", ") || "—"} |`);
  }
  out.push("");
  if (rows.some((r) => r.jobPostId === null)) {
    out.push(`> ${rows.filter((r) => r.jobPostId === null).length} tin chưa có trên DB — chạy \`npm run prepare-demo --workspace=apps/server -- --only quality\` (cần server ở cổng 8080).`, "");
  }
  await fs.writeFile(QUALITY_REPORT_PATH, out.join("\n"), "utf8");
  console.log(`A5: đúng vùng ${correct.length}/${scored.length} tin có điểm (${rows.length} tin trong bộ); đã ghi ${path.relative(process.cwd(), QUALITY_REPORT_PATH)}`);
  return { total: rows.length, scored: scored.length, correct: correct.length };
}

/** A6: số tin A5 đang có trên DB, theo trạng thái. */
export async function qualityStatus(prisma: PrismaClient, titlePrefix: string): Promise<{ total: number; inDb: number; pending: number; scored: number }> {
  const file = await loadQualityCases(titlePrefix);
  const jobOf = await findCaseJobs(prisma, file);
  const jobs = file.cases.flatMap((c) => {
    const job = jobOf(c);
    return job ? [job] : [];
  });
  return {
    total: file.cases.length,
    inDb: jobs.length,
    pending: jobs.filter((j) => j.status === "PENDING").length,
    scored: jobs.filter((j) => j.qualityBand !== null).length,
  };
}
