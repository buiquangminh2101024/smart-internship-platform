"use client";

import { useRef, useState, type KeyboardEvent } from "react";
import type { EmployerApplicationView } from "@sip/shared-types";
import { useUpdateApplicationEvaluation } from "@/hooks/useApplications";
import { Button } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { Icon } from "@/components/ui/Icon";
import { Textarea } from "@/components/ui/Textarea";
import type { ToastData } from "@/components/ui/Toast";

type Notify = (tone: ToastData["tone"], message: string) => void;

const SCORES = [1, 2, 3, 4, 5] as const;
const NOTES_MAX = 2000;

function Stars({ rating }: { rating: number }) {
  return (
    <span className="inline-flex items-center gap-0.5" aria-hidden>
      {SCORES.map((score) => (
        <Icon
          key={score}
          name="star"
          size={18}
          className={score <= rating ? "fill-marigold-500 text-marigold-500" : "text-border-default"}
        />
      ))}
    </span>
  );
}

/**
 * 5 nút chọn điểm theo mẫu radiogroup: một nút trong thứ tự Tab, ←/→ đổi điểm.
 * Chưa có điểm thì nút 1 nhận focus.
 */
function RatingPicker({ value, onChange, disabled }: { value: number | null; onChange: (value: number) => void; disabled: boolean }) {
  const refs = useRef<Array<HTMLButtonElement | null>>([]);
  const focusable = value ?? 1;

  function onKeyDown(event: KeyboardEvent<HTMLDivElement>) {
    const delta = event.key === "ArrowRight" || event.key === "ArrowUp" ? 1 : event.key === "ArrowLeft" || event.key === "ArrowDown" ? -1 : 0;
    if (delta === 0) return;
    event.preventDefault();
    const next = Math.min(5, Math.max(1, (value ?? 0) + delta));
    onChange(next);
    refs.current[next - 1]?.focus();
  }

  return (
    <div role="radiogroup" aria-labelledby="evaluation-rating-label" className="flex gap-1" onKeyDown={onKeyDown}>
      {SCORES.map((score) => {
        const checked = value === score;
        const lit = value !== null && score <= value;
        return (
          <button
            key={score}
            ref={(element) => {
              refs.current[score - 1] = element;
            }}
            type="button"
            role="radio"
            aria-checked={checked}
            aria-label={`${score} trên 5 điểm`}
            tabIndex={score === focusable ? 0 : -1}
            disabled={disabled}
            onClick={() => onChange(score)}
            className="grid h-10 w-10 cursor-pointer place-items-center rounded-lg transition-colors duration-150 hover:bg-surface-hover focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-brand-500 disabled:cursor-not-allowed motion-reduce:transition-none"
          >
            <Icon name="star" size={22} className={lit ? "fill-marigold-500 text-marigold-500" : "text-text-subtle"} />
          </button>
        );
      })}
    </div>
  );
}

/** Thẻ "Đánh giá nội bộ" (employer-application-pages 6.4): điểm 1–5 và ghi chú, chỉ người trong công ty xem. */
export function EvaluationCard({ application, notify }: { application: EmployerApplicationView; notify: Notify }) {
  const mutation = useUpdateApplicationEvaluation();
  const [editing, setEditing] = useState(false);
  const [rating, setRating] = useState<number | null>(null);
  const [notes, setNotes] = useState("");
  const [error, setError] = useState<string | null>(null);
  const editButtonRef = useRef<HTMLDivElement>(null);

  function startEditing() {
    setRating(application.rating ?? null);
    setNotes(application.employerNotes ?? "");
    setError(null);
    setEditing(true);
  }

  function stopEditing() {
    setEditing(false);
    // Trả focus về nút "Sửa đánh giá" sau khi khối xem hiện lại.
    window.setTimeout(() => editButtonRef.current?.querySelector("button")?.focus(), 0);
  }

  async function save() {
    setError(null);
    try {
      await mutation.mutateAsync({ id: application.id, data: { rating, employerNotes: notes.trim() || null } });
      notify("success", "Đã lưu đánh giá.");
      stopEditing();
    } catch {
      setError("Không lưu được đánh giá. Kiểm tra kết nối rồi thử lại.");
    }
  }

  const savedRating = application.rating ?? null;
  const hasEvaluation = savedRating !== null || Boolean(application.employerNotes?.trim());

  return (
    <Card as="section" padding="sm" aria-labelledby="evaluation-title" className="flex flex-col gap-3 sm:p-5">
      <h2 id="evaluation-title" className="text-base font-bold text-text-strong">
        Đánh giá nội bộ
      </h2>

      {editing ? (
        <form
          className="flex flex-col gap-3"
          onSubmit={(event) => {
            event.preventDefault();
            void save();
          }}
        >
          <div className="flex flex-col gap-1.5">
            <span id="evaluation-rating-label" className="text-sm font-medium text-text-strong">
              Điểm
            </span>
            <div className="flex flex-wrap items-center gap-2">
              <RatingPicker value={rating} onChange={setRating} disabled={mutation.isPending} />
              {rating !== null ? (
                <button
                  type="button"
                  onClick={() => setRating(null)}
                  disabled={mutation.isPending}
                  className="cursor-pointer text-[13px] font-semibold text-brand-700 hover:underline disabled:cursor-not-allowed"
                >
                  Bỏ điểm
                </button>
              ) : null}
            </div>
          </div>
          <Textarea
            label="Ghi chú"
            rows={4}
            maxLength={NOTES_MAX}
            value={notes}
            disabled={mutation.isPending}
            hint="Chỉ người trong công ty bạn xem được."
            onChange={(event) => setNotes(event.target.value)}
          />
          {error ? (
            <p role="alert" className="text-[13px] font-semibold text-red-700">
              {error}
            </p>
          ) : null}
          <div className="flex gap-2">
            <Button type="submit" size="sm" loading={mutation.isPending}>
              Lưu đánh giá
            </Button>
            <Button variant="secondary" size="sm" disabled={mutation.isPending} onClick={stopEditing}>
              Huỷ
            </Button>
          </div>
        </form>
      ) : (
        <div className="flex flex-col gap-3">
          {hasEvaluation ? (
            <>
              {savedRating !== null ? (
                <p className="flex items-center gap-2">
                  <Stars rating={savedRating} />
                  <span className="font-num font-semibold text-text-strong tabular-nums">{savedRating}/5</span>
                  <span className="sr-only">điểm</span>
                </p>
              ) : (
                <p className="text-text-muted">Chưa chấm điểm.</p>
              )}
              {application.employerNotes?.trim() ? (
                <p className="whitespace-pre-wrap text-text-body">{application.employerNotes}</p>
              ) : null}
            </>
          ) : (
            <p className="text-text-muted">
              Chưa có đánh giá. Điểm và ghi chú chỉ người trong công ty bạn xem được.
            </p>
          )}
          <div ref={editButtonRef}>
            <Button variant="secondary" size="sm" icon="pencil" onClick={startEditing}>
              {hasEvaluation ? "Sửa đánh giá" : "Thêm đánh giá"}
            </Button>
          </div>
        </div>
      )}
    </Card>
  );
}
