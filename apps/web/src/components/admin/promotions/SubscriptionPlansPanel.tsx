"use client";

import { useState } from "react";
import type { SubscriptionPlan, UpdateSubscriptionPlanRequest } from "@sip/shared-types";
import { useAdminSubscriptionPlans, useUpdateSubscriptionPlan } from "@/hooks/useJobPromotions";
import { ApiError } from "@/lib/api-client";
import { formatNumber, formatVnd } from "@/lib/dashboard-format";
import { AdminPanel, AdminPanelHead } from "@/components/dashboard/admin/AdminPanel";
import { BlockError, BlockSkeleton } from "@/components/dashboard/BlockState";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { Dialog, DialogBody, DialogFooter, DialogHeader } from "@/components/ui/Dialog";
import { Input } from "@/components/ui/Input";
import { Textarea } from "@/components/ui/Textarea";

// "Gói dịch vụ" ở /admin/subscription-plans (AD-30 đợt 2, F6b; Q5 làm đầy đủ):
// danh sách mọi gói (kể cả ngừng bán), sửa trong Dialog. Giới hạn khớp zod của
// PATCH /subscription-plans/:id. Hạn mức mới áp ngay cho gói đang dùng (số dư đọc
// hạn mức trực tiếp từ gói), nên hộp thoại ghi rõ điều đó.

type NumberField =
  | "price"
  | "jobPostQuota"
  | "durationDays"
  | "featuredQuota"
  | "featuredDays"
  | "urgentQuota"
  | "urgentDays"
  | "refreshQuota";

const NUMBER_FIELDS: Record<NumberField, { label: string; min: number; max: number; step?: number }> = {
  price: { label: "Giá (₫)", min: 0, max: 1_000_000_000, step: 1000 },
  jobPostQuota: { label: "Số tin đăng", min: 1, max: 100_000 },
  durationDays: { label: "Thời hạn (ngày)", min: 1, max: 3650 },
  featuredQuota: { label: "Lượt nổi bật", min: 0, max: 100 },
  featuredDays: { label: "Số ngày mỗi lượt nổi bật", min: 1, max: 60 },
  urgentQuota: { label: "Lượt tuyển gấp", min: 0, max: 100 },
  urgentDays: { label: "Số ngày mỗi lượt tuyển gấp", min: 1, max: 60 },
  refreshQuota: { label: "Lượt làm mới", min: 0, max: 100 },
};

const PLAN_FIELDS: NumberField[] = ["price", "jobPostQuota", "durationDays"];
const PROMOTION_FIELDS: NumberField[][] = [
  ["featuredQuota", "featuredDays"],
  ["urgentQuota", "urgentDays"],
  ["refreshQuota"],
];

function fieldError(field: NumberField, text: string): string | undefined {
  const { min, max } = NUMBER_FIELDS[field];
  const value = Number(text);
  if (text.trim() === "" || !Number.isInteger(value) || value < min || value > max) {
    return `Nhập số nguyên từ ${formatNumber(min)} đến ${formatNumber(max)}.`;
  }
  return undefined;
}

function PlanEditDialog({ plan, onClose }: { plan: SubscriptionPlan; onClose: () => void }) {
  const update = useUpdateSubscriptionPlan();
  const [name, setName] = useState(plan.name);
  const [description, setDescription] = useState(plan.description ?? "");
  const [isActive, setIsActive] = useState(plan.isActive);
  const [numbers, setNumbers] = useState<Record<NumberField, string>>(() => {
    const entries = (Object.keys(NUMBER_FIELDS) as NumberField[]).map((field) => [field, String(plan[field])]);
    return Object.fromEntries(entries) as Record<NumberField, string>;
  });
  const [error, setError] = useState<string | null>(null);

  const errors = Object.fromEntries(
    (Object.keys(NUMBER_FIELDS) as NumberField[]).map((field) => [field, fieldError(field, numbers[field])]),
  ) as Record<NumberField, string | undefined>;
  const nameError = name.trim() === "" ? "Nhập tên gói." : undefined;
  const hasError = !!nameError || Object.values(errors).some(Boolean);

  const dto: UpdateSubscriptionPlanRequest = {};
  if (name.trim() !== plan.name) dto.name = name.trim();
  // Server chưa cho xoá mô tả (chuỗi rỗng không hợp lệ) ⇒ chỉ gửi khi có nội dung mới.
  if (description.trim() !== "" && description.trim() !== (plan.description ?? "")) dto.description = description.trim();
  if (isActive !== plan.isActive) dto.isActive = isActive;
  for (const field of Object.keys(NUMBER_FIELDS) as NumberField[]) {
    const value = Number(numbers[field]);
    if (!errors[field] && value !== plan[field]) dto[field] = value;
  }
  const dirty = Object.keys(dto).length > 0;

  async function save(event: React.FormEvent) {
    event.preventDefault();
    if (hasError || !dirty) return;
    setError(null);
    try {
      await update.mutateAsync({ id: plan.id, dto });
      onClose();
    } catch (cause) {
      setError(cause instanceof ApiError ? cause.message : "Không lưu được, vui lòng thử lại.");
    }
  }

  function numberInput(field: NumberField) {
    const config = NUMBER_FIELDS[field];
    return (
      <Input
        key={field}
        id={`plan-${field}`}
        label={config.label}
        type="number"
        inputMode="numeric"
        size="sm"
        min={config.min}
        max={config.max}
        step={config.step ?? 1}
        value={numbers[field]}
        onChange={(event) => setNumbers((prev) => ({ ...prev, [field]: event.target.value }))}
        error={errors[field]}
      />
    );
  }

  return (
    <Dialog open onClose={onClose} labelledBy="plan-edit-title" size="lg" fullScreenOnMobile busy={update.isPending}>
      <form className="flex min-h-0 flex-1 flex-col" onSubmit={(event) => void save(event)} noValidate>
        <DialogHeader titleId="plan-edit-title" title={`Sửa gói ${plan.name}`} onClose={onClose} closeDisabled={update.isPending} />
        <DialogBody>
          <Input id="plan-name" label="Tên gói" size="sm" value={name} onChange={(event) => setName(event.target.value)} error={nameError} />
          <Textarea
            id="plan-description"
            label="Mô tả"
            rows={2}
            value={description}
            onChange={(event) => setDescription(event.target.value)}
          />
          <div className="grid gap-3 sm:grid-cols-3">{PLAN_FIELDS.map(numberInput)}</div>
          <fieldset className="grid gap-3 rounded-xl border border-border-subtle p-4">
            <legend className="px-1 text-sm font-semibold text-text-strong">Lượt tăng hiển thị mỗi kỳ gói</legend>
            {PROMOTION_FIELDS.map((group) => (
              <div key={group[0]} className="grid gap-3 sm:grid-cols-2">
                {group.map(numberInput)}
              </div>
            ))}
            <p className="text-[13px] text-text-muted">
              Hạn mức mới áp ngay cho các công ty đang dùng gói này, kể cả lượt còn lại của kỳ hiện tại. Lượt đã dùng giữ nguyên.
            </p>
          </fieldset>
          <label className="flex items-center gap-2 text-sm text-text-body">
            <input type="checkbox" checked={isActive} onChange={(event) => setIsActive(event.target.checked)} />
            Đang bán (nhà tuyển dụng thấy và mua được gói này)
          </label>
          {error ? (
            <p role="alert" className="text-sm text-red-600">
              {error}
            </p>
          ) : null}
        </DialogBody>
        <DialogFooter>
          <Button type="button" variant="secondary" onClick={onClose} disabled={update.isPending}>
            Huỷ
          </Button>
          <Button type="submit" loading={update.isPending} disabled={hasError || !dirty}>
            Lưu gói
          </Button>
        </DialogFooter>
      </form>
    </Dialog>
  );
}

function quotaText(quota: number, days: number | null): string {
  if (quota === 0) return "—";
  return days === null ? `${quota} lượt` : `${quota} × ${days} ngày`;
}

export function SubscriptionPlansPanel() {
  const { data, isPending, isError, isFetching, refetch } = useAdminSubscriptionPlans();
  const [editing, setEditing] = useState<SubscriptionPlan | null>(null);

  return (
    <AdminPanel labelledBy="subscription-plans-title">
      <AdminPanelHead
        id="subscription-plans-title"
        title="Gói dịch vụ"
        subtitle="Giá, số tin, thời hạn và lượt tăng hiển thị của từng gói."
      />
      {isPending ? (
        <BlockSkeleton height={200} className="mx-4 mb-4 @xl:mx-5 @xl:mb-5" />
      ) : isError ? (
        <BlockError what="danh sách gói" onRetry={() => void refetch()} retrying={isFetching} className="mx-4 mb-4 @xl:mx-5 @xl:mb-5" />
      ) : data.length === 0 ? (
        <p className="px-5 pb-5 text-sm text-text-muted">Chưa có gói dịch vụ nào.</p>
      ) : (
        <div className="relative overflow-x-auto border-t border-border-subtle">
          <table className="w-full min-w-[880px] text-left text-sm">
            <thead className="bg-surface-page text-text-muted">
              <tr>
                <th className="px-4 py-2.5 font-medium">Gói</th>
                <th className="px-4 py-2.5 text-right font-medium">Giá</th>
                <th className="px-4 py-2.5 text-right font-medium">Số tin</th>
                <th className="px-4 py-2.5 text-right font-medium">Thời hạn</th>
                <th className="px-4 py-2.5 font-medium">Nổi bật</th>
                <th className="px-4 py-2.5 font-medium">Tuyển gấp</th>
                <th className="px-4 py-2.5 font-medium">Làm mới</th>
                <th className="px-4 py-2.5 font-medium">Trạng thái</th>
                <th className="px-4 py-2.5">
                  <span className="sr-only">Thao tác</span>
                </th>
              </tr>
            </thead>
            <tbody className="tabular-nums">
              {data.map((plan) => (
                <tr key={plan.id} className="border-t border-border-subtle">
                  <th scope="row" className="px-4 py-3 font-semibold text-text-strong">
                    {plan.name}
                  </th>
                  <td className="px-4 py-3 text-right">{formatVnd(plan.price)}</td>
                  <td className="px-4 py-3 text-right">{formatNumber(plan.jobPostQuota)}</td>
                  <td className="px-4 py-3 text-right">{plan.durationDays} ngày</td>
                  <td className="px-4 py-3">{quotaText(plan.featuredQuota, plan.featuredDays)}</td>
                  <td className="px-4 py-3">{quotaText(plan.urgentQuota, plan.urgentDays)}</td>
                  <td className="px-4 py-3">{quotaText(plan.refreshQuota, null)}</td>
                  <td className="px-4 py-3">
                    <Badge tone={plan.isActive ? "success" : "neutral"}>{plan.isActive ? "Đang bán" : "Ngừng bán"}</Badge>
                  </td>
                  <td className="px-4 py-3 text-right">
                    <Button type="button" size="sm" variant="secondary" icon="pencil" aria-label={`Sửa gói ${plan.name}`} onClick={() => setEditing(plan)}>
                      Sửa
                    </Button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      {editing ? <PlanEditDialog plan={editing} onClose={() => setEditing(null)} /> : null}
    </AdminPanel>
  );
}
