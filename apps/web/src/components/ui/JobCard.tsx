import type { ReactNode } from "react";
import Link from "next/link";
import type { JobPostStatus } from "@sip/shared-types";
import { JOB_STATUS_LABEL } from "@/lib/job-post-display";
import { Card } from "./Card";
import { Icon } from "./Icon";
import { Badge } from "./Badge";

export interface JobCardProps {
  title: string;
  company: string;
  location?: string | undefined;
  /** Chuỗi lương đã format sẵn, vd. "4 – 6 triệu / tháng". */
  salary?: string | undefined;
  tags?: string[] | undefined;
  isNew?: boolean | undefined;
  /** AD-30 — tin đang nổi bật (chỉ khối Việc làm nổi bật truyền). */
  featured?: boolean | undefined;
  /** AD-30 — tin còn hiệu lực tuyển gấp. */
  urgent?: boolean | undefined;
  /** Trạng thái tin — hiện badge theo từ vựng chung (Nháp/Chờ duyệt/...). */
  status?: JobPostStatus | undefined;
  /** Công ty đã được Admin xác minh. */
  verified?: boolean | undefined;
  /** Chuỗi hạn nộp đã format sẵn, vd. "Còn 30 ngày". */
  deadline?: string | undefined;
  /** Khu vực hành động/ghi chú ở cuối card (vd. nút Sửa/Đóng tin). */
  footer?: ReactNode | undefined;
  onClick?: (() => void) | undefined;
  /**
   * Có thì tiêu đề là link phủ cả thẻ (bấm chỗ nào trên thẻ cũng mở, Tab tới được, Ctrl+bấm mở
   * tab mới). Không đặt cùng `onClick`, và `footer` khi đó không nên chứa phần tử bấm được.
   */
  href?: string | undefined;
}

export function JobCard({
  title,
  company,
  location,
  salary,
  tags = [],
  isNew,
  featured,
  urgent,
  status,
  verified,
  deadline,
  footer,
  onClick,
  href,
}: JobCardProps) {
  const statusInfo = status ? JOB_STATUS_LABEL[status] : undefined;

  return (
    <Card padding="md" interactive={!!onClick || !!href} onClick={onClick} className={`grid gap-3${href ? " relative" : ""}`}>
      {/* flex-wrap: thẻ hẹp (khối Việc làm nổi bật 3 cột) thì huy hiệu xuống dòng thay vì cắt tên tin. */}
      <div className="flex flex-wrap items-start justify-between gap-x-3 gap-y-2">
        <div className="flex min-w-0 items-center gap-3">
          <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-brand-50 border border-brand-100 text-sm font-extrabold text-brand-700">
            {company.charAt(0).toUpperCase()}
          </span>
          <div className="grid min-w-0 gap-0.5">
            {href ? (
              <Link
                href={href}
                className="truncate text-[15px] font-bold text-text-strong outline-none after:absolute after:inset-0 after:rounded-2xl focus-visible:after:ring-2 focus-visible:after:ring-brand-300"
              >
                {title}
              </Link>
            ) : (
              <span className="truncate text-[15px] font-bold text-text-strong">{title}</span>
            )}
            <span className="inline-flex items-center gap-1 truncate text-sm text-text-muted">
              {company}
              {verified ? <Icon name="badge-check" size={14} title="Đã xác minh" className="text-success-600" /> : null}
            </span>
          </div>
        </div>
        <div className="flex shrink-0 flex-wrap items-center gap-2">
          {statusInfo ? <Badge tone={statusInfo.tone}>{statusInfo.label}</Badge> : null}
          {featured ? (
            <Badge tone="brand" icon="star">
              Nổi bật
            </Badge>
          ) : null}
          {urgent ? (
            <Badge tone="danger" icon="zap">
              Tuyển gấp
            </Badge>
          ) : null}
          {isNew ? <Badge tone="accent">Mới</Badge> : null}
        </div>
      </div>
      <div className="flex flex-wrap gap-x-4 gap-y-1 text-sm text-text-muted">
        {location ? (
          <span className="inline-flex items-center gap-1">
            <Icon name="map-pin" size={14} />
            {location}
          </span>
        ) : null}
        {salary ? (
          <span className="inline-flex items-center gap-1">
            <Icon name="wallet" size={14} />
            {salary}
          </span>
        ) : null}
        {deadline ? (
          <span className="inline-flex items-center gap-1">
            <Icon name="calendar-clock" size={14} />
            {deadline}
          </span>
        ) : null}
      </div>
      {tags.length > 0 ? (
        <div className="flex flex-wrap gap-1.5">
          {tags.map((tag) => (
            <Badge key={tag} tone="neutral">
              {tag}
            </Badge>
          ))}
        </div>
      ) : null}
      {footer ? <div className="flex flex-wrap items-center gap-2 border-t border-border-subtle pt-3">{footer}</div> : null}
    </Card>
  );
}
