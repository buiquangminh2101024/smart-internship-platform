// A3 — Bộ giải thích ngưỡng 80% của tự đề xuất / tự mời ứng viên (docs/06-backend/demo-scenarios/PLAN.md).
//
// Phần 1: với mỗi tin `[Kịch bản]` đang tuyển, chọn ~15 ứng viên trải ba dải điểm và in điểm từng thành
// phần, trọng số, điểm tổng, kết luận mời / không mời, câu giải thích của hệ thống.
// Phần 2 (A3b): chấm lại 64 cặp có nhãn của bộ đánh giá Job Matcher bằng code hiện tại và kiểm các
// ngưỡng 50–90 (độ chính xác, độ phủ, mời nhầm).
//
// Không đổi trọng số hay ngưỡng. Chỉ đọc DB, ngoại trừ embedding còn thiếu được lưu vào bảng
// embedding (như khi có người xem điểm, như eval-job-matching.ts).
import type { PrismaClient } from "@prisma/client";
import { Prisma } from "@prisma/client";
import type { MatchComponentKey, MatchResult } from "@sip/shared-types";
import { promises as fs } from "node:fs";
import path from "node:path";
import { SkillEmbeddingProvider } from "../../../src/infrastructure/skill-embedding-provider";
import { CandidateMatchProfileLoader } from "../../../src/modules/job-matching/candidate-match-profile.loader";
import { JobMatchProfileLoader } from "../../../src/modules/job-matching/job-match-profile.loader";
import { HYBRID_WEIGHTS_V2, RELATED_MAJOR_SCORE, SEMANTIC_CALIBRATION } from "../../../src/modules/job-matching/job-matching.config";
import { MatchEmbeddingRepository } from "../../../src/modules/job-matching/match-embedding.repository";
import { MatchEmbeddingService } from "../../../src/modules/job-matching/match-embedding.service";
import { ScoringJobMatcher } from "../../../src/modules/job-matching/scoring-job-matcher";
import { SkillEmbeddingService } from "../../../src/modules/skills/skill-embedding.service";
import { config } from "../../../src/shared/config/env";
import { logger } from "../../../src/shared/logger";
import type { CandidateMatchProfile, JobMatchProfile } from "../../../src/shared/ports/JobMatcher";
import { applyConfirmedRequirements, validateConfirmedRequirements } from "../confirmed-requirements";
import { parseLabelsFile, resolveLabel, type MatchLabel } from "../eval-metrics";
import { DEMO_EMAIL_DOMAIN, DEMO_EMPLOYER_EMAIL } from "../match-demo-fixture";

const DOCS = path.resolve(__dirname, "../../../../../docs/06-backend");
const LABELS_PATH = path.join(DOCS, "job-matcher-phase2/eval/labels.json");
const CONFIRMED_PATH = path.join(DOCS, "job-matcher-phase3/eval/confirmed-requirements.json");
const FIXTURE_PATH = path.resolve(__dirname, "../../data/match-demo.json");
export const MATCHING_REPORT_PATH = path.join(DOCS, "demo-scenarios/report-matching.md");

const THRESHOLD = 80;
const THRESHOLD_GRID = [50, 60, 70, 80, 90];
/** Phần 1: số ứng viên mỗi dải điểm của mỗi tin. */
const BANDS = [
  { label: "rất hợp (≥ 90)", min: 90, max: 100, count: 5 },
  { label: "quanh ngưỡng (75–85)", min: 75, max: 85, count: 5 },
  { label: "thấp (< 60)", min: 0, max: 59, count: 5 },
] as const;

const COMPONENT_LABEL: Record<MatchComponentKey, string> = {
  requiredSkills: "Kỹ năng bắt buộc",
  preferredSkills: "Kỹ năng ưu tiên",
  experience: "Kinh nghiệm",
  education: "Học vấn",
  semantic: "Ngữ nghĩa",
};
const COMPONENT_ORDER: MatchComponentKey[] = ["requiredSkills", "preferredSkills", "experience", "education", "semantic"];
const LABEL_SHORT: Record<MatchLabel, string> = { GOOD_MATCH: "GOOD", PARTIAL_MATCH: "PARTIAL", POOR_MATCH: "POOR" };

const pct = (value: number) => `${Math.round(value * 100)}%`;
const num = (value: number, digits = 4) => value.toFixed(digits).replace(".", ",");

/** Điểm thành phần dạng "72 × 34%" (điểm 0–100 × trọng số thực dùng); "—" khi không áp dụng. */
function componentCell(result: MatchResult, key: MatchComponentKey): string {
  const component = result.components.find((c) => c.key === key);
  if (!component || !component.applicable || component.score === null) return "—";
  return `${Math.round(component.score * 100)} × ${pct(component.effectiveWeight)}`;
}

const escapeCell = (text: string) => text.replace(/\|/g, "\\|").replace(/\n/g, " ");

interface Scorer {
  matcher: ScoringJobMatcher;
  candidateLoader: CandidateMatchProfileLoader;
  jobLoader: JobMatchProfileLoader;
  embeddings: MatchEmbeddingService;
}

function buildScorer(prisma: PrismaClient): Scorer {
  return {
    // Cùng cấu hình với hybridJobMatcher của hệ thống (bảng điểm, tự mời, trang tìm ứng viên).
    matcher: new ScoringJobMatcher(HYBRID_WEIGHTS_V2, SEMANTIC_CALIBRATION, RELATED_MAJOR_SCORE),
    candidateLoader: new CandidateMatchProfileLoader({ prisma }),
    jobLoader: new JobMatchProfileLoader({ prisma }),
    embeddings: new MatchEmbeddingService({
      matchEmbeddingRepository: new MatchEmbeddingRepository({ prisma }),
      embeddingProvider: new SkillEmbeddingProvider({ skillEmbeddingService: new SkillEmbeddingService({ prisma, logger }), config }),
      config,
      logger,
    }),
  };
}

/** Cosine giữa tin và từng hồ sơ, đúng đường đi của hệ thống (lưu embedding còn thiếu). */
async function cosines(scorer: Scorer, job: JobMatchProfile, candidates: CandidateMatchProfile[]): Promise<Map<string, number | null>> {
  const targets = candidates.filter((c) => c.skills.length > 0).map((c) => ({ id: c.candidateId, text: c.matchText }));
  return scorer.embeddings.similarityForCandidates({ id: job.jobPostId, text: job.matchText }, targets, Number.MAX_SAFE_INTEGER);
}

// ─── Phần 1: tin kịch bản ───────────────────────────────────────────────────

interface ScenarioRow {
  band: string;
  storedScore: number;
  isOpenToOutreach: boolean;
  result: MatchResult;
}

async function scenarioSection(prisma: PrismaClient, scorer: Scorer, titlePrefix: string): Promise<string[]> {
  const jobs = await prisma.jobPost.findMany({
    where: { title: { startsWith: titlePrefix }, status: "PUBLISHED" },
    select: { id: true, title: true, autoOutreachMinScore: true },
    orderBy: [{ createdAt: "asc" }, { id: "asc" }],
  });
  const out: string[] = ["## 2. Ví dụ trên các tin kịch bản", ""];
  if (jobs.length === 0) {
    out.push("Chưa có tin kịch bản đang tuyển — chạy `npm run prepare-demo --workspace=apps/server` trước.", "");
    return out;
  }
  out.push(
    "Mỗi tin lấy 15 ứng viên trong bảng điểm, chia đều ba dải. Ô thành phần ghi `điểm × trọng số thực dùng`; thành phần không áp dụng (ví dụ tin không yêu cầu kinh nghiệm) ghi `—` và trọng số của nó được chia lại cho các thành phần còn lại. \"Điểm lưu\" là điểm trong bảng điểm (job đêm / lúc tạo tin), \"Tính lại\" là điểm chấm lại lúc chạy báo cáo; hai số lệch nhau chỉ khi hồ sơ vừa được sửa.",
    "",
  );
  for (const job of jobs) {
    const profile = await scorer.jobLoader.load(job.id);
    if (!profile) continue;
    const picked: Array<{ candidateId: string; score: number; isOpenToOutreach: boolean; band: string }> = [];
    for (const band of BANDS) {
      const rows = await prisma.$queryRaw<Array<{ candidateId: string; score: number; isOpenToOutreach: boolean }>>(Prisma.sql`
        SELECT s."candidateId", s."score", c."isOpenToOutreach"
        FROM job_candidate_match_scores s JOIN candidates c ON c."id" = s."candidateId"
        WHERE s."jobPostId" = ${job.id} AND s."score" BETWEEN ${band.min} AND ${band.max}
        ORDER BY md5(s."candidateId"), s."candidateId"
        LIMIT ${band.count}
      `);
      picked.push(...rows.map((row) => ({ ...row, band: band.label })));
    }
    const candidates = await scorer.candidateLoader.loadMany(picked.map((p) => p.candidateId));
    const cos = await cosines(scorer, profile, [...candidates.values()]);
    const rows: ScenarioRow[] = picked.flatMap((p) => {
      const candidate = candidates.get(p.candidateId);
      if (!candidate) return [];
      const result = scorer.matcher.match({ candidate, job: profile, semanticSimilarity: cos.get(p.candidateId) ?? null });
      return [{ band: p.band, storedScore: p.score, isOpenToOutreach: p.isOpenToOutreach, result }];
    });
    rows.sort((a, b) => (b.result.score ?? -1) - (a.result.score ?? -1));

    out.push(`### ${job.title}`, "", `Ngưỡng tự mời của tin: ${job.autoOutreachMinScore}.`, "");
    out.push(`| # | Dải | Điểm lưu | Tính lại | ${COMPONENT_ORDER.map((k) => COMPONENT_LABEL[k]).join(" | ")} | Kết luận | Giải thích của hệ thống |`);
    out.push(`|---|---|---|---|${COMPONENT_ORDER.map(() => "---").join("|")}|---|---|`);
    rows.forEach((row, index) => {
      const score = row.result.score;
      const decision = score === null
        ? "Không chấm được"
        : score < job.autoOutreachMinScore
          ? `Không mời (dưới ${job.autoOutreachMinScore})`
          : row.isOpenToOutreach
            ? "**Được mời**"
            : "Đạt ngưỡng nhưng không mời (ứng viên tắt cho liên hệ)";
      const notes = row.result.notes.slice(0, 2).map(escapeCell).join(" ");
      out.push(
        `| ${index + 1} | ${row.band} | ${row.storedScore} | ${score ?? "—"} | ${COMPONENT_ORDER.map((k) => componentCell(row.result, k)).join(" | ")} | ${decision} | ${notes} |`,
      );
    });
    out.push("");
  }
  return out;
}

// ─── Phần 2: A3b, bộ nhãn ───────────────────────────────────────────────────

interface LabeledRow {
  id: string;
  candidateRef: string;
  jobRef: string;
  label: MatchLabel;
  result: MatchResult;
}

async function scoreLabeledPairs(prisma: PrismaClient, scorer: Scorer): Promise<{ rows: LabeledRow[]; excluded: number; unscorable: number }> {
  const { pairs, errors } = parseLabelsFile(JSON.parse(await fs.readFile(LABELS_PATH, "utf8")));
  if (errors.length > 0) throw new Error(`labels.json không hợp lệ: ${errors[0]}`);
  const used = pairs.flatMap((pair) => {
    const resolved = resolveLabel(pair);
    return resolved.status === "used" ? [{ pair, label: resolved.label }] : [];
  });

  // Dựng dữ liệu đúng như eval-job-matching.ts (loader + embedding của hệ thống).
  const candidateRefs = [...new Set(used.map((u) => u.pair.candidateRef))];
  const jobRefs = [...new Set(used.map((u) => u.pair.jobRef))];
  const users = await prisma.user.findMany({
    where: { email: { in: candidateRefs.map((ref) => `${ref}@${DEMO_EMAIL_DOMAIN}`) } },
    select: { email: true, candidate: { select: { id: true } } },
  });
  const candidateIdByRef = new Map(users.flatMap((u) => (u.candidate ? [[u.email.split("@")[0]!, u.candidate.id] as const] : [])));
  const employer = await prisma.user.findUnique({ where: { email: DEMO_EMPLOYER_EMAIL }, select: { employer: { select: { companyId: true } } } });
  const companyId = employer?.employer?.companyId;
  const jobs = companyId ? await prisma.jobPost.findMany({ where: { companyId, title: { in: jobRefs } }, select: { id: true, title: true } }) : [];
  const jobIdByRef = new Map(jobs.map((j) => [j.title, j.id]));
  const missing = [...candidateRefs.filter((r) => !candidateIdByRef.has(r)), ...jobRefs.filter((r) => !jobIdByRef.has(r))];
  if (missing.length > 0) {
    throw new Error(`Thiếu dữ liệu @${DEMO_EMAIL_DOMAIN} trên DB (${missing.slice(0, 3).join(", ")}…). Báo chủ dự án — không tự seed lại.`);
  }

  // Yêu cầu xác nhận của GĐ3 áp trong bộ nhớ (như eval GĐ3), không ghi DB.
  const confirmedRaw: unknown = JSON.parse(await fs.readFile(CONFIRMED_PATH, "utf8"));
  const fixture = JSON.parse(await fs.readFile(FIXTURE_PATH, "utf8")) as { jobs: { title: string; skills: { name: string }[] }[] };
  const majorNames = [...new Set(((confirmedRaw as { jobs?: { majors?: { name?: unknown }[] }[] }).jobs ?? [])
    .flatMap((job) => (job.majors ?? []).flatMap((m) => (typeof m.name === "string" ? [m.name] : []))))];
  const majors = await prisma.major.findMany({ where: { status: "APPROVED", name: { in: majorNames } }, select: { id: true, name: true } });
  const { data: confirmed, errors: confirmedErrors } = validateConfirmedRequirements(confirmedRaw, {
    jobs: fixture.jobs.map((job) => ({ title: job.title, skills: job.skills.map((s) => s.name) })),
    majors: majors.map((m) => m.name),
  });
  if (!confirmed) throw new Error(`confirmed-requirements.json không hợp lệ: ${confirmedErrors[0]}`);
  const confirmedByTitle = new Map(confirmed.jobs.map((job) => [job.jobTitle, job]));
  const majorIdByName = new Map(majors.map((m) => [m.name, m.id]));

  const candidates = await scorer.candidateLoader.loadMany([...candidateIdByRef.values()]);
  const jobProfiles = new Map<string, JobMatchProfile>();
  const cos = new Map<string, number | null>();
  for (const [ref, id] of jobIdByRef) {
    const loaded = await scorer.jobLoader.load(id);
    if (!loaded) throw new Error(`Loader không dựng được tin "${ref}".`);
    const profile = applyConfirmedRequirements(loaded, confirmedByTitle.get(ref), majorIdByName);
    jobProfiles.set(ref, profile);
    const targets = used
      .filter((u) => u.pair.jobRef === ref)
      .map((u) => candidates.get(candidateIdByRef.get(u.pair.candidateRef)!))
      .filter((c): c is CandidateMatchProfile => c !== undefined);
    for (const [candidateId, value] of await cosines(scorer, loaded, targets)) cos.set(`${candidateId}|${ref}`, value);
  }

  let unscorable = 0;
  const rows = used.flatMap(({ pair, label }) => {
    const candidateId = candidateIdByRef.get(pair.candidateRef)!;
    const candidate = candidates.get(candidateId);
    if (!candidate) return [];
    const result = scorer.matcher.match({ candidate, job: jobProfiles.get(pair.jobRef)!, semanticSimilarity: cos.get(`${candidateId}|${pair.jobRef}`) ?? null });
    if (result.score === null) {
      unscorable += 1;
      return [];
    }
    return [{ id: pair.id, candidateRef: pair.candidateRef, jobRef: pair.jobRef, label, result }];
  });
  return { rows, excluded: pairs.length - used.length, unscorable };
}

interface ThresholdRow {
  threshold: number;
  invited: number;
  good: number;
  partial: number;
  poor: number;
  precision: number | null;
  recall: number | null;
}

export function thresholdTable(rows: Array<{ label: MatchLabel; score: number }>, grid: number[] = THRESHOLD_GRID): ThresholdRow[] {
  const totalGood = rows.filter((r) => r.label === "GOOD_MATCH").length;
  return grid.map((threshold) => {
    const invited = rows.filter((r) => r.score >= threshold);
    const good = invited.filter((r) => r.label === "GOOD_MATCH").length;
    return {
      threshold,
      invited: invited.length,
      good,
      partial: invited.filter((r) => r.label === "PARTIAL_MATCH").length,
      poor: invited.filter((r) => r.label === "POOR_MATCH").length,
      precision: invited.length > 0 ? good / invited.length : null,
      recall: totalGood > 0 ? good / totalGood : null,
    };
  });
}

function labeledSection(data: { rows: LabeledRow[]; excluded: number; unscorable: number }): { lines: string[]; at80: ThresholdRow | undefined } {
  const { rows } = data;
  const count = (label: MatchLabel) => rows.filter((r) => r.label === label).length;
  const table = thresholdTable(rows.map((r) => ({ label: r.label, score: r.result.score! })));
  const at80 = table.find((t) => t.threshold === THRESHOLD);
  const out: string[] = [
    "## 3. Kiểm ngưỡng 80 trên bộ nhãn có sẵn (A3b)",
    "",
    "Ngưỡng 80 (`autoOutreachMinScore`) là lựa chọn ở AD-23. Bộ đánh giá Job Matcher trước đây chỉnh **trọng số** và tính đúng / sai theo mốc ≥ 70, chưa kiểm mốc 80. Phần này chấm lại các cặp có nhãn bằng **code hiện tại** (hybrid-v2, kèm yêu cầu xác nhận của GĐ3 áp trong bộ nhớ như bộ đánh giá GĐ3) rồi đếm, với mỗi ngưỡng, ai sẽ được mời.",
    "",
    `Dữ liệu: ${rows.length} cặp ứng viên–tin có nhãn (${count("GOOD_MATCH")} GOOD, ${count("PARTIAL_MATCH")} PARTIAL, ${count("POOR_MATCH")} POOR), từ \`job-matcher-phase2/eval/labels.json\` trên bộ \`seed-match-demo\`.`
      + (data.excluded > 0 ? ` Bỏ ${data.excluded} cặp chưa có nhãn chốt.` : "")
      + (data.unscorable > 0 ? ` Bỏ ${data.unscorable} cặp không chấm được (hồ sơ chưa có kỹ năng).` : ""),
    "",
    "| Ngưỡng | Được mời | GOOD | PARTIAL bị mời | POOR bị mời | Độ chính xác (GOOD / được mời) | Độ phủ (GOOD được mời / mọi GOOD) |",
    "|---|---|---|---|---|---|---|",
    ...table.map((t) => `| ${t.threshold === THRESHOLD ? "**80**" : t.threshold} | ${t.invited} | ${t.good} | ${t.partial} | ${t.poor} | ${t.precision === null ? "—" : pct(t.precision)} | ${t.recall === null ? "—" : pct(t.recall)} |`),
    "",
  ];

  const missed = rows.filter((r) => r.label === "GOOD_MATCH" && r.result.score! < THRESHOLD);
  const wrong = rows.filter((r) => r.label !== "GOOD_MATCH" && r.result.score! >= THRESHOLD);
  out.push("### Ca lệch ở mốc 80", "");
  const mismatchTable = (title: string, list: LabeledRow[]) => {
    out.push(`**${title}** (${list.length})`, "");
    if (list.length === 0) {
      out.push("Không có.", "");
      return;
    }
    out.push(`| Cặp | Nhãn | Điểm | ${COMPONENT_ORDER.map((k) => COMPONENT_LABEL[k]).join(" | ")} | Giải thích của hệ thống |`);
    out.push(`|---|---|---|${COMPONENT_ORDER.map(() => "---").join("|")}|---|`);
    for (const row of [...list].sort((a, b) => b.result.score! - a.result.score!)) {
      out.push(
        `| ${row.candidateRef} → ${escapeCell(row.jobRef)} | ${LABEL_SHORT[row.label]} | ${row.result.score} | ${COMPONENT_ORDER.map((k) => componentCell(row.result, k)).join(" | ")} | ${row.result.notes.slice(0, 2).map(escapeCell).join(" ")} |`,
      );
    }
    out.push("");
  };
  mismatchTable("GOOD nhưng dưới 80 (bị sót)", missed);
  mismatchTable("Không phải GOOD nhưng từ 80 trở lên (mời nhầm)", wrong);

  // So 80 với hai mốc kề bằng đúng số của bảng (không viết sẵn kết luận).
  const compare = (other: ThresholdRow | undefined) => {
    if (!other || !at80) return null;
    const goodDiff = at80.good - other.good;
    const wrongDiff = (at80.partial + at80.poor) - (other.partial + other.poor);
    const parts = [
      goodDiff === 0 ? "mời cùng số GOOD" : goodDiff > 0 ? `mời thêm ${goodDiff} GOOD` : `sót thêm ${-goodDiff} GOOD`,
      wrongDiff === 0 ? "cùng số mời nhầm (PARTIAL + POOR)" : wrongDiff < 0 ? `bớt ${-wrongDiff} lời mời nhầm (PARTIAL + POOR)` : `thêm ${wrongDiff} lời mời nhầm (PARTIAL + POOR)`,
    ];
    return `- So với mốc ${other.threshold}: mốc 80 ${parts.join(", ")}.`;
  };
  out.push(
    "### Đọc bảng",
    "",
    `- Ở mốc 80: độ chính xác ${at80?.precision == null ? "—" : pct(at80.precision)}, độ phủ ${at80?.recall == null ? "—" : pct(at80.recall)}, ${at80?.poor ?? "—"} cặp POOR bị mời.`,
    ...[compare(table.find((t) => t.threshold === 70)), compare(table.find((t) => t.threshold === 90))].filter((line): line is string => line !== null),
    "- Lý do nghiêng về độ chính xác: tự mời gửi lời mời thật mà **không có người duyệt**, mỗi lời mời chiếm hạn mức của công ty và một trong 10 lời mời/ngày của ứng viên. Người bị sót vẫn tự ứng tuyển được hoặc được mời tay; lời mời nhầm thì không rút lại được.",
    "- Ngưỡng sửa được theo từng tin (thẻ \"Tự động mời ứng viên\"): công ty cần nhiều ứng viên có thể hạ xuống 70.",
    "",
    "### Hạn chế",
    "",
    `- Cỡ mẫu nhỏ (${rows.length} cặp, ${count("GOOD_MATCH")} GOOD): một cặp đổi phía là độ chính xác / độ phủ đổi vài phần trăm.`,
    "- Nhãn do người thiết kế dữ liệu tự gán (hai người gán, cặp bất đồng được chốt lại), không phải nhà tuyển dụng thật.",
    "- Hồ sơ và tin do LLM sinh theo kịch bản, không phải dữ liệu thật.",
    "",
    "Kết luận chỉ là **\"80 hợp lý trên dữ liệu đang có\"**, không phải ngưỡng tối ưu. Khi có quyết định thật của nhà tuyển dụng (nhận / từ chối lời mời, đơn được nhận), có thể đo lại bảng này trên dữ liệu thật.",
    "",
  );
  return { lines: out, at80 };
}

// ─── Báo cáo ────────────────────────────────────────────────────────────────

function methodSection(): string[] {
  const w = HYBRID_WEIGHTS_V2.weights;
  return [
    "## 1. Điểm phù hợp được tính thế nào",
    "",
    "Điểm 0–100 của một cặp ứng viên–tin là tổng có trọng số của năm thành phần, mỗi thành phần 0–1 (`ScoringJobMatcher`, cấu hình `hybrid-v2`):",
    "",
    "| Thành phần | Cách tính | Trọng số |",
    "|---|---|---|",
    `| Kỹ năng bắt buộc | tỉ lệ kỹ năng bắt buộc của tin mà hồ sơ có | ${num(w.requiredSkills)} |`,
    `| Kỹ năng ưu tiên | tỉ lệ kỹ năng ưu tiên mà hồ sơ có | ${num(w.preferredSkills)} |`,
    `| Kinh nghiệm | so số năm kinh nghiệm (của tin và của từng kỹ năng) với hồ sơ; đủ = 1, thiếu một phần = điểm một phần | ${num(w.experience)} |`,
    `| Học vấn | ngành học đúng ngành chính = 1, ngành liên quan = ${num(RELATED_MAJOR_SCORE, 2)}, khác ngành = 0 | ${num(w.education)} |`,
    `| Ngữ nghĩa | độ tương đồng nội dung hồ sơ và tin bằng mô hình ngôn ngữ (cosine của embedding), chuẩn hoá về 0–1 theo \`(cosine − ${num(SEMANTIC_CALIBRATION.lo)}) / (${num(SEMANTIC_CALIBRATION.hi)} − ${num(SEMANTIC_CALIBRATION.lo)})\` | ${num(w.semantic)} |`,
    "",
    "Thành phần nào tin không yêu cầu (ví dụ không ghi số năm kinh nghiệm, không chọn ngành) thì bỏ ra, trọng số của nó chia lại theo tỉ lệ cho các thành phần còn lại. Điểm = round(100 × Σ trọng số thực dùng × điểm thành phần).",
    "",
    "**Vì sao các trọng số này:** chọn trên bộ đánh giá Job Matcher GĐ2 (64 cặp có nhãn, chia dev / test). Trên tập dev, cấu hình semantic 0,4 thắng cả lưới {0,2; 0,3; 0,4} theo tương quan thứ hạng Spearman (0,789 so với 0,671 của bộ chấm chỉ dùng luật), NDCG@3 (0,965 so với 0,904) và không thêm ca dương tính giả. Phần còn lại giữ đúng tỉ lệ 0,4 : 0,1 : 0,15 : 0,05 của cấu hình trước. Lo / hi = trung vị cosine của cặp POOR / GOOD trên tập dev. Chi tiết: `docs/06-backend/job-matcher-phase2/eval/eval-results.md`.",
    "",
    `**Ngưỡng tự mời:** ứng viên được hệ thống tự mời khi điểm ≥ ngưỡng của tin (mặc định ${THRESHOLD}), ứng viên bật cho liên hệ, chưa ứng tuyển / chưa được mời tin đó, chưa nhận đủ 10 lời mời trong ngày, và công ty còn hạn mức. Phần 3 kiểm mốc ${THRESHOLD} trên bộ nhãn.`,
    "",
  ];
}

export async function writeMatchingReport(prisma: PrismaClient, titlePrefix: string): Promise<string> {
  const scorer = buildScorer(prisma);
  console.log("A3: chấm lại bộ nhãn Job Matcher…");
  const labeled = await scoreLabeledPairs(prisma, scorer);
  const { lines: labeledLines, at80 } = labeledSection(labeled);
  console.log("A3: chấm lại ứng viên mẫu của các tin kịch bản…");
  const scenarioLines = await scenarioSection(prisma, scorer, titlePrefix);
  const generatedAt = new Date().toLocaleString("vi-VN", { timeZone: "Asia/Ho_Chi_Minh" });
  const content = [
    "# Báo cáo giải thích ngưỡng 80% của tự đề xuất ứng viên",
    "",
    `Sinh bởi \`npm run prepare-demo --workspace=apps/server -- --report\` lúc ${generatedAt}. Không sửa tay: chạy lại lệnh để cập nhật. Plan: \`docs/06-backend/demo-scenarios/PLAN.md\` mục A3.`,
    "",
    ...methodSection(),
    ...scenarioLines,
    ...labeledLines,
  ].join("\n");
  await fs.writeFile(MATCHING_REPORT_PATH, content, "utf8");
  if (at80) {
    console.log(`A3: mốc 80 — mời ${at80.invited}, độ chính xác ${at80.precision === null ? "—" : pct(at80.precision)}, độ phủ ${at80.recall === null ? "—" : pct(at80.recall)}, POOR bị mời ${at80.poor}`);
  }
  console.log(`A3: đã ghi ${path.relative(process.cwd(), MATCHING_REPORT_PATH)}`);
  return MATCHING_REPORT_PATH;
}
