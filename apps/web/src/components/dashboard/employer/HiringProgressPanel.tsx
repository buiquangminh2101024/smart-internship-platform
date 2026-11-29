"use client";

import type { ReactNode } from "react";
import Link from "next/link";
import type { EmployerHiringProgress, HiringProgressItem } from "@sip/shared-types";
import { useEmployerHiringProgress } from "@/hooks/useEmployerDashboard";
import { formatNumber, formatVnDayMonth, formatVnTime } from "@/lib/dashboard-format";
import { daysLeft, formatDeadline } from "@/lib/job-post-display";
import { Icon } from "@/components/ui/Icon";
import { MatchedCount } from "@/components/employer/MatchedCount";
import { JobPromotionBadges } from "@/components/employer/JobPromotionBadges";
import { BlockError, BlockSkeleton } from "../BlockState";
import { Panel, PanelHead } from "../Panel";

/** Tin còn ít ngày hơn hoặc bằng số này thì hạn nộp tô marigold (khớp "Tin cần chú ý" và thứ tự của backend). */
const EXPIRING_DAYS = 7;
const PANEL_SKELETON_HEIGHT = 320;
const PUBLISHED_HREF = "/employer/jobs?status=PUBLISHED";

/**
 * "Tiến độ tuyển theo tin" (0.3, docs/05-frontend/phases/hiring-progress/PLAN.md F1): tối đa 5
 * tin đang hiển thị của công ty, giữ thứ tự "cần chú ý" backend trả về, không sắp lại.
 * Thay khối "Hiệu quả tin đang hiển thị" ở đúng vị trí cũ.
 */
export function HiringProgressPanel() {
  const progress = useEmployerHiringProgress();

  if (progress.isPending) return <BlockSkeleton height={PANEL_SKELETON_HEIGHT} />;
  if (progress.isError) {
    return (
      <BlockError
        what="tiến độ tuyển theo tin"
        onRetry={() => void progress.refetch()}
        retrying={progress.isFetching}
        minHeight={120}
      />
    );
  }

  const { items, totals } = progress.data;

  return (
    <Panel labelledBy="employer-hiring-progress-title">
      <PanelHead
        as="h2"
        id="employer-hiring-progress-title"
        title="Tiến độ tuyển theo tin"
        subtitle={items.length > 0 ? <Summary data={progress.data} /> : undefined}
      />

      {items.length === 0 ? (
        <div className="grid justify-items-center gap-3 py-6 text-center">
          <p className="max-w-md text-text-muted">
            Chưa có tin nào đang hiển thị. Tin được duyệt sẽ hiện ở đây kèm số ứng viên phù hợp và tiến độ tuyển.
          </p>
          <FootLink href="/employer/jobs">Xem tất cả tin</FootLink>
        </div>
      ) : (
        <>
          <ProgressCardList items={items} />
          <div className="border-t border-border-subtle pt-3">
            <FootLink href={PUBLISHED_HREF}>Xem tất cả {formatNumber(totals.publishedJobs)} tin đang hiển thị</FootLink>
          </div>
        </>
      )}
    </Panel>
  );
}

/** Dòng phụ dưới tiêu đề: tổng của mọi tin đang hiển thị, không chỉ 5 tin trong bảng. */
function Summary({ data }: { data: EmployerHiringProgress }) {
  const { totals, scoredAt } = data;
  return (
    <>
      Đã tuyển <Num>{formatNumber(totals.hired)}</Num>/<Num>{formatNumber(totals.hiringTarget)}</Num> người trên{" "}
      <Num>{formatNumber(totals.publishedJobs)}</Num> tin đang hiển thị · <Num>{formatNumber(totals.matched)}</Num> ứng
      viên phù hợp
      {scoredAt ? (
        <>
          {" "}
          · điểm phù hợp cập nhật lúc {formatVnTime(scoredAt)} ngày {formatVnDayMonth(scoredAt)}
        </>
      ) : null}
    </>
  );
}

/** Danh sách thẻ tiến độ tuyển theo tin (đồng bộ layout employer-portal-showcase, không tràn cột). */
function ProgressCardList({ items }: { items: HiringProgressItem[] }) {
  return (
    <ul className="grid gap-3">
      {items.map((item) => (
        <li
          key={item.jobPostId}
          className="grid gap-3 rounded-xl border border-border-subtle bg-surface-page/50 p-4 transition-colors hover:border-brand-200 hover:bg-white"
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex min-w-0 flex-wrap items-center gap-2 text-xs">
              <span className="inline-flex items-center gap-1.5 font-semibold text-success-700">
                <span aria-hidden className="h-2 w-2 rounded-full bg-success-600" />
                Đang hiển thị
              </span>
              <span aria-hidden className="text-border-default">·</span>
              <Deadline item={item} />
            </div>
            <div className="flex items-center gap-3 text-xs">
              <AutoOutreachHint item={item} />
              <Link
                href={`/employer/jobs/${item.jobPostId}`}
                className="inline-flex items-center gap-1 rounded-lg border border-border-subtle bg-white px-2.5 py-1 font-semibold text-text-strong transition-colors hover:border-brand-300 hover:text-brand-700"
              >
                Quản lý
              </Link>
            </div>
          </div>

          <div className="flex min-w-0 flex-wrap items-center gap-2">
            <Link
              href={`/employer/jobs/${item.jobPostId}`}
              className="block min-w-0 max-w-full truncate text-[15px] font-bold text-text-strong hover:text-brand-700 hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-500"
              title={item.title}
            >
              {item.title}
            </Link>
            <JobPromotionBadges featuredUntil={item.featuredUntil} urgentUntil={item.urgentUntil} />
          </div>

          <div className="grid grid-cols-2 gap-3 border-t border-border-subtle/70 pt-3 sm:grid-cols-5">
            <div className="grid gap-0.5">
              <span className="text-xs whitespace-nowrap text-text-muted">Phù hợp</span>
              <div className="text-sm">
                <Matched item={item} />
              </div>
            </div>
            <div className="grid gap-0.5">
              <span className="text-xs whitespace-nowrap text-text-muted">Đã mời</span>
              <span className="font-mono text-base font-bold text-text-strong tabular-nums">
                {formatNumber(item.invited)}
              </span>
            </div>
            <div className="grid gap-0.5">
              <span className="text-xs whitespace-nowrap text-text-muted">Nhận lời</span>
              <span className="font-mono text-base font-bold text-text-strong tabular-nums">
                {formatNumber(item.acceptedInvitations)}
              </span>
            </div>
            <div className="grid gap-0.5">
              <span className="text-xs whitespace-nowrap text-text-muted">Phỏng vấn</span>
              <span className="font-mono text-base font-bold text-text-strong tabular-nums">
                {formatNumber(item.interviewing)}
              </span>
            </div>
            <div className="col-span-2 grid gap-1 sm:col-span-1">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs whitespace-nowrap text-text-muted">Đã tuyển</span>
                <span className="text-sm">
                  <Hired item={item} />
                </span>
              </div>
              <Bar item={item} />
            </div>
          </div>
        </li>
      ))}
    </ul>
  );
}

function Matched({ item }: { item: HiringProgressItem }) {
  return (
    <MatchedCount
      jobId={item.jobPostId}
      matched={item.matched}
      matchedApplied={item.matchedApplied}
      pending={item.matchScoresAt === null}
      linked={item.ownedByViewer}
    />
  );
}

const isTargetMet = (item: HiringProgressItem) => item.hired >= item.hiringTarget;

/** "a/b"; đủ chỉ tiêu thì màu thành công kèm chữ ẩn cho trình đọc màn hình (màu không là kênh duy nhất). */
function Hired({ item }: { item: HiringProgressItem }) {
  const met = isTargetMet(item);
  return (
    <b className={`shrink-0 font-num font-bold tabular-nums ${met ? "text-success-700" : "text-text-strong"}`}>
      {formatNumber(item.hired)}/{formatNumber(item.hiringTarget)}
      {met ? <span className="sr-only"> (đã đủ chỉ tiêu)</span> : null}
    </b>
  );
}

/** Thanh đã tuyển / chỉ tiêu; số luôn nằm cạnh nên thanh chỉ để so nhanh. */
function Bar({ item }: { item: HiringProgressItem }) {
  const pct = item.hiringTarget > 0 ? Math.min(100, (item.hired / item.hiringTarget) * 100) : 0;
  return (
    <span aria-hidden className="block h-2 w-full max-w-32 min-w-16 overflow-hidden rounded-full bg-brand-50">
      <span
        className={`block h-full rounded-full ${isTargetMet(item) ? "bg-success-600" : "bg-brand-500"}`}
        style={{ width: `${pct}%` }}
      />
    </span>
  );
}

/**
 * Tin chưa bật tự mời và chưa đủ chỉ tiêu: người đăng tin thấy link sang trang tin (thẻ cài
 * đặt chỉ người đăng tin thấy), người khác cùng công ty chỉ thấy chữ.
 */
function AutoOutreachHint({ item }: { item: HiringProgressItem }) {
  if (item.autoOutreachEnabled || isTargetMet(item)) return null;
  if (!item.ownedByViewer) return <span className="text-text-muted">Chưa bật tự mời</span>;
  return (
    <Link
      href={`/employer/jobs/${item.jobPostId}`}
      className="inline-flex items-center gap-1 font-medium text-brand-700 hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-500"
      aria-label={`Bật tự mời cho tin ${item.title}`}
    >
      Bật tự mời
      <Icon name="arrow-right" size={14} />
    </Link>
  );
}

function Deadline({ item }: { item: HiringProgressItem }) {
  const left = daysLeft(item.expiresAt);
  const expiringSoon = left !== null && left <= EXPIRING_DAYS;
  return (
    <span className={`shrink-0 whitespace-nowrap ${expiringSoon ? "font-medium text-marigold-800" : "text-text-muted"}`}>
      {formatDeadline(item.expiresAt)}
    </span>
  );
}

function FootLink({ href, children }: { href: string; children: ReactNode }) {
  return (
    <Link
      href={href}
      className="inline-flex items-center gap-1 font-medium text-brand-700 hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-500"
    >
      {children}
      <Icon name="arrow-right" size={16} />
    </Link>
  );
}

function Num({ children, className = "" }: { children: ReactNode; className?: string }) {
  return <b className={`font-num font-bold tabular-nums text-text-strong ${className}`}>{children}</b>;
}
