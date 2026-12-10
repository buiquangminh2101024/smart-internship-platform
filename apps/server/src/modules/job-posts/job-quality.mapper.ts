// AD-29 — cột `quality*` của `job_posts` → `JobQualityDto` (docs/06-backend/job-quality-moderation/PLAN.md,
// bước 4 và 9). Chỉ dùng cho API của Admin: nhà tuyển dụng không thấy điểm (Q1).
import type { JobQualityBand } from "@prisma/client";
import type { JobQualityCriterionDto, JobQualityDto, JobQualityScoredReason } from "@sip/shared-types";
import { buildRejectReason, type JobQualityBandRule, type JobQualityCriterionResult } from "./job-quality";
import { QUALITY_SCORE_VERSION } from "./job-quality.config";

const SCORED_REASONS: ReadonlySet<string> = new Set<JobQualityScoredReason>([
  "SUBMITTED",
  "COMPANY_EVENT",
  "PUBLISHED_EDIT",
  "MANUAL",
  "SCRIPT",
  "PROMOTION",
]);

export interface JobQualityColumnsRow {
  qualityScore: number | null;
  qualityBand: JobQualityBand | null;
  /** Đọc từ DB (`JsonValue`) hoặc vừa ghi (`InputJsonValue`) — nên nhận `unknown` rồi tự kiểm. */
  qualityBreakdown: unknown;
  qualityVersion: number | null;
  qualityScoredAt: Date | null;
}

function asRecord(value: unknown): Record<string, unknown> {
  return value && typeof value === "object" && !Array.isArray(value) ? (value as Record<string, unknown>) : {};
}

/** Tiêu chí trong `qualityBreakdown` đã lưu (rỗng nếu chưa chấm hoặc hình dạng lạ). */
function storedCriteria(breakdown: unknown): JobQualityCriterionResult[] {
  const criteria = asRecord(breakdown).criteria;
  // Breakdown do chính JobQualityService ghi (`StoredJobQualityBreakdown`) ⇒ tin hình dạng sau khi kiểm là mảng.
  return (Array.isArray(criteria) ? criteria : []) as JobQualityCriterionResult[];
}

const BAND_RULE_BANDS: ReadonlySet<string> = new Set<JobQualityBandRule["band"]>(["NEEDS_REVIEW", "SUGGEST_REJECT"]);

/** v2 — luật vùng trong `qualityBreakdown` đã lưu (điểm v1 không có ⇒ rỗng; bỏ phần tử hình dạng lạ). */
function storedBandRules(breakdown: unknown): JobQualityBandRule[] {
  const rules = asRecord(breakdown).bandRules;
  if (!Array.isArray(rules)) return [];
  return rules.flatMap((value): JobQualityBandRule[] => {
    const rule = asRecord(value);
    return typeof rule.band === "string" && BAND_RULE_BANDS.has(rule.band) && typeof rule.code === "string" && typeof rule.message === "string"
      ? [{ band: rule.band as JobQualityBandRule["band"], code: rule.code, message: rule.message }]
      : [];
  });
}

/**
 * Lý do từ chối tự sinh từ `qualityBreakdown` đã lưu — trang chi tiết và từ chối hàng loạt không
 * kèm lý do (bước 7). null = tin chưa chấm, hoặc không có lỗi nào được phép đưa vào lý do.
 */
export function suggestedRejectReasonOf(breakdown: unknown): string | null {
  return buildRejectReason({ criteria: storedCriteria(breakdown), bandRules: storedBandRules(breakdown) });
}

/** null = tin chưa được chấm (hoặc lần chấm lúc gửi duyệt bị lỗi). */
export function toJobQualityDto(row: JobQualityColumnsRow): JobQualityDto | null {
  // `== null` để nhận cả undefined (bản ghi dựng tay thiếu cột), không chỉ null của Prisma.
  if (row.qualityScore == null || row.qualityBand == null || row.qualityVersion == null || row.qualityScoredAt == null) {
    return null;
  }
  const breakdown = asRecord(row.qualityBreakdown);
  const criteria = storedCriteria(row.qualityBreakdown);
  const flags = Array.isArray(breakdown.flags) ? breakdown.flags.filter((flag): flag is string => typeof flag === "string") : [];
  const bandRules = storedBandRules(row.qualityBreakdown);
  const reason = typeof breakdown.reason === "string" && SCORED_REASONS.has(breakdown.reason) ? (breakdown.reason as JobQualityScoredReason) : null;

  return {
    score: row.qualityScore,
    band: row.qualityBand,
    version: row.qualityVersion,
    scoredAt: row.qualityScoredAt.toISOString(),
    scoredReason: reason,
    criteria: criteria.map(
      (c): JobQualityCriterionDto => ({
        key: c.key,
        label: c.label,
        score: c.score,
        weight: c.weight,
        issues: c.issues.map((i) => ({ code: i.code, message: i.message, penalty: i.penalty })),
      }),
    ),
    flags,
    bandRules,
    suggestedRejectReason: buildRejectReason({ criteria, bandRules }),
    outdated: row.qualityVersion !== QUALITY_SCORE_VERSION,
  };
}
