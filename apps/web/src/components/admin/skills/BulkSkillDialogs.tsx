"use client";

import { useId, useState } from "react";
import type { AdminSkillDto, CatalogItem } from "@sip/shared-types";
import { Button } from "@/components/ui/Button";
import { Dialog, DialogBody, DialogFooter, DialogHeader } from "@/components/ui/Dialog";
import { Icon } from "@/components/ui/Icon";
import { SkillTargetPicker } from "./SkillTargetPicker";

/**
 * Ba hộp thoại hàng loạt của trang Kỹ năng (docs/05-frontend/phases/admin-skill-bulk/PLAN.md).
 * Mỗi hộp một hình thức để liếc qua là biết đang làm gì: Duyệt là danh sách thường, Gộp có
 * mũi tên nguồn → đích, Từ chối có nút đỏ. Mỗi dòng có nút × để bỏ khỏi lượt (F3).
 */

interface BaseProps {
  open: boolean;
  items: AdminSkillDto[];
  busy: boolean;
  /** Câu lỗi của lần gửi gần nhất. */
  error: string | null;
  /** Lỗi 409: có mục vừa bị người khác xử lý, cần tải lại danh sách. */
  stale: boolean;
  onRemove: (id: string) => void;
  onClose: () => void;
  onReload: () => void;
}

function RemoveButton({ name, onClick, disabled }: { name: string; onClick: () => void; disabled: boolean }) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      aria-label={`Bỏ ${name} khỏi lượt này`}
      className="grid h-8 w-8 flex-none cursor-pointer place-items-center rounded-lg text-text-muted transition-colors hover:bg-surface-hover hover:text-text-strong disabled:cursor-not-allowed disabled:opacity-50"
    >
      <Icon name="x" size={16} />
    </button>
  );
}

function ErrorNote({ error, stale, onReload }: { error: string | null; stale: boolean; onReload: () => void }) {
  if (!error) return null;
  return (
    <div role="alert" className="flex flex-wrap items-center gap-3 rounded-lg bg-red-50 px-3 py-2.5 text-sm text-red-700">
      <p className="min-w-0 flex-1">{error}</p>
      {stale ? (
        <Button size="sm" variant="secondary" onClick={onReload}>
          Tải lại danh sách
        </Button>
      ) : null}
    </div>
  );
}

function IrreversibleNote({ children }: { children: string }) {
  return (
    <p className="flex items-center gap-2 text-sm text-text-muted">
      <Icon name="info" size={16} className="flex-none" />
      {children}
    </p>
  );
}

// ─── Duyệt ──────────────────────────────────────────────────────────────────

export function BulkApproveDialog(
  props: BaseProps & {
    onConfirm: () => void;
    /** "Chuyển sang gộp": dòng rời hộp Duyệt, vào hàng chờ gộp. */
    onMoveToMerge: (id: string) => void;
  },
) {
  const titleId = useId();
  return (
    <Dialog open={props.open} onClose={props.onClose} labelledBy={titleId} busy={props.busy} size="lg">
      <ApproveContent {...props} titleId={titleId} />
    </Dialog>
  );
}

function ApproveContent({
  items,
  busy,
  error,
  stale,
  onRemove,
  onClose,
  onReload,
  onConfirm,
  onMoveToMerge,
  titleId,
}: BaseProps & { onConfirm: () => void; onMoveToMerge: (id: string) => void; titleId: string }) {
  // Lớp 1: duyệt nhầm một kỹ năng trùng làm danh mục có hai mục cho cùng một thứ.
  const suspected = items.filter((item) => item.pendingMatchSkill);
  const plain = items.filter((item) => !item.pendingMatchSkill);
  const [acknowledged, setAcknowledged] = useState(false);
  const blocked = suspected.length > 0 && !acknowledged;

  return (
    <>
      <DialogHeader
        titleId={titleId}
        title={`Duyệt ${items.length} kỹ năng`}
        subtitle="Kỹ năng được duyệt sẽ vào danh mục chung, ai cũng chọn được."
        onClose={onClose}
        closeDisabled={busy}
      />
      <DialogBody>
        <ul className="grid gap-1.5">
          {suspected.map((item) => (
            <li
              key={item.id}
              className="flex flex-wrap items-center gap-x-3 gap-y-1.5 rounded-lg bg-marigold-100 px-3 py-2 text-marigold-800"
            >
              <Icon name="triangle-alert" size={16} className="flex-none" />
              <span className="min-w-0 flex-1">
                <span className="font-semibold">{item.name}</span> có thể trùng &ldquo;{item.pendingMatchSkill!.name}&rdquo;
              </span>
              <Button size="sm" variant="secondary" disabled={busy} onClick={() => onMoveToMerge(item.id)}>
                Chuyển sang gộp
              </Button>
              <RemoveButton name={item.name} onClick={() => onRemove(item.id)} disabled={busy} />
            </li>
          ))}
          {plain.map((item) => (
            <li key={item.id} className="flex items-center gap-3 rounded-lg px-3 py-1.5">
              <span className="min-w-0 flex-1 truncate text-text-strong">{item.name}</span>
              <RemoveButton name={item.name} onClick={() => onRemove(item.id)} disabled={busy} />
            </li>
          ))}
        </ul>
        {suspected.length > 0 ? (
          <label className="flex cursor-pointer items-start gap-2.5 text-sm text-text-body">
            <input
              type="checkbox"
              checked={acknowledged}
              onChange={(event) => setAcknowledged(event.target.checked)}
              className="mt-0.5 h-4 w-4 flex-none accent-brand-500"
            />
            <span>
              Đã kiểm tra {suspected.length} kỹ năng nghi trùng, vẫn duyệt thành kỹ năng riêng.
            </span>
          </label>
        ) : null}
        <ErrorNote error={error} stale={stale} onReload={onReload} />
      </DialogBody>
      <DialogFooter>
        <Button variant="ghost" onClick={onClose} disabled={busy}>
          Hủy
        </Button>
        <Button onClick={onConfirm} disabled={blocked || items.length === 0} loading={busy}>
          {`Duyệt ${items.length} kỹ năng`}
        </Button>
      </DialogFooter>
    </>
  );
}

// ─── Gộp ────────────────────────────────────────────────────────────────────

interface TargetChoice {
  target: CatalogItem | null;
  /** Đích đang là gợi ý của hệ thống (chưa bị admin đổi). */
  suggested: boolean;
}

function suggestionOf(item: AdminSkillDto): TargetChoice {
  return { target: item.pendingMatchSkill, suggested: item.pendingMatchSkill !== null };
}

export function BulkMergeDialog(
  props: BaseProps & {
    catalog: CatalogItem[];
    onConfirm: (items: Array<{ sourceId: string; targetId: string }>) => void;
  },
) {
  const titleId = useId();
  return (
    <Dialog open={props.open} onClose={props.onClose} labelledBy={titleId} busy={props.busy} size="lg" fullScreenOnMobile>
      <MergeContent {...props} titleId={titleId} />
    </Dialog>
  );
}

function MergeContent({
  items,
  busy,
  error,
  stale,
  onRemove,
  onClose,
  onReload,
  onConfirm,
  catalog,
  titleId,
}: BaseProps & {
  catalog: CatalogItem[];
  onConfirm: (items: Array<{ sourceId: string; targetId: string }>) => void;
  titleId: string;
}) {
  // Một chế độ (F2): mỗi dòng một đích, điền sẵn từ gợi ý; ô "cùng một đích" điền mọi dòng.
  const [choices, setChoices] = useState<Record<string, TargetChoice>>(() =>
    Object.fromEntries(items.map((item) => [item.id, suggestionOf(item)])),
  );
  const [sharedTarget, setSharedTarget] = useState<CatalogItem | null>(null);
  const choiceOf = (item: AdminSkillDto) => choices[item.id] ?? suggestionOf(item);

  const missing = items.filter((item) => !choiceOf(item).target);
  const hasSuggestion = items.some((item) => item.pendingMatchSkill);
  const changedFromSuggestion = items.some((item) => {
    const choice = choiceOf(item);
    return choice.target?.id !== item.pendingMatchSkill?.id;
  });

  const groups = new Map<string, { name: string; count: number; usage: number }>();
  for (const item of items) {
    const target = choiceOf(item).target;
    if (!target) continue;
    const group = groups.get(target.id) ?? { name: target.name, count: 0, usage: 0 };
    group.count += 1;
    group.usage += item.usageCount;
    groups.set(target.id, group);
  }

  function applyToAll(target: CatalogItem) {
    setSharedTarget(target);
    setChoices(
      Object.fromEntries(
        items.map((item) => [item.id, { target, suggested: target.id === item.pendingMatchSkill?.id }]),
      ),
    );
  }

  function restoreSuggestions() {
    setSharedTarget(null);
    setChoices(Object.fromEntries(items.map((item) => [item.id, suggestionOf(item)])));
  }

  return (
    <>
      <DialogHeader
        titleId={titleId}
        title={`Gộp ${items.length} kỹ năng`}
        subtitle="Hồ sơ và tin đang dùng kỹ năng nguồn sẽ chuyển sang kỹ năng đích. Kỹ năng nguồn bị xoá khỏi danh mục."
        onClose={onClose}
        closeDisabled={busy}
      />
      <DialogBody>
        <div className="grid gap-2 rounded-lg bg-surface-page p-3 sm:grid-cols-[auto_minmax(0,1fr)_auto] sm:items-center">
          <span className="text-sm font-medium text-text-strong">Đặt cùng một đích cho tất cả</span>
          <SkillTargetPicker
            label="Kỹ năng đích cho tất cả"
            value={sharedTarget}
            catalog={catalog}
            placeholder="Tìm kỹ năng đã duyệt"
            onChange={applyToAll}
            disabled={busy}
            required={false}
          />
          {hasSuggestion ? (
            <Button
              size="sm"
              variant="ghost"
              icon="rotate-ccw"
              disabled={busy || !changedFromSuggestion}
              onClick={restoreSuggestions}
            >
              Khôi phục gợi ý
            </Button>
          ) : null}
        </div>

        <ul className="grid gap-2">
          {items.map((item) => {
            const choice = choiceOf(item);
            return (
              <li
                key={item.id}
                className={[
                  "grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-2 gap-y-1.5 rounded-lg border px-3 py-2",
                  "sm:grid-cols-[minmax(0,1fr)_auto_minmax(0,1.2fr)_auto]",
                  choice.target ? "border-border-subtle" : "border-marigold-500 bg-marigold-100",
                ].join(" ")}
              >
                <span className="min-w-0">
                  <span className="block truncate font-medium text-text-strong">{item.name}</span>
                  <span className="text-[13px] text-text-muted">{item.usageCount} nơi đang dùng</span>
                </span>
                <span className="hidden text-text-muted sm:block" aria-hidden="true">
                  <Icon name="arrow-right" size={16} />
                </span>
                <span className="col-span-2 row-start-2 grid gap-0.5 sm:col-span-1 sm:row-start-auto">
                  <SkillTargetPicker
                    label={`Kỹ năng đích cho ${item.name}`}
                    value={choice.target}
                    catalog={catalog}
                    onChange={(target) =>
                      setChoices((prev) => ({
                        ...prev,
                        [item.id]: { target, suggested: target.id === item.pendingMatchSkill?.id },
                      }))
                    }
                    disabled={busy}
                  />
                  <span className="text-[13px] text-text-muted">
                    {!choice.target ? (
                      <span className="text-marigold-800">Chưa chọn đích</span>
                    ) : choice.suggested ? (
                      "Gợi ý của hệ thống"
                    ) : (
                      "Đích do bạn chọn"
                    )}
                  </span>
                </span>
                <span className="col-start-2 row-start-1 sm:col-start-auto sm:row-start-auto">
                  <RemoveButton name={item.name} onClick={() => onRemove(item.id)} disabled={busy} />
                </span>
              </li>
            );
          })}
        </ul>

        {groups.size > 0 ? (
          <div className="grid gap-1 text-sm text-text-body">
            <p className="font-medium text-text-strong">Kết quả</p>
            <ul className="grid gap-0.5">
              {[...groups.values()].map((group) => (
                <li key={group.name}>
                  <span className="font-semibold text-text-strong">{group.name}</span> nhận {group.count} kỹ năng
                  <span className="text-text-muted"> · {group.usage} nơi đang dùng chuyển sang</span>
                </li>
              ))}
            </ul>
          </div>
        ) : null}

        <IrreversibleNote>Gộp xong không hoàn tác được.</IrreversibleNote>
        <ErrorNote error={error} stale={stale} onReload={onReload} />
      </DialogBody>
      <DialogFooter>
        {missing.length > 0 ? (
          <span className="mr-auto text-sm text-marigold-800">Còn {missing.length} kỹ năng chưa chọn đích</span>
        ) : null}
        <Button variant="ghost" onClick={onClose} disabled={busy}>
          Hủy
        </Button>
        <Button
          icon="git-merge"
          disabled={missing.length > 0 || items.length === 0}
          loading={busy}
          onClick={() =>
            onConfirm(items.map((item) => ({ sourceId: item.id, targetId: choiceOf(item).target!.id })))
          }
        >
          {`Gộp ${items.length} kỹ năng`}
        </Button>
      </DialogFooter>
    </>
  );
}

// ─── Từ chối ────────────────────────────────────────────────────────────────

export function BulkRejectDialog(props: BaseProps & { onConfirm: () => void }) {
  const titleId = useId();
  const { items, busy, error, stale, onRemove, onClose, onReload, onConfirm } = props;
  const inUse = items.filter((item) => item.usageCount > 0);
  return (
    <Dialog open={props.open} onClose={onClose} labelledBy={titleId} busy={busy}>
      <DialogHeader
        titleId={titleId}
        title={`Từ chối ${items.length} kỹ năng`}
        subtitle="Kỹ năng bị từ chối bị xoá khỏi danh mục và khỏi mọi hồ sơ, tin đang dùng."
        onClose={onClose}
        closeDisabled={busy}
      />
      <DialogBody>
        <ul className="grid gap-1">
          {items.map((item) => (
            <li key={item.id} className="flex items-center gap-3 rounded-lg px-3 py-1.5">
              <span className="min-w-0 flex-1">
                <span className="block truncate text-text-strong">{item.name}</span>
                {item.usageCount > 0 ? (
                  <span className="text-[13px] text-red-700">{item.usageCount} nơi đang dùng sẽ mất kỹ năng này</span>
                ) : null}
              </span>
              <RemoveButton name={item.name} onClick={() => onRemove(item.id)} disabled={busy} />
            </li>
          ))}
        </ul>
        {inUse.length > 0 ? (
          <p className="text-sm text-text-body">
            Nếu kỹ năng chỉ viết khác tên một kỹ năng đã có, hãy gộp thay vì từ chối để giữ dữ liệu.
          </p>
        ) : null}
        <IrreversibleNote>Từ chối xong không hoàn tác được.</IrreversibleNote>
        <ErrorNote error={error} stale={stale} onReload={onReload} />
      </DialogBody>
      <DialogFooter>
        <Button variant="ghost" onClick={onClose} disabled={busy}>
          Hủy
        </Button>
        <Button variant="danger" onClick={onConfirm} disabled={items.length === 0} loading={busy}>
          {`Từ chối ${items.length} kỹ năng`}
        </Button>
      </DialogFooter>
    </Dialog>
  );
}
