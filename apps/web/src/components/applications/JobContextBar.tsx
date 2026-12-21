"use client";

import Link from "next/link";
import type { EmployerApplicationJobCount } from "@sip/shared-types";
import { useEmployerJobPost } from "@/hooks/useJobPosts";
import { formatNumber, formatVnDate } from "@/lib/dashboard-format";
import { JOB_STATUS_LABEL, daysLeft } from "@/lib/job-post-display";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { Icon } from "@/components/ui/Icon";
import { BlockSkeleton } from "@/components/dashboard/BlockState";
import { candidateSearchHref } from "@/components/employer/MatchedCount";

/** Hạn nộp hoặc mốc đóng của tin, theo trạng thái. */
function deadlineText(job: { status: string; expiresAt: string | null; closedAt: string | null }): string | null {
  if (job.status === "CLOSED" && job.closedAt) return `Đóng ngày ${formatVnDate(job.closedAt)}`;
  if (!job.expiresAt) return job.status === "PUBLISHED" ? "Chưa đặt hạn nộp" : null;
  const left = daysLeft(job.expiresAt);
  const date = formatVnDate(job.expiresAt);
  if (job.status === "EXPIRED" || (left !== null && left < 0)) return `Hết hạn ngày ${date}`;
  if (left === 0) return `Hạn nộp ${date} · hết hạn hôm nay`;
  return `Hạn nộp ${date} · còn ${left} ngày`;
}

/**
 * Dải đầu trang "Ứng viên" khi đang lọc một tin (employer-application-pages mục 3.2): tên tin,
 * trạng thái, hạn nộp, số hồ sơ, đường sang trang tin và bỏ lọc. Lỗi khi tải tin thì vẫn hiện
 * tên lấy từ `jobCounts`, không chặn danh sách.
 */
export function JobContextBar({
  jobPostId,
  count,
  onClear,
}: {
  jobPostId: string;
  /** Dòng của tin trong `jobCounts` (số hồ sơ khớp tìm kiếm); không có khi tin chưa có hồ sơ. */
  count: EmployerApplicationJobCount | undefined;
  onClear: () => void;
}) {
  const job = useEmployerJobPost(jobPostId);
  if (job.isPending) return <BlockSkeleton height={104} />;

  const title = job.data?.title ?? count?.title ?? "Tin tuyển dụng";
  const status = job.data?.status ?? count?.status;
  const deadline = job.data ? deadlineText(job.data) : null;
  const visible = status === "PUBLISHED";
  const jobHref = `/employer/jobs/${encodeURIComponent(jobPostId)}`;

  return (
    <Card
      as="section"
      padding="sm"
      aria-labelledby="job-context-title"
      className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between sm:p-5"
    >
      <div className="flex min-w-0 flex-col gap-1.5">
        <Link
          href={jobHref}
          className="inline-flex w-fit items-center gap-1 text-[13px] font-semibold text-text-muted hover:text-brand-700 hover:underline"
        >
          <Icon name="arrow-left" size={14} />
          Tin tuyển dụng
        </Link>
        <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1">
          <h2 id="job-context-title" className="text-xl font-bold tracking-tight break-words text-text-strong">
            {title}
          </h2>
          {status ? <Badge tone={JOB_STATUS_LABEL[status].tone}>{JOB_STATUS_LABEL[status].label}</Badge> : null}
        </div>
        <p className="flex flex-wrap gap-x-2 gap-y-1 text-text-muted">
          {deadline ? (
            <>
              <span>{deadline}</span>
              <span aria-hidden>·</span>
            </>
          ) : null}
          <span>
            <span className="font-num font-semibold text-text-strong tabular-nums">{formatNumber(count?.count ?? 0)}</span> hồ sơ
          </span>
          {/* Trang tìm ứng viên chỉ người đăng tin mở được (B3). */}
          {visible && job.data?.isOwner ? (
            <>
              <span aria-hidden>·</span>
              <Link href={candidateSearchHref(jobPostId)} className="font-semibold text-brand-700 hover:underline">
                Tìm ứng viên phù hợp chưa nộp →
              </Link>
            </>
          ) : null}
        </p>
        {status && !visible ? (
          <p className="text-[13px] text-text-muted">
            Tin đã ngừng nhận hồ sơ. Điểm phù hợp chỉ xem được ở trang chi tiết từng hồ sơ.
          </p>
        ) : null}
      </div>
      <div className="flex shrink-0 gap-2">
        <Button as="a" href={jobHref} variant="secondary" size="sm" icon="file-text">
          Xem tin
        </Button>
        <Button variant="ghost" size="sm" icon="x" onClick={onClear}>
          Bỏ lọc tin
        </Button>
      </div>
    </Card>
  );
}
