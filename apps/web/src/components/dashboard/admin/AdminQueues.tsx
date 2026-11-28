"use client";

import Link from "next/link";
import { Fragment, type ReactNode } from "react";
import type { AdminDashboardOverview } from "@sip/shared-types";
import type { ModerationQueue } from "@/hooks/useAdminDashboard";
import { formatNumber, formatWaited } from "@/lib/dashboard-format";
import { Icon } from "@/components/ui/Icon";
import { SplitBar, type SplitSegment } from "./AdminPanel";

export const QUEUE_META: Record<ModerationQueue, { title: string; icon: string; unit: string }> = {
  jobPosts: { title: "Tin chờ duyệt", icon: "clipboard-check", unit: "tin" },
  companies: { title: "Công ty chờ xác minh", icon: "building-2", unit: "công ty" },
  catalog: { title: "Danh mục chờ duyệt", icon: "tag", unit: "mục" },
};

export const QUEUE_ORDER: ModerationQueue[] = ["jobPosts", "companies", "catalog"];

/*
 * Bản D2 (docs/05-frontend/phases/dashboard-v2/PLAN.md, A2): thẻ hàng chờ dẫn sang trang quản lý,
 * trang đó mặc định lọc "Chờ duyệt". Danh mục gồm hai trang nên thẻ không phải một link mà có hai
 * link ở cuối thẻ (Q1).
 */
const QUEUE_LINK: Record<Exclude<ModerationQueue, "catalog">, { href: string; cta: string }> = {
  jobPosts: { href: "/admin/jobs", cta: "Xem tin chờ duyệt" },
  companies: { href: "/admin/companies", cta: "Xem công ty chờ" },
};

const CARD_CLASS =
  "flex flex-col gap-3.5 rounded-2xl border border-border-subtle bg-surface-card p-5 text-left text-[15px] shadow-xs";

const LINK_CARD_CLASS = `group ${CARD_CLASS} transition-all duration-200 motion-reduce:transition-none hover:-translate-y-0.5 hover:border-brand-300 hover:shadow-[0_12px_32px_-8px_rgba(217,119,6,0.14)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-500`;

function segmentsOf(queue: ModerationQueue, queues: AdminDashboardOverview["queues"]): SplitSegment[] {
  if (queue === "jobPosts") {
    const w = queues.jobPosts.wait;
    return [
      { label: "Dưới 6 giờ", value: w.under6h, color: "bg-marigold-300" },
      { label: "6 – 24 giờ", value: w.sixTo24h, color: "bg-marigold-500" },
      { label: "Trên 24 giờ", value: w.over24h, color: "bg-marigold-800" },
    ];
  }
  if (queue === "companies") {
    const w = queues.companies.wait;
    return [
      { label: "Dưới 24 giờ", value: w.under24h, color: "bg-marigold-300" },
      { label: "1 – 2 ngày", value: w.oneToTwoDays, color: "bg-marigold-500" },
      { label: "Trên 2 ngày", value: w.over2Days, color: "bg-marigold-800" },
    ];
  }
  const c = queues.catalog;
  return [
    { label: "Kỹ năng", value: c.skills, color: "bg-brand-600" },
    { label: "Trường", value: c.universities, color: "bg-brand-400" },
    { label: "Ngành", value: c.majors, color: "bg-brand-200" },
  ];
}

/** "Tin cũ nhất đã chờ 20 giờ, yêu cầu công ty cũ nhất đã chờ 1 ngày, …" — bỏ vế của hàng chờ trống. */
function oldestSummary(queues: AdminDashboardOverview["queues"]): ReactNode {
  const parts: Array<[string, string]> = [];
  if (queues.jobPosts.oldestSince) parts.push(["tin cũ nhất đã chờ", formatWaited(queues.jobPosts.oldestSince)]);
  if (queues.companies.oldestSince)
    parts.push(["yêu cầu công ty cũ nhất đã chờ", formatWaited(queues.companies.oldestSince)]);
  if (queues.catalog.oldestSince) parts.push(["đề xuất danh mục cũ nhất", formatWaited(queues.catalog.oldestSince)]);
  if (parts.length === 0) return "Không có mục nào chờ duyệt.";
  return (
    <>
      {parts.map(([text, value], i) => (
        <Fragment key={text}>
          {i === 0 ? text.charAt(0).toUpperCase() + text.slice(1) : text} <b className="text-text-strong">{value}</b>
          {i < parts.length - 1 ? ", " : "."}
        </Fragment>
      ))}
    </>
  );
}

export interface AdminQueuesProps {
  queues: AdminDashboardOverview["queues"];
}

/** "Hàng chờ": câu tóm tắt mốc chờ lâu nhất và ba thẻ dẫn sang trang quản lý. */
export function AdminQueues({ queues }: AdminQueuesProps) {
  return (
    <section aria-labelledby="admin-queues-title">
      <div className="mb-3 flex flex-wrap items-baseline gap-x-2.5 gap-y-1">
        <h2 id="admin-queues-title" className="text-base font-bold text-text-strong">
          Hàng chờ
        </h2>
        <p className="text-[13px] text-text-muted">{oldestSummary(queues)}</p>
      </div>
      <div className="grid grid-cols-1 gap-4 @[900px]:grid-cols-3">
        {QUEUE_ORDER.map((queue) => {
          const body = (
            <QueueCardBody
              queue={queue}
              total={queues[queue].total}
              oldestSince={queues[queue].oldestSince}
              segments={segmentsOf(queue, queues)}
            />
          );
          if (queue === "catalog") {
            const c = queues.catalog;
            return (
              <section key={queue} aria-label={QUEUE_META.catalog.title} className={CARD_CLASS}>
                {body}
                <span className="mt-auto flex flex-wrap gap-x-4 gap-y-1 pt-1">
                  <CatalogLink href="/admin/skills" label="Kỹ năng" count={c.skills} />
                  <CatalogLink href="/admin/education-catalog" label="Trường, ngành" count={c.universities + c.majors} />
                </span>
              </section>
            );
          }
          const link = QUEUE_LINK[queue];
          return (
            <Link key={queue} href={link.href} className={LINK_CARD_CLASS}>
              {body}
              <span className="mt-auto inline-flex items-center gap-1 pt-1 text-[13px] font-semibold text-brand-700 group-hover:underline">
                {link.cta}
                <Icon name="arrow-right" size={16} />
              </span>
            </Link>
          );
        })}
      </div>
    </section>
  );
}

function CatalogLink({ href, label, count }: { href: string; label: string; count: number }) {
  return (
    <Link
      href={href}
      className="inline-flex items-center gap-1 rounded text-[13px] font-semibold text-brand-700 hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-500"
    >
      {label} <span className="tabular-nums">{formatNumber(count)}</span>
      <Icon name="arrow-right" size={16} />
    </Link>
  );
}

function QueueCardBody({
  queue,
  total,
  oldestSince,
  segments,
}: {
  queue: ModerationQueue;
  total: number;
  oldestSince: string | null;
  segments: SplitSegment[];
}) {
  const meta = QUEUE_META[queue];
  return (
    <>
      <span className="flex items-center gap-2.5">
        <span aria-hidden className="grid h-8 w-8 place-items-center rounded-[9px] bg-brand-50 text-brand-600">
          <Icon name={meta.icon} size={18} />
        </span>
        <span className="flex-1 font-bold text-text-strong">{meta.title}</span>
      </span>
      <span className="flex items-end gap-3">
        <span>
          <span className="font-mono text-4xl leading-none font-extrabold tracking-tight text-text-strong tabular-nums">
            {formatNumber(total)}
          </span>
          <span className="ml-1.5 text-sm text-text-muted">{meta.unit}</span>
        </span>
        <span className="ml-auto text-right leading-[1.3]">
          <span className="block text-xs text-text-muted">Chờ lâu nhất</span>
          {oldestSince ? (
            <span className="inline-flex items-center gap-1 font-bold text-marigold-800">
              <Icon name="clock" size={16} />
              {formatWaited(oldestSince)}
            </span>
          ) : (
            <span className="font-bold text-text-muted">Không có</span>
          )}
        </span>
      </span>
      <SplitBar
        segments={segments}
        label={queue === "catalog" ? "Theo loại danh mục" : "Theo thời gian chờ"}
      />
    </>
  );
}
