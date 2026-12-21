"use client";

import { Suspense, useCallback, useEffect, useState } from "react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useQueryClient } from "@tanstack/react-query";
import type { AdminSkillDto, AdminSkillMatchFilter, AdminSkillSort, CatalogEntryStatus } from "@sip/shared-types";
import { ApiError } from "@/lib/api-client";
import { useSkills } from "@/hooks/useCatalog";
import {
  ADMIN_SKILL_PAGE_SIZE,
  ADMIN_SKILLS_KEY,
  useAdminSkills,
  useBulkSkillAction,
  type BulkSkillAction,
} from "@/hooks/useAdminSkills";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { Pagination } from "@/components/ui/Pagination";
import { Select } from "@/components/ui/Select";
import { ToastViewport, type ToastData } from "@/components/ui/Toast";
import { SegmentedControl } from "@/components/dashboard/admin/AdminPanel";
import { BulkApproveDialog, BulkMergeDialog, BulkRejectDialog } from "@/components/admin/skills/BulkSkillDialogs";

type StatusFilter = CatalogEntryStatus | "ALL";
type MatchFilter = AdminSkillMatchFilter | "ALL";

const STATUS_FILTERS: { value: StatusFilter; label: string }[] = [
  { value: "PENDING", label: "Chờ duyệt" },
  { value: "APPROVED", label: "Đã duyệt" },
  { value: "ALL", label: "Tất cả" },
];

const SORT_LABELS: Record<AdminSkillSort, string> = {
  newest: "Mới thêm",
  oldest: "Cũ trước",
  name_asc: "Tên A→Z",
  name_desc: "Tên Z→A",
  suggestion: "Theo kỹ năng gợi ý gộp",
};

/**
 * Bộ lọc, sắp xếp và số trang nằm trên URL (`?status=&match=&sort=&page=`) để tải lại trang
 * không mất chỗ. Giá trị lạ bị bỏ qua. "Theo kỹ năng gợi ý gộp" chỉ có ở bộ lọc Nghi trùng.
 */
function useSkillListParams() {
  const searchParams = useSearchParams();
  const router = useRouter();
  const pathname = usePathname();

  const rawStatus = searchParams.get("status");
  const status: StatusFilter = rawStatus === "APPROVED" || rawStatus === "ALL" ? rawStatus : "PENDING";
  const rawMatch = searchParams.get("match");
  const match: MatchFilter = status === "PENDING" && (rawMatch === "suspected" || rawMatch === "new") ? rawMatch : "ALL";
  const rawSort = searchParams.get("sort") as AdminSkillSort | null;
  const sort: AdminSkillSort =
    rawSort && rawSort in SORT_LABELS && (rawSort !== "suggestion" || match === "suspected") ? rawSort : "newest";
  const rawPage = Number(searchParams.get("page"));
  const page = Number.isInteger(rawPage) && rawPage >= 1 ? rawPage : 1;

  const update = useCallback(
    (next: { status?: StatusFilter; match?: MatchFilter; sort?: AdminSkillSort; page?: number }) => {
      const merged = { status, match, sort, page, ...next };
      // Đổi lọc hoặc sắp xếp thì về trang 1.
      if (next.status !== undefined || next.match !== undefined || next.sort !== undefined) merged.page = next.page ?? 1;
      if (merged.status !== "PENDING") merged.match = "ALL";
      if (merged.sort === "suggestion" && merged.match !== "suspected") merged.sort = "newest";

      const params = new URLSearchParams();
      if (merged.status !== "PENDING") params.set("status", merged.status);
      if (merged.match !== "ALL") params.set("match", merged.match);
      if (merged.sort !== "newest") params.set("sort", merged.sort);
      if (merged.page > 1) params.set("page", String(merged.page));
      const search = params.toString();
      router.replace(search ? `${pathname}?${search}` : pathname, { scroll: false });
    },
    [status, match, sort, page, router, pathname],
  );

  return { status, match, sort, page, update };
}

let toastIdCounter = 0;

function useToast() {
  const [toasts, setToasts] = useState<ToastData[]>([]);
  const push = useCallback((tone: ToastData["tone"], message: string) => {
    const id = ++toastIdCounter;
    setToasts((prev) => [...prev, { id, tone, message }]);
  }, []);
  const dismiss = useCallback((id: number) => {
    setToasts((prev) => prev.filter((toast) => toast.id !== id));
  }, []);
  return { toasts, push, dismiss };
}

type DialogKind = "approve" | "merge" | "reject";

const SUCCESS_VERB: Record<DialogKind, string> = { approve: "duyệt", merge: "gộp", reject: "từ chối" };

/**
 * Hàng đợi duyệt kỹ năng do Candidate/Employer tự đề xuất, có thao tác hàng loạt trong một
 * trang (docs/05-frontend/phases/admin-skill-bulk/PLAN.md). Phần lớn kỹ năng trùng đã được
 * pipeline + cron LLM gộp tự động; còn lại là ca máy không chắc chắn, cần người quyết định.
 */
export default function AdminSkillsPage() {
  // useSearchParams() cần Suspense boundary khi Next prerender route này.
  return (
    <Suspense fallback={<p className="p-7 text-sm text-text-muted">Đang tải...</p>}>
      <AdminSkillsContent />
    </Suspense>
  );
}

function AdminSkillsContent() {
  const queryClient = useQueryClient();
  const { status, match, sort, page, update } = useSkillListParams();
  const { data, isLoading, isError, isPlaceholderData } = useAdminSkills({
    status,
    ...(match !== "ALL" ? { match } : {}),
    sort,
    page,
  });
  const { data: catalog } = useSkills();
  const bulk = useBulkSkillAction();
  const { toasts, push, dismiss } = useToast();

  const items = data?.items ?? [];
  const pageCount = Math.max(1, Math.ceil((data?.total ?? 0) / ADMIN_SKILL_PAGE_SIZE));
  // Xử lý hết mục của trang cuối: lùi về trang cuối mới (theo dữ liệu thật, không theo dữ liệu giữ chỗ).
  // Đổi URL là tác dụng phụ, nên làm trong effect chứ không gọi lúc render.
  const pageOverflow = Boolean(data && !isPlaceholderData && page > pageCount);
  useEffect(() => {
    if (pageOverflow) update({ page: pageCount });
  }, [pageOverflow, pageCount, update]);

  // Lựa chọn chỉ trong một trang (F1): đổi trang / lọc / sắp xếp thì bỏ hết.
  const viewKey = `${status}|${match}|${sort}|${page}`;
  const [selection, setSelection] = useState<{ key: string; ids: string[] }>({ key: viewKey, ids: [] });
  if (selection.key !== viewKey) {
    // Chỉnh state của chính component lúc render (mẫu React cho phép): rời một trang là bỏ chọn
    // hẳn, quay lại trang đó không hiện lại lựa chọn cũ.
    setSelection({ key: viewKey, ids: [] });
  }
  const selectedIds = selection.key === viewKey ? selection.ids.filter((id) => items.some((item) => item.id === id)) : [];
  const selectedItems = items.filter((item) => selectedIds.includes(item.id));
  const setSelected = (ids: string[]) => setSelection({ key: viewKey, ids });
  const toggle = (ids: string[], on: boolean) =>
    setSelected(on ? [...new Set([...selectedIds, ...ids])] : selectedIds.filter((id) => !ids.includes(id)));

  const [dialog, setDialog] = useState<{ kind: DialogKind; items: AdminSkillDto[] } | null>(null);
  // Mục bấm "Chuyển sang gộp" trong hộp Duyệt; hộp Gộp mở với chúng khi hộp Duyệt đóng.
  const [mergeQueue, setMergeQueue] = useState<AdminSkillDto[]>([]);

  const selectable = status === "PENDING";
  const suspectedOnPage = items.filter((item) => item.pendingMatchSkill);

  function openDialog(kind: DialogKind, dialogItems: AdminSkillDto[]) {
    bulk.reset();
    setMergeQueue([]);
    setDialog({ kind, items: dialogItems });
  }

  function closeDialog() {
    bulk.reset();
    if (dialog?.kind === "approve" && mergeQueue.length > 0) {
      setDialog({ kind: "merge", items: mergeQueue });
      setMergeQueue([]);
      return;
    }
    setDialog(null);
  }

  function removeFromDialog(id: string) {
    if (!dialog) return;
    bulk.reset();
    toggle([id], false);
    const rest = dialog.items.filter((item) => item.id !== id);
    if (rest.length > 0) {
      setDialog({ ...dialog, items: rest });
      return;
    }
    if (dialog.kind === "approve" && mergeQueue.length > 0) {
      setDialog({ kind: "merge", items: mergeQueue });
      setMergeQueue([]);
      return;
    }
    setDialog(null);
  }

  function moveToMerge(id: string) {
    if (!dialog) return;
    const moved = dialog.items.find((item) => item.id === id);
    if (!moved) return;
    const queue = [...mergeQueue, moved];
    const rest = dialog.items.filter((item) => item.id !== id);
    if (rest.length > 0) {
      setMergeQueue(queue);
      setDialog({ ...dialog, items: rest });
    } else {
      bulk.reset();
      setMergeQueue([]);
      setDialog({ kind: "merge", items: queue });
    }
  }

  function reload() {
    bulk.reset();
    setDialog(null);
    setMergeQueue([]);
    setSelected([]);
    void queryClient.invalidateQueries({ queryKey: ADMIN_SKILLS_KEY });
  }

  function submit(action: BulkSkillAction) {
    bulk.mutate(action, {
      onSuccess: (result) => {
        push("success", `Đã ${SUCCESS_VERB[action.kind]} ${result.count} kỹ năng`);
        setSelected([]);
        bulk.reset();
        if (action.kind === "approve" && mergeQueue.length > 0) {
          setDialog({ kind: "merge", items: mergeQueue });
          setMergeQueue([]);
        } else {
          setDialog(null);
        }
      },
    });
  }

  const error = bulk.error
    ? bulk.error instanceof ApiError
      ? bulk.error.message
      : "Không thực hiện được thao tác, vui lòng thử lại"
    : null;
  const stale = bulk.error instanceof ApiError && bulk.error.status === 409;
  const dialogBase = {
    busy: bulk.isPending,
    error,
    stale,
    onRemove: removeFromDialog,
    onClose: closeDialog,
    onReload: reload,
  };

  function goToPage(next: number) {
    update({ page: next });
    window.scrollTo({ top: 0, behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth" });
  }

  const counts = data?.counts;
  const groups = sort === "suggestion" ? groupBySuggestion(items) : [{ key: "all", title: null, items }];

  return (
    <div className="mx-auto grid w-full max-w-[1360px] gap-6 p-5 text-[15px] sm:p-7">
      <div className="animate-fade-up grid gap-1">
        <h1 className="text-3xl font-extrabold tracking-tight text-text-strong">Quản lý kỹ năng</h1>
        <p className="text-base text-text-muted">
          Kỹ năng do người dùng tự đề xuất. Duyệt để đưa vào danh mục chung, gộp nếu trùng với kỹ năng đã có, hoặc từ
          chối nếu không hợp lệ.
        </p>
      </div>

      <div className="grid gap-3">
        <div className="flex flex-wrap items-center gap-2">
          {STATUS_FILTERS.map((filter) => (
            <Button
              key={filter.value}
              variant={status === filter.value ? "primary" : "secondary"}
              size="sm"
              aria-pressed={status === filter.value}
              onClick={() => update({ status: filter.value })}
            >
              {filter.label}
            </Button>
          ))}
        </div>
        <div className="flex flex-wrap items-center justify-between gap-3">
          {status === "PENDING" ? (
            <SegmentedControl<MatchFilter>
              label="Loại kỹ năng chờ duyệt"
              size="md"
              value={match}
              onChange={(value) => update({ match: value })}
              options={[
                { value: "ALL", label: counts ? `Tất cả (${counts.suspected + counts.new})` : "Tất cả" },
                { value: "suspected", label: counts ? `Nghi trùng (${counts.suspected})` : "Nghi trùng" },
                { value: "new", label: counts ? `Kỹ năng mới (${counts.new})` : "Kỹ năng mới" },
              ]}
            />
          ) : (
            <span />
          )}
          <label className="flex items-center gap-2 text-sm whitespace-nowrap text-text-muted">
            Sắp xếp
            <Select
              size="sm"
              aria-label="Sắp xếp danh sách kỹ năng"
              value={sort}
              onChange={(event) => update({ sort: event.target.value as AdminSkillSort })}
              options={(Object.keys(SORT_LABELS) as AdminSkillSort[])
                .filter((value) => value !== "suggestion" || match === "suspected")
                .map((value) => ({ value, label: SORT_LABELS[value] }))}
            />
          </label>
        </div>
      </div>

      {isLoading ? (
        <p className="text-sm text-text-muted">Đang tải...</p>
      ) : isError ? (
        <p className="text-sm text-red-600">Không tải được danh sách kỹ năng. Tải lại trang để thử lại.</p>
      ) : items.length === 0 ? (
        <p className="text-sm text-text-muted">{emptyMessage(status, match)}</p>
      ) : (
        <div className="grid gap-3">
          {selectable ? (
            <div className="flex flex-wrap items-center gap-x-4 gap-y-2 px-1">
              <SelectBox
                label={`Chọn tất cả ${items.length} kỹ năng trên trang này`}
                checked={selectedIds.length === items.length}
                indeterminate={selectedIds.length > 0 && selectedIds.length < items.length}
                onChange={(on) => setSelected(on ? items.map((item) => item.id) : [])}
              >
                Chọn tất cả {items.length} kỹ năng trên trang này
              </SelectBox>
              {match !== "new" && suspectedOnPage.length > 0 ? (
                <Button
                  size="sm"
                  variant="ghost"
                  onClick={() => setSelected(suspectedOnPage.map((item) => item.id))}
                >
                  {`Chọn ${suspectedOnPage.length} mục nghi trùng`}
                </Button>
              ) : null}
            </div>
          ) : null}

          {groups.map((group) => (
            <section key={group.key} className="grid gap-2" aria-label={group.title ?? undefined}>
              {group.title && selectable ? (
                <div className="mt-2 flex items-center gap-2 px-1">
                  <SelectBox
                    label={`Chọn cả nhóm ${group.title}`}
                    checked={group.items.every((item) => selectedIds.includes(item.id))}
                    indeterminate={
                      group.items.some((item) => selectedIds.includes(item.id)) &&
                      !group.items.every((item) => selectedIds.includes(item.id))
                    }
                    onChange={(on) => toggle(group.items.map((item) => item.id), on)}
                  >
                    <span className="font-semibold text-text-strong">{group.title}</span>
                    <span className="text-text-muted"> ({group.items.length})</span>
                  </SelectBox>
                </div>
              ) : null}
              {group.items.map((skill) => (
                <SkillCard
                  key={skill.id}
                  skill={skill}
                  selectable={selectable}
                  selected={selectedIds.includes(skill.id)}
                  onToggle={(on) => toggle([skill.id], on)}
                  disabled={bulk.isPending}
                  onAction={(kind) => openDialog(kind, [skill])}
                />
              ))}
            </section>
          ))}

          <Pagination
            page={Math.min(page, pageCount)}
            pageCount={pageCount}
            onChange={goToPage}
            label="Phân trang danh sách kỹ năng"
            className="mt-2"
          />
        </div>
      )}

      {selectable && selectedItems.length > 0 ? (
        <ActionBar
          count={selectedItems.length}
          match={match}
          disabled={bulk.isPending}
          onAction={(kind) => openDialog(kind, selectedItems)}
          onClear={() => setSelected([])}
        />
      ) : null}

      <BulkApproveDialog
        {...dialogBase}
        open={dialog?.kind === "approve"}
        items={dialog?.kind === "approve" ? dialog.items : []}
        onConfirm={() => dialog && submit({ kind: "approve", ids: dialog.items.map((item) => item.id) })}
        onMoveToMerge={moveToMerge}
      />
      <BulkMergeDialog
        {...dialogBase}
        open={dialog?.kind === "merge"}
        items={dialog?.kind === "merge" ? dialog.items : []}
        catalog={catalog ?? []}
        onConfirm={(mergeItems) => submit({ kind: "merge", items: mergeItems })}
      />
      <BulkRejectDialog
        {...dialogBase}
        open={dialog?.kind === "reject"}
        items={dialog?.kind === "reject" ? dialog.items : []}
        onConfirm={() => dialog && submit({ kind: "reject", ids: dialog.items.map((item) => item.id) })}
      />
      <ToastViewport toasts={toasts} onDismiss={dismiss} />
    </div>
  );
}

function emptyMessage(status: StatusFilter, match: MatchFilter): string {
  if (status === "APPROVED") return "Chưa có kỹ năng nào được duyệt.";
  if (status === "ALL") return "Danh mục chưa có kỹ năng nào.";
  if (match === "suspected") return "Không có kỹ năng nghi trùng nào đang chờ duyệt.";
  if (match === "new") return "Không có kỹ năng mới nào đang chờ duyệt.";
  return "Không có kỹ năng nào chờ duyệt. Kỹ năng người dùng đề xuất sẽ hiện ở đây.";
}

/** Khi xếp theo gợi ý: các mục liền nhau cùng gợi ý thành một nhóm; mục không có gợi ý ở cuối. */
function groupBySuggestion(items: AdminSkillDto[]) {
  const groups: Array<{ key: string; title: string; items: AdminSkillDto[] }> = [];
  for (const item of items) {
    const key = item.pendingMatchSkill?.id ?? "none";
    const last = groups.at(-1);
    if (last && last.key === key) {
      last.items.push(item);
    } else {
      groups.push({
        key,
        title: item.pendingMatchSkill ? `Gợi ý gộp vào ${item.pendingMatchSkill.name}` : "Không có gợi ý",
        items: [item],
      });
    }
  }
  return groups;
}

function SelectBox({
  label,
  checked,
  indeterminate = false,
  onChange,
  children,
}: {
  label: string;
  checked: boolean;
  indeterminate?: boolean;
  onChange: (on: boolean) => void;
  children?: React.ReactNode;
}) {
  return (
    <label className="inline-flex cursor-pointer items-center gap-2.5 text-sm text-text-body">
      <input
        type="checkbox"
        aria-label={label}
        checked={checked}
        ref={(element) => {
          if (element) element.indeterminate = indeterminate;
        }}
        onChange={(event) => onChange(event.target.checked)}
        className="h-4 w-4 flex-none cursor-pointer accent-brand-500"
      />
      {children}
    </label>
  );
}

function SkillCard({
  skill,
  selectable,
  selected,
  onToggle,
  disabled,
  onAction,
}: {
  skill: AdminSkillDto;
  selectable: boolean;
  selected: boolean;
  onToggle: (on: boolean) => void;
  disabled: boolean;
  onAction: (kind: DialogKind) => void;
}) {
  const pending = skill.status === "PENDING";
  return (
    <Card padding="md" className={selected ? "ring-2 ring-brand-500/40" : ""}>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex min-w-0 items-start gap-3">
          {selectable ? (
            <input
              type="checkbox"
              aria-label={`Chọn ${skill.name}`}
              checked={selected}
              onChange={(event) => onToggle(event.target.checked)}
              className="mt-1 h-4 w-4 flex-none cursor-pointer accent-brand-500"
            />
          ) : null}
          <div className="min-w-0">
            <p className="truncate font-medium text-text-strong">{skill.name}</p>
            <p className="text-sm text-text-muted">
              {skill.createdByEmail ?? "Hệ thống"} · {new Date(skill.createdAt).toLocaleDateString("vi-VN")} ·{" "}
              {skill.usageCount} nơi đang dùng
            </p>
            {skill.pendingMatchSkill ? (
              <p className="text-sm text-marigold-800">Có thể trùng với &ldquo;{skill.pendingMatchSkill.name}&rdquo;</p>
            ) : null}
          </div>
        </div>
        <div className="flex shrink-0 flex-wrap items-center gap-2">
          <Badge tone={pending ? "warning" : "success"}>{pending ? "Chờ duyệt" : "Đã duyệt"}</Badge>
          {pending ? (
            <>
              <Button
                size="sm"
                variant={skill.pendingMatchSkill ? "secondary" : "primary"}
                disabled={disabled}
                onClick={() => onAction("approve")}
              >
                Duyệt
              </Button>
              <Button
                size="sm"
                variant={skill.pendingMatchSkill ? "primary" : "secondary"}
                disabled={disabled}
                onClick={() => onAction("merge")}
              >
                Gộp
              </Button>
              <Button
                size="sm"
                variant="ghost"
                className="text-red-700! hover:text-red-800!"
                disabled={disabled}
                onClick={() => onAction("reject")}
              >
                Từ chối
              </Button>
            </>
          ) : null}
        </div>
      </div>
    </Card>
  );
}

/**
 * Thanh thao tác dính dưới màn hình khi đã chọn (lớp 2, 3 của F5): nút chính đổi theo bộ lọc
 * (Nghi trùng → Gộp, Kỹ năng mới → Duyệt), Từ chối tách xa về bên phải, nhãn có số lượng.
 */
function ActionBar({
  count,
  match,
  disabled,
  onAction,
  onClear,
}: {
  count: number;
  match: MatchFilter;
  disabled: boolean;
  onAction: (kind: DialogKind) => void;
  onClear: () => void;
}) {
  const mergeFirst = match === "suspected";
  const mergeButton = (
    <Button
      key="merge"
      size="sm"
      icon="git-merge"
      variant={match === "suspected" ? "primary" : "secondary"}
      disabled={disabled}
      onClick={() => onAction("merge")}
    >
      {`Gộp ${count} kỹ năng`}
    </Button>
  );
  const approveButton = (
    <Button
      key="approve"
      size="sm"
      icon="check"
      variant={match === "new" ? "primary" : "secondary"}
      disabled={disabled}
      onClick={() => onAction("approve")}
    >
      {`Duyệt ${count} kỹ năng`}
    </Button>
  );
  return (
    <div className="sticky bottom-4 z-20 mr-16">
      <div
        role="region"
        aria-label="Thao tác với kỹ năng đã chọn"
        className="flex flex-wrap items-center gap-2 rounded-xl border border-border-subtle bg-surface-card px-4 py-3 shadow-lg"
      >
        <span className="mr-2 text-sm font-semibold text-text-strong">Đã chọn {count}</span>
        {mergeFirst ? [mergeButton, approveButton] : [approveButton, mergeButton]}
        <span className="hidden flex-1 sm:block" aria-hidden="true" />
        <Button
          size="sm"
          variant="ghost"
          className="text-red-700! hover:text-red-800!"
          disabled={disabled}
          onClick={() => onAction("reject")}
        >
          {`Từ chối ${count} kỹ năng`}
        </Button>
        <Button size="sm" variant="ghost" disabled={disabled} onClick={onClear}>
          Bỏ chọn
        </Button>
      </div>
    </div>
  );
}
