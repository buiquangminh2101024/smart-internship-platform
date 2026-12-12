"use client";

import { useEffect, useRef, useState } from "react";
import type { JobPromotionProductDto, JobPromotionType, PaymentProvider } from "@sip/shared-types";
import { useEmployerMe } from "@/hooks/useEmployerMe";
import { usePromotionBalance, usePromotionCheckout, usePromotionProducts, usePromotionPurchases } from "@/hooks/useJobPromotions";
import { useCursorPagination } from "@/hooks/useCursorPagination";
import { formatVnDate } from "@/lib/dashboard-format";
import { PROMOTION_TYPE_DESCRIPTION, PROMOTION_TYPE_ICON, PROMOTION_TYPE_LABEL, PROMOTION_UNIT_LABEL, PURCHASE_STATUS_LABEL, purchaseErrorMessage } from "@/lib/job-promotions";
import { PAYMENT_PROVIDERS, formatVnd, redirectToGateway } from "@/lib/payment-checkout";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { Icon } from "@/components/ui/Icon";
import { Input } from "@/components/ui/Input";
import { Pagination } from "@/components/ui/Pagination";

// Khối "Mua thêm lượt" + lịch sử mua lẻ ở /employer/subscription (AD-30 đợt 2,
// docs/05-frontend/phases/job-promotions/PLAN.md F4b). Neo `#mua-luot` để nút
// "Mua thêm lượt" ở trang tin dẫn thẳng tới đây. Chỉ quản trị viên công ty mua (Q3).

export const PURCHASE_SECTION_ID = "mua-luot";
const MIN_QUANTITY = 1;
const MAX_QUANTITY = 20;
const TITLE_ID = "promotion-purchase-title";

function TypeOption({
  product,
  selected,
  disabled,
  onSelect,
}: {
  product: JobPromotionProductDto;
  selected: boolean;
  disabled: boolean;
  onSelect: () => void;
}) {
  const unavailable = !product.isActive;
  return (
    <label
      className={[
        "grid gap-1 rounded-xl border p-3 transition-colors duration-150 motion-reduce:transition-none",
        selected ? "border-brand-500 bg-brand-50" : "border-border-default bg-surface-card",
        unavailable || disabled ? "cursor-not-allowed opacity-60" : "cursor-pointer hover:bg-surface-hover",
        "has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-brand-500/40",
      ].join(" ")}
    >
      <span className="flex items-center gap-2">
        <input
          type="radio"
          name="promotion-type"
          value={product.type}
          checked={selected}
          disabled={unavailable || disabled}
          onChange={onSelect}
          className="sr-only"
        />
        <Icon name={PROMOTION_TYPE_ICON[product.type]} size={16} className={selected ? "text-brand-600" : "text-text-muted"} />
        <span className="text-sm font-semibold text-text-strong">{PROMOTION_TYPE_LABEL[product.type]}</span>
        {unavailable ? <Badge tone="neutral">Tạm ngừng bán</Badge> : null}
      </span>
      <span className="text-text-body">
        <span className="font-num font-bold tabular-nums text-text-strong">{formatVnd(product.unitPrice)}</span> / lượt
      </span>
      <span className="text-[13px] text-text-muted">
        {product.durationDays !== null ? `Mỗi lượt ${product.durationDays} ngày. ` : ""}
        {PROMOTION_TYPE_DESCRIPTION[product.type]}
      </span>
    </label>
  );
}

function PurchaseHistory() {
  const query = usePromotionPurchases();
  const items = query.data?.pages.flatMap((p) => p.items) ?? [];
  const { page, pageCount, pagedItems, goToPage } = useCursorPagination({
    items,
    hasNextPage: Boolean(query.hasNextPage),
    isFetchingNextPage: query.isFetchingNextPage,
    fetchNextPage: () => query.fetchNextPage(),
    pageSize: 10,
  });
  if (items.length === 0) return null;
  return (
    <div className="grid gap-3">
      <h3 className="text-base font-semibold text-text-strong">Lịch sử mua lượt</h3>
      <Card padding="none" className="overflow-x-auto">
        <table className="w-full min-w-[640px] text-left text-sm">
          <thead className="bg-surface-page text-text-muted">
            <tr>
              <th className="px-4 py-3 font-medium">Ngày mua</th>
              <th className="px-4 py-3 font-medium">Loại</th>
              <th className="px-4 py-3 font-medium">Đã dùng</th>
              <th className="px-4 py-3 font-medium">Số tiền</th>
              <th className="px-4 py-3 font-medium">Hết hạn</th>
              <th className="px-4 py-3 font-medium">Trạng thái</th>
            </tr>
          </thead>
          <tbody>
            {pagedItems.map((item) => {
              // Lần mua đã thanh toán nhưng gói của nó đã hết hạn hoặc bị thay bằng gói mới (Q4).
              const lapsed = item.status === "ACTIVE" && item.subscriptionState !== "ACTIVE";
              const replaced = lapsed && item.subscriptionState === "REPLACED";
              const status = lapsed ? { label: "Hết hạn", tone: "neutral" as const } : PURCHASE_STATUS_LABEL[item.status];
              return (
                <tr key={item.id} className="border-t border-border-subtle">
                  <td className="px-4 py-3 font-num tabular-nums">{formatVnDate(item.createdAt)}</td>
                  <td className="px-4 py-3 text-text-strong">
                    <span className="font-num tabular-nums">{item.quantity}</span> lượt {PROMOTION_UNIT_LABEL[item.type]}
                  </td>
                  <td className="px-4 py-3 font-num tabular-nums">
                    {item.status === "ACTIVE" ? `${item.used} / ${item.quantity}` : "—"}
                  </td>
                  <td className="px-4 py-3 font-num tabular-nums">{formatVnd(item.amount)}</td>
                  <td className="px-4 py-3">
                    {replaced ? (
                      <span className="text-text-muted">Khi đổi gói</span>
                    ) : (
                      <span className="font-num tabular-nums">{formatVnDate(item.subscriptionEndsAt)}</span>
                    )}
                  </td>
                  <td className="px-4 py-3">
                    <Badge tone={status.tone}>{status.label}</Badge>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </Card>
      <Pagination
        page={page}
        pageCount={pageCount}
        onChange={(nextPage) => void goToPage(nextPage)}
        label="Phân trang lịch sử mua lượt"
      />
      {items.some((item) => item.status === "ACTIVE" && item.subscriptionState !== "ACTIVE") ? (
        <p className="text-[13px] text-text-muted">
          Lượt mua lẻ đi cùng gói lúc mua. Khi gói hết hạn hoặc bạn mua gói mới, lượt chưa dùng của lần mua đó không còn dùng được.
        </p>
      ) : null}
    </div>
  );
}

export function PromotionPurchaseSection() {
  const { data: me } = useEmployerMe();
  const balanceQuery = usePromotionBalance();
  const productsQuery = usePromotionProducts();
  const checkout = usePromotionCheckout();
  const [type, setType] = useState<JobPromotionType | null>(null);
  const [quantityText, setQuantityText] = useState("1");
  const [provider, setProvider] = useState<PaymentProvider>("VNPAY");
  const [error, setError] = useState<string | null>(null);
  const [redirecting, setRedirecting] = useState(false);
  const sectionRef = useRef<HTMLElement>(null);
  const scrolledRef = useRef(false);

  const ready = !productsQuery.isPending && !balanceQuery.isPending;

  // Dữ liệu tải sau lần vẽ đầu nên trình duyệt không tự cuộn tới neo — cuộn một lần khi đã đủ.
  useEffect(() => {
    if (!ready || scrolledRef.current) return;
    scrolledRef.current = true;
    if (window.location.hash === `#${PURCHASE_SECTION_ID}`) sectionRef.current?.scrollIntoView({ block: "start" });
  }, [ready]);

  const isCompanyAdmin = me?.employer?.isCompanyAdmin ?? false;
  const products = productsQuery.data ?? [];
  const balance = balanceQuery.data;
  const hasSubscription = !!balance && balance.subscriptionId !== null;
  const canBuy = isCompanyAdmin && hasSubscription;
  // Chỉ chọn sẵn loại đầu tiên khi mua được — thẻ khoá mà vẫn chọn sẵn trông như đang chọn được.
  const selectedType = type ?? (canBuy ? products.find((product) => product.isActive)?.type : undefined) ?? null;
  const product = products.find((item) => item.type === selectedType) ?? null;
  const quantity = Number(quantityText);
  const quantityValid = Number.isInteger(quantity) && quantity >= MIN_QUANTITY && quantity <= MAX_QUANTITY;
  const total = product && quantityValid ? product.unitPrice * quantity : null;

  async function handleSubmit(event: React.FormEvent) {
    event.preventDefault();
    if (!product || !quantityValid || !canBuy) return;
    setError(null);
    try {
      const result = await checkout.mutateAsync({ type: product.type, quantity, provider });
      setRedirecting(true);
      redirectToGateway(result, { type: product.type, quantity });
    } catch (cause) {
      // Lỗi cổng thanh toán không hiện chi tiết cho khách (như checkout gói).
      console.error("Promotion checkout failed", cause);
      setError(purchaseErrorMessage(cause));
    }
  }

  let body: React.ReactNode;
  if (!ready) {
    body = <span className="h-40 animate-pulse rounded-2xl bg-surface-card" aria-hidden="true" />;
  } else if (productsQuery.isError || balanceQuery.isError) {
    body = (
      <Card padding="md" className="grid justify-items-start gap-2">
        <p className="text-sm text-text-body">Không tải được giá lượt mua lẻ.</p>
        <Button
          type="button"
          size="sm"
          variant="secondary"
          icon="refresh-cw"
          onClick={() => {
            void productsQuery.refetch();
            void balanceQuery.refetch();
          }}
        >
          Thử lại
        </Button>
      </Card>
    );
  } else if (!hasSubscription) {
    body = (
      <Card padding="md" tone="sunken" className="flex items-start gap-3">
        <Icon name="lock" size={18} className="mt-0.5 shrink-0 text-text-muted" />
        <p className="text-sm text-text-body">
          Lượt mua lẻ dùng kèm gói đang hoạt động và hết hạn cùng gói. Hãy chọn một gói bên dưới trước, rồi mua thêm lượt khi cần.
        </p>
      </Card>
    );
  } else {
    body = (
      <Card padding="sm" className="grid gap-5 sm:p-8">
        <fieldset className="grid gap-2" disabled={!canBuy}>
          <legend className="mb-2 text-sm font-medium text-text-strong">Loại lượt</legend>
          <div className="grid gap-3 sm:grid-cols-3">
            {products.map((item) => (
              <TypeOption
                key={item.type}
                product={item}
                selected={item.type === selectedType}
                disabled={!canBuy}
                onSelect={() => setType(item.type)}
              />
            ))}
          </div>
        </fieldset>

        {canBuy ? (
          <form className="grid gap-5" onSubmit={(event) => void handleSubmit(event)} noValidate>
            <div className="grid gap-5 sm:grid-cols-[200px_1fr]">
              <Input
                id="promotion-quantity"
                label="Số lượt"
                type="number"
                inputMode="numeric"
                min={MIN_QUANTITY}
                max={MAX_QUANTITY}
                step={1}
                value={quantityText}
                onChange={(event) => setQuantityText(event.target.value)}
                error={quantityValid ? undefined : `Nhập số từ ${MIN_QUANTITY} đến ${MAX_QUANTITY}.`}
                hint={`Mỗi lần mua ${MIN_QUANTITY}–${MAX_QUANTITY} lượt.`}
              />
              <fieldset className="grid content-start gap-2">
                <legend className="mb-1.5 text-sm font-medium text-text-strong">Cổng thanh toán</legend>
                <div className="flex flex-wrap gap-x-4 gap-y-2">
                  {PAYMENT_PROVIDERS.map((option) => (
                    <label key={option.value} className="flex items-center gap-2 text-sm text-text-body">
                      <input
                        type="radio"
                        name="promotion-provider"
                        value={option.value}
                        checked={provider === option.value}
                        onChange={() => setProvider(option.value)}
                      />
                      {option.label}
                    </label>
                  ))}
                </div>
              </fieldset>
            </div>

            <div className="flex flex-wrap items-end justify-between gap-4 border-t border-border-subtle pt-4">
              <div className="grid gap-0.5" aria-live="polite">
                {product && total !== null ? (
                  <>
                    <span className="text-sm text-text-muted">
                      <span className="font-num tabular-nums">{quantity}</span> lượt {PROMOTION_UNIT_LABEL[product.type]} ×{" "}
                      <span className="font-num tabular-nums">{formatVnd(product.unitPrice)}</span>
                    </span>
                    <span className="font-num text-2xl font-bold tabular-nums text-text-strong">{formatVnd(total)}</span>
                    {balance.subscriptionEndsAt ? (
                      <span className="text-[13px] text-text-muted">
                        Lượt dùng sau khi hết lượt trong gói, hết hạn cùng gói ngày {formatVnDate(balance.subscriptionEndsAt)}.
                      </span>
                    ) : null}
                  </>
                ) : (
                  <span className="text-sm text-text-muted">Chọn loại lượt và số lượt để xem tổng tiền.</span>
                )}
              </div>
              <Button type="submit" loading={checkout.isPending || redirecting} disabled={!product || !product.isActive || !quantityValid}>
                Thanh toán
              </Button>
            </div>
            {error ? (
              <p role="alert" className="text-sm text-red-600">
                {error}
              </p>
            ) : null}
          </form>
        ) : (
          <p className="flex items-center gap-2 text-sm text-text-muted">
            <Icon name="info" size={16} className="shrink-0" />
            Chỉ quản trị viên công ty mua được lượt. Bạn vẫn dùng được lượt đã mua ở trang từng tin.
          </p>
        )}
      </Card>
    );
  }

  return (
    <section ref={sectionRef} id={PURCHASE_SECTION_ID} aria-labelledby={TITLE_ID} className="grid scroll-mt-24 gap-3">
      <div className="grid gap-0.5">
        <h2 id={TITLE_ID} className="text-lg font-semibold text-text-strong">
          Mua thêm lượt
        </h2>
        <p className="text-sm text-text-muted">Khi đã dùng hết lượt trong gói, bạn mua lẻ từng lượt nổi bật, tuyển gấp hoặc làm mới.</p>
      </div>
      {body}
      <PurchaseHistory />
    </section>
  );
}
