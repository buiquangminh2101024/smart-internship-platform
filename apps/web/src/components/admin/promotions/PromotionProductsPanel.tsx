"use client";

import { useState } from "react";
import type { JobPromotionProductDto, UpdateJobPromotionProductRequest } from "@sip/shared-types";
import { usePromotionProducts, useUpdatePromotionProduct } from "@/hooks/useJobPromotions";
import { ApiError } from "@/lib/api-client";
import { formatVnDate } from "@/lib/dashboard-format";
import { PROMOTION_TYPE_ICON, PROMOTION_TYPE_LABEL } from "@/lib/job-promotions";
import { AdminPanel, AdminPanelHead } from "@/components/dashboard/admin/AdminPanel";
import { BlockError, BlockSkeleton } from "@/components/dashboard/BlockState";
import { Button } from "@/components/ui/Button";
import { Icon } from "@/components/ui/Icon";
import { Input } from "@/components/ui/Input";

// "Giá lẻ" ở /admin/subscription-plans (AD-30 đợt 2, F6b): 3 dòng sửa tại chỗ.
// Giới hạn khớp zod của PATCH /admin/job-promotion-products/:type.

const PRICE_MIN = 1000;
const PRICE_MAX = 10_000_000;
const DAYS_MIN = 1;
const DAYS_MAX = 60;

function ProductRow({ product }: { product: JobPromotionProductDto }) {
  const update = useUpdatePromotionProduct();
  const [price, setPrice] = useState(String(product.unitPrice));
  const [days, setDays] = useState(product.durationDays === null ? "" : String(product.durationDays));
  const [isActive, setIsActive] = useState(product.isActive);
  const [message, setMessage] = useState<{ tone: "success" | "error"; text: string } | null>(null);

  const hasDays = product.durationDays !== null;
  const priceNumber = Number(price);
  const daysNumber = Number(days);
  const priceError =
    Number.isInteger(priceNumber) && priceNumber >= PRICE_MIN && priceNumber <= PRICE_MAX
      ? undefined
      : `Từ ${PRICE_MIN.toLocaleString("vi-VN")} đến ${PRICE_MAX.toLocaleString("vi-VN")} ₫.`;
  const daysError =
    !hasDays || (Number.isInteger(daysNumber) && daysNumber >= DAYS_MIN && daysNumber <= DAYS_MAX)
      ? undefined
      : `Từ ${DAYS_MIN} đến ${DAYS_MAX} ngày.`;

  const dto: UpdateJobPromotionProductRequest = {};
  if (priceNumber !== product.unitPrice) dto.unitPrice = priceNumber;
  if (hasDays && daysNumber !== product.durationDays) dto.durationDays = daysNumber;
  if (isActive !== product.isActive) dto.isActive = isActive;
  const dirty = Object.keys(dto).length > 0;

  async function save() {
    setMessage(null);
    try {
      const saved = await update.mutateAsync({ type: product.type, dto });
      setPrice(String(saved.unitPrice));
      setDays(saved.durationDays === null ? "" : String(saved.durationDays));
      setIsActive(saved.isActive);
      setMessage({ tone: "success", text: "Đã lưu. Lần mua sau dùng giá mới, lần mua cũ giữ giá lúc mua." });
    } catch (error) {
      setMessage({ tone: "error", text: error instanceof ApiError ? error.message : "Không lưu được, vui lòng thử lại." });
    }
  }

  const label = PROMOTION_TYPE_LABEL[product.type];
  return (
    <li className="grid gap-3 border-t border-border-subtle px-4 py-4 first:border-t-0 @xl:px-5">
      <div className="grid items-start gap-3 @3xl:grid-cols-[180px_200px_160px_1fr_auto]">
        <div className="flex items-center gap-2 pt-1 @3xl:pt-9">
          <Icon name={PROMOTION_TYPE_ICON[product.type]} size={16} className="text-brand-600" />
          <span className="font-semibold text-text-strong">{label}</span>
        </div>
        <Input
          id={`product-price-${product.type}`}
          label="Đơn giá (₫ / lượt)"
          type="number"
          inputMode="numeric"
          size="sm"
          min={PRICE_MIN}
          max={PRICE_MAX}
          step={1000}
          value={price}
          onChange={(event) => setPrice(event.target.value)}
          error={priceError}
        />
        {hasDays ? (
          <Input
            id={`product-days-${product.type}`}
            label="Số ngày mỗi lượt"
            type="number"
            inputMode="numeric"
            size="sm"
            min={DAYS_MIN}
            max={DAYS_MAX}
            value={days}
            onChange={(event) => setDays(event.target.value)}
            error={daysError}
          />
        ) : (
          <div className="grid gap-1.5">
            <span className="text-sm font-medium text-text-strong">Số ngày mỗi lượt</span>
            <span className="flex h-9 items-center text-sm text-text-muted">Không áp dụng</span>
          </div>
        )}
        <label className="flex items-center gap-2 text-sm text-text-body @3xl:pt-9">
          <input type="checkbox" checked={isActive} onChange={(event) => setIsActive(event.target.checked)} />
          Đang bán
        </label>
        <div className="@3xl:pt-7">
          <Button
            type="button"
            size="sm"
            aria-label={`Lưu giá lẻ ${label.toLowerCase()}`}
            disabled={!dirty || !!priceError || !!daysError}
            loading={update.isPending}
            onClick={() => void save()}
          >
            Lưu
          </Button>
        </div>
      </div>
      <p className="text-[13px] text-text-muted">Cập nhật lần cuối {formatVnDate(product.updatedAt)}.</p>
      {message ? (
        <p role={message.tone === "error" ? "alert" : "status"} className={message.tone === "error" ? "text-sm text-red-600" : "text-sm text-success-700"}>
          {message.text}
        </p>
      ) : null}
    </li>
  );
}

export function PromotionProductsPanel() {
  const { data, isPending, isError, isFetching, refetch } = usePromotionProducts("admin");

  return (
    <AdminPanel labelledBy="promotion-products-title">
      <AdminPanelHead
        id="promotion-products-title"
        title="Giá lẻ"
        subtitle="Giá một lượt khi nhà tuyển dụng mua thêm. Tắt Đang bán thì loại đó không mua được nữa, lượt đã mua vẫn dùng được."
      />
      {isPending ? (
        <BlockSkeleton height={180} className="mx-4 mb-4 @xl:mx-5 @xl:mb-5" />
      ) : isError ? (
        <BlockError what="giá lẻ" onRetry={() => void refetch()} retrying={isFetching} className="mx-4 mb-4 @xl:mx-5 @xl:mb-5" />
      ) : (
        <ul className="border-t border-border-subtle">
          {data.map((product) => (
            <ProductRow key={product.type} product={product} />
          ))}
        </ul>
      )}
    </AdminPanel>
  );
}
