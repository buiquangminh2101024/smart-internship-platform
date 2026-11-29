"use client";

import { useState } from "react";
import type { JobPostPromotionsDto, JobPromotionBalanceDto, JobPromotionBalanceItem, JobPromotionType } from "@sip/shared-types";
import { useApplyPromotion, useJobPromotionHistory, usePromotionBalance } from "@/hooks/useJobPromotions";
import { useEmployerMe } from "@/hooks/useEmployerMe";
import { formatVnDate } from "@/lib/dashboard-format";
import {
  PROMOTION_ACTION_LABEL,
  PROMOTION_TYPE_DESCRIPTION,
  PROMOTION_TYPE_ICON,
  PROMOTION_TYPE_LABEL,
  formatVnDateTime,
  isActiveUntil,
  promotionErrorMessage,
} from "@/lib/job-promotions";
import { Button } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { ConfirmDialog } from "@/components/ui/ConfirmDialog";
import { Icon } from "@/components/ui/Icon";

// Thẻ "Tăng hiển thị" ở cột phải trang tin (AD-30, docs/05-frontend/phases/job-promotions/PLAN.md F3).
// Chỉ hiện với tin đang hiển thị. Mọi thành viên công ty dùng được lượt (Q3).

const TITLE_ID = "job-promotion-title";
const DAY_MS = 24 * 60 * 60 * 1000;

/** Dòng trạng thái hiện tại của một loại. */
function statusLine(type: JobPromotionType, state: JobPostPromotionsDto): string {
  if (type === "FEATURED") {
    return isActiveUntil(state.featuredUntil) ? `Đang nổi bật đến ${formatVnDate(state.featuredUntil!)}` : "Chưa nổi bật";
  }
  if (type === "URGENT") {
    return isActiveUntil(state.urgentUntil) ? `Đang tuyển gấp đến ${formatVnDate(state.urgentUntil!)}` : "Chưa gắn tuyển gấp";
  }
  if (!state.lastRefreshAt) return "Chưa làm mới lần nào";
  const last = `Làm mới lần cuối ${formatVnDateTime(state.lastRefreshAt)}`;
  return isActiveUntil(state.refreshAvailableAt) ? `${last}, làm mới lại được sau ${formatVnDateTime(state.refreshAvailableAt!)}` : last;
}

/** Đang trong hiệu lực / chưa hết 24 giờ ⇒ chưa dùng được loại này. */
function blockedNow(type: JobPromotionType, state: JobPostPromotionsDto): boolean {
  if (type === "FEATURED") return isActiveUntil(state.featuredUntil);
  if (type === "URGENT") return isActiveUntil(state.urgentUntil);
  return isActiveUntil(state.refreshAvailableAt);
}

/** Ngày kết thúc dự kiến nếu dùng ngay: now + số ngày, cắt về ngày hết gói (giống server). */
function expectedEnd(item: JobPromotionBalanceItem, balance: JobPromotionBalanceDto): string | null {
  if (item.nextDurationDays === null) return null;
  const end = Date.now() + item.nextDurationDays * DAY_MS;
  const subscriptionEnd = balance.subscriptionEndsAt ? Date.parse(balance.subscriptionEndsAt) : end;
  return formatVnDate(Math.min(end, subscriptionEnd));
}

function confirmMessage(item: JobPromotionBalanceItem, balance: JobPromotionBalanceDto): string {
  const end = expectedEnd(item, balance);
  const effect =
    item.type === "REFRESH"
      ? "Tin lên lại đầu danh sách mới nhất ở trang tìm việc."
      : `${PROMOTION_TYPE_DESCRIPTION[item.type]} Hiệu lực đến ${end}.`;
  // Server dùng lượt gói trước, hết mới lấy lượt mua lẻ (đợt 2).
  const source = item.planUsed < item.planTotal ? "trong gói" : "mua lẻ";
  return `${effect} Bạn dùng 1 lượt ${PROMOTION_TYPE_LABEL[item.type].toLowerCase()} ${source}, lượt đã dùng không hoàn lại.`;
}

function PromotionRow({
  item,
  state,
  busy,
  canBuy,
  onPick,
}: {
  item: JobPromotionBalanceItem;
  state: JobPostPromotionsDto;
  busy: boolean;
  /** Quản trị viên công ty ⇒ hết lượt thì mời mua thêm (F4b); thành viên khác xem các gói. */
  canBuy: boolean;
  onPick: (type: JobPromotionType) => void;
}) {
  const blocked = blockedNow(item.type, state);
  const active = item.type !== "REFRESH" && blocked;
  return (
    <li className="grid gap-2 border-t border-border-subtle pt-3 first:border-t-0 first:pt-0">
      <div className="flex items-start gap-2">
        <Icon name={PROMOTION_TYPE_ICON[item.type]} size={16} className={active ? "mt-0.5 shrink-0 text-brand-600" : "mt-0.5 shrink-0 text-text-muted"} />
        <div className="grid min-w-0 gap-0.5">
          <span className="text-sm font-semibold text-text-strong">{PROMOTION_TYPE_LABEL[item.type]}</span>
          <span className="text-[13px] text-text-muted">{statusLine(item.type, state)}</span>
        </div>
      </div>
      {item.remaining > 0 ? (
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span className="text-[13px] text-text-body">
            Còn <span className="font-num font-bold tabular-nums text-text-strong">{item.remaining}</span> lượt
            {item.nextDurationDays !== null ? (
              <>
                {" "}
                · mỗi lượt <span className="font-num tabular-nums">{item.nextDurationDays}</span> ngày
              </>
            ) : null}
          </span>
          <Button type="button" size="sm" variant="secondary" disabled={blocked || busy} onClick={() => onPick(item.type)}>
            {PROMOTION_ACTION_LABEL[item.type]}
          </Button>
        </div>
      ) : (
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span className="text-[13px] text-text-muted">
            {item.purchased > 0 ? "Đã dùng hết lượt trong gói và lượt mua thêm" : "Đã dùng hết lượt trong gói"}
          </span>
          {canBuy ? (
            <Button as="a" href="/employer/subscription#mua-luot" size="sm" variant="ghost" iconAfter="arrow-right">
              Mua thêm lượt
            </Button>
          ) : (
            <Button as="a" href="/employer/subscription" size="sm" variant="ghost" iconAfter="arrow-right">
              Xem các gói
            </Button>
          )}
        </div>
      )}
    </li>
  );
}

export function JobPromotionCard({ jobId }: { jobId: string }) {
  const balanceQuery = usePromotionBalance();
  const stateQuery = useJobPromotionHistory(jobId);
  const apply = useApplyPromotion(jobId);
  const { data: me } = useEmployerMe();
  const canBuy = me?.employer?.isCompanyAdmin ?? false;
  const [picked, setPicked] = useState<JobPromotionType | null>(null);
  const [feedback, setFeedback] = useState<{ tone: "success" | "error"; text: string } | null>(null);

  const heading = (
    <h2 id={TITLE_ID} className="text-xs font-semibold tracking-wide text-text-subtle uppercase">
      Tăng hiển thị
    </h2>
  );

  if (balanceQuery.isPending || stateQuery.isPending) {
    return (
      <Card padding="md" className="grid gap-3" aria-busy="true">
        {heading}
        <span className="h-32 animate-pulse rounded-lg bg-surface-page" />
      </Card>
    );
  }
  if (balanceQuery.isError || stateQuery.isError) {
    return (
      <Card padding="md" className="grid gap-3">
        {heading}
        <p className="text-sm text-text-body">Không tải được lượt tăng hiển thị.</p>
        <Button
          type="button"
          size="sm"
          variant="secondary"
          icon="refresh-cw"
          onClick={() => {
            void balanceQuery.refetch();
            void stateQuery.refetch();
          }}
        >
          Thử lại
        </Button>
      </Card>
    );
  }

  const balance = balanceQuery.data;
  const state = stateQuery.data;
  const pickedItem = picked ? balance.items.find((item) => item.type === picked) ?? null : null;

  async function confirm() {
    if (!picked) return;
    const type = picked;
    try {
      const result = await apply.mutateAsync(type);
      const end = result.promotion.endAt ? ` đến ${formatVnDate(result.promotion.endAt)}` : "";
      setFeedback({
        tone: "success",
        text: type === "REFRESH" ? "Đã làm mới tin. Tin đã lên đầu danh sách mới nhất." : `Đã ${PROMOTION_ACTION_LABEL[type].toLowerCase()}${end}.`,
      });
    } catch (error) {
      setFeedback({ tone: "error", text: promotionErrorMessage(error) });
    } finally {
      setPicked(null);
    }
  }

  return (
    <Card padding="md" className="grid gap-3" aria-labelledby={TITLE_ID}>
      {heading}
      {balance.subscriptionId === null ? (
        <div className="grid gap-2">
          <p className="text-sm text-text-body">Công ty chưa có gói đang dùng nên chưa có lượt tăng hiển thị.</p>
          <Button as="a" href="/employer/subscription" size="sm" variant="secondary" iconAfter="arrow-right">
            Xem các gói
          </Button>
        </div>
      ) : (
        <>
          <ul className="grid gap-3">
            {balance.items.map((item) => (
              <PromotionRow
                key={item.type}
                item={item}
                state={state}
                busy={apply.isPending}
                canBuy={canBuy}
                onPick={(type) => {
                  setFeedback(null);
                  setPicked(type);
                }}
              />
            ))}
          </ul>
          {balance.subscriptionEndsAt ? (
            <p className="text-[13px] text-text-muted">Lượt hết hạn cùng gói {balance.planName} ngày {formatVnDate(balance.subscriptionEndsAt)}.</p>
          ) : null}
        </>
      )}
      {feedback ? (
        <p
          role={feedback.tone === "error" ? "alert" : "status"}
          className={feedback.tone === "error" ? "text-sm text-red-600" : "text-sm text-success-700"}
        >
          {feedback.text}
        </p>
      ) : null}

      <ConfirmDialog
        isOpen={pickedItem !== null}
        title={pickedItem ? (pickedItem.type === "REFRESH" ? "Làm mới tin này?" : `${PROMOTION_ACTION_LABEL[pickedItem.type]} cho tin này?`) : ""}
        message={pickedItem ? confirmMessage(pickedItem, balance) : ""}
        confirmLabel={pickedItem ? PROMOTION_ACTION_LABEL[pickedItem.type] : "Xác nhận"}
        isConfirming={apply.isPending}
        onConfirm={() => void confirm()}
        onCancel={() => setPicked(null)}
      />
    </Card>
  );
}
