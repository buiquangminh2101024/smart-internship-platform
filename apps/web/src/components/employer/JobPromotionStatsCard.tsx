"use client";

import type { JobPromotionPeriodStats, JobPromotionStatsItem } from "@sip/shared-types";
import { useJobPromotionHistory } from "@/hooks/useJobPromotions";
import { formatDecimal, formatNumber, formatVnDate } from "@/lib/dashboard-format";
import { PROMOTION_TYPE_ICON, PROMOTION_TYPE_LABEL, formatVnDateTime } from "@/lib/job-promotions";
import { Badge } from "@/components/ui/Badge";
import { Card } from "@/components/ui/Card";
import { Icon } from "@/components/ui/Icon";

// Thẻ "Hiệu quả tăng hiển thị" (AD-30, docs/05-frontend/phases/job-promotions/PLAN.md F5): mỗi lần
// dùng lượt một dòng, so trung bình mỗi ngày trước và trong lúc tăng hiển thị. Chỉ hiện khi tin đã
// từng dùng lượt. Trả số thô, không kết luận "hiệu quả / không hiệu quả".

const TITLE_ID = "job-promotion-stats-title";

function Num({ children }: { children: string }) {
  return <span className="font-num font-bold tabular-nums text-text-strong">{children}</span>;
}

function periodLabel(item: JobPromotionStatsItem): string {
  if (item.type === "REFRESH") return `Làm mới lúc ${formatVnDateTime(item.startAt)} · tính 3 ngày sau đó`;
  return `${formatVnDate(item.startAt)} – ${item.endAt ? formatVnDate(item.endAt) : "…"}`;
}

/** "2,0 → 5,5 / ngày", hoặc chỉ số "trong" khi chưa đủ dữ liệu "trước". */
function Comparison({
  label,
  before,
  during,
  pick,
}: {
  label: string;
  before: JobPromotionPeriodStats | null;
  during: JobPromotionPeriodStats;
  pick: (stats: JobPromotionPeriodStats) => number;
}) {
  return (
    <div className="flex flex-wrap items-baseline justify-between gap-x-3 text-[13px]">
      <span className="text-text-muted">{label}</span>
      <span className="text-text-body">
        {before ? (
          <>
            <Num>{formatDecimal(pick(before))}</Num>
            <span className="sr-only"> trước, </span>
            <span aria-hidden> → </span>
          </>
        ) : null}
        <Num>{formatDecimal(pick(during))}</Num> / ngày
      </span>
    </div>
  );
}

/** Lượt xem tăng mà hồ sơ không tăng (F5) — gợi ý trung tính, hiện một lần cho cả thẻ. */
function viewsUpOnly({ before, during }: JobPromotionStatsItem): boolean {
  return before !== null && during.viewsPerDay > before.viewsPerDay && during.applicationsPerDay <= before.applicationsPerDay;
}

function StatsRow({ item }: { item: JobPromotionStatsItem }) {
  const { before, during } = item;
  return (
    <li className="grid gap-2 border-t border-border-subtle pt-3 first:border-t-0 first:pt-0">
      <div className="flex items-start justify-between gap-2">
        <div className="flex min-w-0 items-start gap-2">
          <Icon name={PROMOTION_TYPE_ICON[item.type]} size={16} className="mt-0.5 shrink-0 text-text-muted" />
          <div className="grid min-w-0 gap-0.5">
            <span className="text-sm font-semibold text-text-strong">{PROMOTION_TYPE_LABEL[item.type]}</span>
            <span className="text-[13px] text-text-muted">{periodLabel(item)}</span>
          </div>
        </div>
        {item.isActive ? (
          <span className="shrink-0 whitespace-nowrap">
            <Badge tone="brand">Đang hiệu lực</Badge>
          </span>
        ) : null}
      </div>

      {item.type === "FEATURED" ? (
        <p className="text-[13px] text-text-body">
          Xuất hiện <Num>{formatNumber(item.featuredImpressions ?? 0)}</Num> · bấm <Num>{formatNumber(item.featuredClicks ?? 0)}</Num>
          {item.featuredClickRate !== null ? (
            <>
              {" "}
              · tỉ lệ bấm <Num>{`${formatDecimal(item.featuredClickRate * 100)}%`}</Num>
            </>
          ) : null}
        </p>
      ) : null}

      <div className="grid gap-1">
        <Comparison label="Lượt xem" before={before} during={during} pick={(stats) => stats.viewsPerDay} />
        <Comparison label="Hồ sơ" before={before} during={during} pick={(stats) => stats.applicationsPerDay} />
      </div>
      {before === null ? (
        <p className="text-[13px] text-text-muted">Chưa đủ dữ liệu để so sánh với trước khi dùng lượt.</p>
      ) : (
        <p className="text-[13px] text-text-muted">
          Trước: trung bình <span className="font-num tabular-nums">{before.days}</span> ngày liền trước · trong:{" "}
          <span className="font-num tabular-nums">{during.days}</span> ngày
        </p>
      )}
    </li>
  );
}

export function JobPromotionStatsCard({ jobId }: { jobId: string }) {
  const { data } = useJobPromotionHistory(jobId);
  if (!data || data.items.length === 0) return null;

  return (
    <Card padding="md" className="grid gap-3" aria-labelledby={TITLE_ID}>
      <h2 id={TITLE_ID} className="text-xs font-semibold tracking-wide text-text-subtle uppercase">
        Hiệu quả tăng hiển thị
      </h2>
      <ul className="grid gap-3">
        {data.items.map((item) => (
          <StatsRow key={item.id} item={item} />
        ))}
      </ul>
      {data.items.some(viewsUpOnly) ? (
        <p className="border-t border-border-subtle pt-3 text-[13px] text-text-body">
          Lượt xem tăng nhưng số hồ sơ chưa tăng. Bạn có thể xem lại mô tả, yêu cầu và mức lương của tin.
        </p>
      ) : null}
    </Card>
  );
}
