import Link from "next/link";
import type { ReactNode } from "react";
import { Icon } from "./Icon";

export interface StatCardDelta {
  /** Ghi cả số tuyệt đối lẫn phần trăm, vd. "+17 (+29%)". */
  text: string;
  trend: "up" | "down" | "flat";
}

export interface StatCardProps {
  label: string;
  value: string | number;
  /** Đơn vị đi kèm, vd. "hồ sơ", "giờ". */
  unit?: string;
  icon?: string;
  className?: string;
  // ─── Bố cục KPI (dashboard) — bật khi có một trong các prop dưới ───
  /** Nhãn tăng giảm so với kỳ trước, đặt cạnh số. */
  delta?: StatCardDelta;
  /** Một dòng giải thích dưới số (vd. hồ sơ cũ nhất đã chờ bao lâu). */
  hint?: ReactNode;
  /** `attention` = việc đang chờ người xử lý: viền trái 3px marigold. */
  tone?: "default" | "attention";
  /** Phần minh hoạ có nhãn và số (SegmentBar, QuotaBar...). */
  footer?: ReactNode;
  /** Trang chi tiết — nhãn thẻ thành liên kết. */
  href?: string;
  /**
   * Đi cùng `href`: **cả thẻ** là một link, cuối thẻ ghi `"{cta} →"` (vd. "Xem hồ sơ chờ").
   * Không có thì chỉ nhãn là link như cũ. Khi dùng, `footer` không được chứa link (không lồng link).
   */
  cta?: string;
  /** Thay cho `href` khi chưa có trang đích — nhãn thẻ thành nút (vd. báo "đang cập nhật"). */
  onClick?: () => void;
}

const deltaIcon: Record<StatCardDelta["trend"], string> = {
  up: "trending-up",
  down: "trending-down",
  flat: "minus",
};

/**
 * Hai bố cục: ngang gọn (các trang `jobs`, `admin/jobs` — chỉ label/value/unit/icon)
 * và thẻ KPI của dashboard (số 36px, nhãn tăng giảm, minh hoạ) khi có
 * `delta`/`hint`/`tone`/`footer`/`href`/`onClick`. Thêm `cta` cạnh `href` thì cả thẻ là link.
 */
export function StatCard(props: StatCardProps) {
  const { label, value, unit, icon, className = "", delta, hint, tone, footer, href, onClick, cta } = props;
  const isKpi =
    delta !== undefined ||
    hint !== undefined ||
    tone !== undefined ||
    footer !== undefined ||
    href !== undefined ||
    onClick !== undefined;

  if (!isKpi) {
    return (
      <div className={["flex items-center gap-4 rounded-2xl border border-border-subtle bg-white p-5 shadow-[0_1px_3px_rgba(13,17,23,0.04)]", className].join(" ")}>
        {icon ? (
          <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl bg-brand-50 text-brand-600">
            <Icon name={icon} size={22} />
          </span>
        ) : null}
        <div className="grid gap-0.5">
          <span className="font-mono text-2xl font-extrabold text-text-strong">
            {value}
            {unit ? <span className="ml-1 font-sans text-sm font-normal text-text-muted">{unit}</span> : null}
          </span>
          <span className="text-sm font-medium text-text-muted">{label}</span>
        </div>
      </div>
    );
  }

  const attention = tone === "attention";
  const cardLink = href !== undefined && cta !== undefined;

  // Kích thước theo mẫu bản C (docs/temp/ui-compare): ô icon 32px, nhãn đậm
  // màu muted, số 36px đậm, thẻ padding 16px, phần minh hoạ dính đáy thẻ.
  const cardClass = [
    "flex flex-col gap-2.5 rounded-2xl border bg-surface-card p-5 text-sm shadow-[0_1px_3px_rgba(13,17,23,0.04)]",
    attention ? "border-marigold-300 shadow-[inset_3px_0_0_var(--color-marigold-500)]" : "border-border-subtle",
    cardLink
      ? `group transition-all duration-200 hover:-translate-y-0.5 hover:shadow-[0_10px_28px_-6px_rgba(13,17,23,0.09)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-500 ${
          attention ? "hover:border-marigold-500" : "hover:border-brand-300"
        }`
      : "",
    className,
  ].join(" ");

  const body = (
    <>
      <div className="flex items-center gap-3">
        {icon ? (
          <span
            aria-hidden
            className={`grid h-8 w-8 shrink-0 place-items-center rounded-lg ${
              attention ? "bg-marigold-100 text-marigold-800" : "bg-brand-50 text-brand-600"
            }`}
          >
            <Icon name={icon} size={18} />
          </span>
        ) : null}
        <h3 className="font-semibold text-text-muted">
          {cardLink ? (
            label
          ) : href ? (
            <Link href={href} className="transition-colors hover:text-brand-700 hover:underline">
              {label}
            </Link>
          ) : onClick ? (
            <button
              type="button"
              onClick={onClick}
              className="cursor-pointer text-left transition-colors hover:text-brand-700 hover:underline"
            >
              {label}
            </button>
          ) : (
            label
          )}
        </h3>
      </div>

      <div className="flex flex-wrap items-baseline gap-x-2">
        <span className="font-num text-[36px] leading-[1.1] font-bold tabular-nums text-text-strong">{value}</span>
        {unit ? <span className="text-text-muted">{unit}</span> : null}
      </div>

      {delta || hint ? (
        <div className="flex min-h-6 flex-wrap items-center gap-2 text-text-muted">
          {delta ? (
            <span
              className={`inline-flex items-center gap-1 rounded-full px-2 py-px font-bold ${
                delta.trend === "up" ? "bg-success-100 text-success-700" : "bg-surface-hover text-text-body"
              }`}
            >
              {delta.trend === "up" ? null : <Icon name={deltaIcon[delta.trend]} size={14} />}
              {delta.text}
            </span>
          ) : null}
          {hint ? <span>{hint}</span> : null}
        </div>
      ) : null}

      {footer ? (
        <div className="mt-auto flex flex-col gap-2 border-t border-border-subtle pt-3">{footer}</div>
      ) : null}

      {cardLink ? (
        <span className={`${footer ? "" : "mt-auto "}inline-flex items-center gap-1 pt-1 font-semibold text-brand-700 group-hover:underline`}>
          {cta}
          <Icon name="arrow-right" size={16} />
        </span>
      ) : null}
    </>
  );

  return cardLink ? (
    <Link href={href} className={cardClass}>
      {body}
    </Link>
  ) : (
    <article className={cardClass}>{body}</article>
  );
}
