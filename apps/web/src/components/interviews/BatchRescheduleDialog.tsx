"use client";

import { useEffect, useRef, useState } from "react";
import type { BatchRescheduleFailureReason, EmployerInterview, InterviewBatchArrangement } from "@sip/shared-types";
import { ApiError } from "@/lib/api-client";
import { batchRescheduleFailuresOf, useBatchRescheduleInterviews } from "@/hooks/useInterviews";
import { formatVnDayMonth, formatVnTime } from "@/lib/dashboard-format";
import { MODE_LABEL, TZ_LABEL, formatLongDate, vnIso } from "@/lib/interview-format";
import { Dialog, DialogBody, DialogFooter, DialogHeader } from "@/components/ui/Dialog";
import { Icon } from "@/components/ui/Icon";
import { DashButton } from "@/components/dashboard/DashButton";
import {
  ChipRadioGroup,
  GAP_CHOICES,
  InterviewFields,
  OptionCard,
  emptyInterviewForm,
  fieldId,
  focusFirstError,
  validateInterviewForm,
  type InterviewFormErrors,
  type InterviewFormValues,
} from "./InterviewFields";
import { candidateLabel } from "./InterviewDialog";
import { NoteBox } from "./NoteBox";

const PREFIX = "rebatch";
const TITLE_ID = "rebatch-title";
const MINUTE_MS = 60_000;

const FAILURE_LABEL: Record<BatchRescheduleFailureReason, string> = {
  NOT_FOUND: "Không còn tìm thấy lịch",
  CANCELLED: "Lịch đã bị huỷ",
  ALREADY_TAKEN_PLACE: "Lịch đã tới giờ",
  APPLICATION_CLOSED: "Hồ sơ đã có kết quả",
};

export interface BatchRescheduleDialogProps {
  /** Lịch sắp tới của các hồ sơ đã chọn (1–20); null = đóng. */
  items: EmployerInterview[] | null;
  /** Số hồ sơ đã chọn mà không có lịch sắp tới (bị bỏ qua). */
  skipped: number;
  companyAddress: string | null | undefined;
  onClose: () => void;
  onRescheduled: (interviews: EmployerInterview[], changedCount: number) => void;
  /** Lô có lịch không còn đổi được: đóng hộp và tải lại danh sách. */
  onReload: () => void;
}

/**
 * Đổi lịch hàng loạt (employer-application-pages mục 5.2): chọn giờ bắt đầu, cách xếp,
 * xem trước giờ cũ → giờ mới. Server đổi tất cả hoặc không; mỗi ứng viên nhận một thông báo.
 */
export function BatchRescheduleDialog(props: BatchRescheduleDialogProps) {
  const mutation = useBatchRescheduleInterviews();
  return (
    <Dialog
      open={props.items !== null}
      onClose={props.onClose}
      busy={mutation.isPending}
      size="lg"
      fullScreenOnMobile
      labelledBy={TITLE_ID}
      initialFocusId={fieldId(PREFIX, "date")}
    >
      {props.items ? <Content {...props} items={props.items} mutation={mutation} /> : null}
    </Dialog>
  );
}

function byOldTime(a: EmployerInterview, b: EmployerInterview) {
  return a.scheduledAt.localeCompare(b.scheduledAt) || a.id.localeCompare(b.id);
}

/** Thời lượng chung nếu mọi lịch cùng thời lượng, không thì 45 phút. */
function initialValues(items: EmployerInterview[], companyAddress: string | null | undefined): InterviewFormValues {
  const base = emptyInterviewForm(companyAddress);
  const first = items[0]!;
  const sameDuration = items.every((item) => item.durationMinutes === first.durationMinutes);
  return {
    ...base,
    duration: sameDuration ? first.durationMinutes : base.duration,
    mode: first.mode,
    locations: { ...base.locations, [first.mode]: first.location ?? base.locations[first.mode] },
  };
}

function Content({
  items: initialItems,
  skipped,
  companyAddress,
  onClose,
  onRescheduled,
  onReload,
  mutation,
}: BatchRescheduleDialogProps & {
  items: EmployerInterview[];
  mutation: ReturnType<typeof useBatchRescheduleInterviews>;
}) {
  const [items, setItems] = useState(() => [...initialItems].sort(byOldTime));
  const [values, setValues] = useState<InterviewFormValues>(() => initialValues(initialItems, companyAddress));
  const [arrangement, setArrangement] = useState<InterviewBatchArrangement>("SEQUENTIAL");
  const [gap, setGap] = useState(0);
  const [changePlace, setChangePlace] = useState(false);
  const [errors, setErrors] = useState<InterviewFormErrors>({});
  const [failures, setFailures] = useState<Record<string, BatchRescheduleFailureReason>>({});
  const [serverError, setServerError] = useState<string | null>(null);
  const errorRef = useRef<HTMLDivElement>(null);
  // Khung lỗi chỉ có sau lần render kế tiếp: đánh dấu rồi focus trong effect.
  const focusErrorRef = useRef(false);

  useEffect(() => {
    if (!focusErrorRef.current) return;
    focusErrorRef.current = false;
    errorRef.current?.focus();
  });

  const busy = mutation.isPending;
  const group = arrangement === "GROUP";
  const step = group ? 0 : values.duration + gap;
  const count = items.length;
  const startMs = values.date && values.time ? new Date(vnIso(values.date, values.time)).getTime() : null;
  const newTimeOf = (index: number) => (startMs === null ? null : new Date(startMs + index * step * MINUTE_MS).toISOString());
  const failedIds = Object.keys(failures);
  const remaining = items.filter((item) => !failures[item.id]);

  async function submit(list: EmployerInterview[]) {
    const found = validateInterviewForm(values, { lastSlotOffsetMinutes: (list.length - 1) * step });
    if (!changePlace) delete found.location;
    setErrors(found);
    if (Object.keys(found).length > 0) {
      focusFirstError(PREFIX, found);
      return;
    }
    setServerError(null);
    try {
      const result = await mutation.mutateAsync({
        interviewIds: list.map((item) => item.id),
        arrangement,
        startAt: vnIso(values.date, values.time),
        durationMinutes: values.duration,
        ...(group ? {} : { gapMinutes: gap }),
        ...(changePlace
          ? { mode: values.mode, location: values.locations[values.mode].trim(), note: values.note.trim() || null }
          : {}),
      });
      onRescheduled(result.items, result.changedCount);
    } catch (error) {
      const batchFailures = batchRescheduleFailuresOf(error);
      if (batchFailures) {
        setFailures(Object.fromEntries(batchFailures.map((failure) => [failure.interviewId, failure.reason])));
      } else {
        setServerError(
          error instanceof ApiError && error.status === 409
            ? "Có lịch vừa được đổi hoặc huỷ ở nơi khác nên chưa lịch nào được đổi. Tải lại danh sách rồi thử lại."
            : error instanceof ApiError && /future|days ahead/i.test(error.message)
              ? "Giờ bắt đầu không còn hợp lệ (đã qua hoặc quá 180 ngày). Chọn giờ khác."
              : error instanceof ApiError && error.status >= 400 && error.status < 500
                ? "Không đổi lịch được với thiết lập này. Kiểm tra lại các ô rồi thử lại."
                : "Không đổi lịch được. Kiểm tra kết nối rồi thử lại.",
        );
      }
      focusErrorRef.current = true;
    }
  }

  function confirm() {
    if (failedIds.length > 0) {
      setItems(remaining);
      setFailures({});
      void submit(remaining);
      return;
    }
    void submit(items);
  }

  return (
    <>
      <DialogHeader
        titleId={TITLE_ID}
        title={`Đổi lịch phỏng vấn của ${count} ứng viên`}
        onClose={onClose}
        closeDisabled={busy}
      />
      <DialogBody>
        <form
          id="rebatch-form"
          noValidate
          className="flex flex-col gap-4"
          onSubmit={(event) => {
            event.preventDefault();
            confirm();
          }}
        >
          {failedIds.length > 0 || serverError ? (
            <NoteBox tone="danger" icon="circle-alert" boxRef={errorRef} role="alert">
              {failedIds.length > 0 ? (
                <>
                  <b>Chưa đổi được: {failedIds.length} lịch không còn đổi được.</b>
                  <p>
                    Chưa lịch nào bị đổi.{" "}
                    {remaining.length > 0
                      ? "Bỏ các lịch lỗi rồi thử lại, hoặc tải lại danh sách."
                      : "Tải lại danh sách để xem lịch mới nhất."}
                  </p>
                </>
              ) : (
                serverError
              )}
              <button
                type="button"
                onClick={onReload}
                disabled={busy}
                className="mt-1 cursor-pointer font-semibold text-red-700 underline disabled:cursor-not-allowed"
              >
                Tải lại danh sách
              </button>
            </NoteBox>
          ) : null}

          {skipped > 0 ? (
            <NoteBox tone="brand" icon="info">
              {skipped} hồ sơ đã chọn không có lịch sắp tới, sẽ bỏ qua.
            </NoteBox>
          ) : null}

          {count > 1 ? (
            <fieldset className="grid min-w-0 gap-1.5" disabled={busy}>
              <legend className="mb-1.5 text-sm font-medium text-text-strong">Cách xếp lịch</legend>
              <div className="grid grid-cols-2 gap-2 max-[480px]:grid-cols-1">
                <OptionCard
                  name={`${PREFIX}-arrangement`}
                  checked={!group}
                  title="Chia khung giờ liên tiếp"
                  description="Theo thứ tự giờ cũ, buổi sớm nhất trước."
                  onSelect={() => setArrangement("SEQUENTIAL")}
                />
                <OptionCard
                  name={`${PREFIX}-arrangement`}
                  checked={group}
                  title="Cùng một giờ"
                  description="Phỏng vấn nhóm, mọi người cùng một khung giờ."
                  onSelect={() => setArrangement("GROUP")}
                />
              </div>
            </fieldset>
          ) : null}

          <InterviewFields
            idPrefix={PREFIX}
            batch
            timeOnly={!changePlace}
            disabled={busy}
            values={values}
            errors={errors}
            onChange={(next, changed) => {
              setValues(next);
              if (changed === "date" || changed === "time" || changed === "location") {
                setErrors((prev) => ({ ...prev, [changed]: undefined }));
              } else if (changed === "mode") {
                setErrors((prev) => ({ ...prev, location: undefined }));
              }
            }}
            afterDuration={
              group || count === 1 ? null : (
                <ChipRadioGroup
                  className="col-span-full"
                  legend="Nghỉ giữa buổi"
                  name={`${PREFIX}-gap`}
                  options={GAP_CHOICES.map((minutes) => ({ value: minutes, label: minutes ? `${minutes} phút` : "Không nghỉ" }))}
                  value={gap}
                  disabled={busy}
                  onChange={setGap}
                />
              )
            }
          />

          <label className="flex cursor-pointer items-start gap-2.5">
            <input
              type="checkbox"
              checked={changePlace}
              disabled={busy}
              onChange={(event) => {
                setChangePlace(event.target.checked);
                setErrors((prev) => ({ ...prev, location: undefined }));
              }}
              className="mt-1 h-4 w-4 accent-brand-600"
            />
            <span>
              <span className="font-medium text-text-strong">Đổi cả hình thức, địa điểm và ghi chú</span>
              <span className="block text-[13px] text-text-muted">
                {changePlace
                  ? "Áp cùng hình thức, địa điểm và ghi chú cho mọi lịch bên dưới."
                  : "Không chọn thì mỗi lịch giữ hình thức, địa điểm và ghi chú hiện tại."}
              </span>
            </span>
          </label>

          <section aria-labelledby="rebatch-preview-title" className="flex flex-col gap-2">
            <h3 id="rebatch-preview-title" className="font-semibold text-text-strong">
              Xem trước {values.date ? `· ${formatLongDate(values.date)}` : ""}
            </h3>
            <ul className="flex flex-col divide-y divide-border-subtle rounded-lg border border-border-subtle">
              {items.map((item, index) => {
                const failure = failures[item.id];
                const next = newTimeOf(index);
                return (
                  <li
                    key={item.id}
                    className={`flex flex-wrap items-center justify-between gap-x-4 gap-y-1 px-3 py-2.5 ${
                      failure ? "bg-red-50 shadow-[inset_3px_0_0_var(--color-red-600)]" : ""
                    }`}
                  >
                    <div className="min-w-0">
                      <b className="text-text-strong">{candidateLabel(item.candidateName)}</b>
                      <p className="text-[13px] text-text-muted">
                        {item.jobPostTitle}
                        {changePlace ? null : ` · ${MODE_LABEL[item.mode]}`}
                      </p>
                      {failure ? (
                        <span className="mt-0.5 flex items-center gap-1 text-[13px] font-bold text-red-700">
                          <Icon name="circle-alert" size={14} />
                          {FAILURE_LABEL[failure]}
                        </span>
                      ) : null}
                    </div>
                    <p className="flex items-center gap-2 font-num whitespace-nowrap tabular-nums">
                      <span className="text-text-muted line-through decoration-text-subtle">
                        {formatVnDayMonth(item.scheduledAt)} · {formatVnTime(item.scheduledAt)}
                      </span>
                      <Icon name="arrow-right" size={14} className="text-text-muted" />
                      <span className="sr-only">giờ mới</span>
                      <span className="font-semibold text-text-strong">
                        {next ? `${formatVnDayMonth(next)} · ${formatVnTime(next)}` : "Chưa chọn giờ"}
                      </span>
                    </p>
                  </li>
                );
              })}
            </ul>
            <p className="text-[13px] text-text-muted">
              Giờ {TZ_LABEL}. Mỗi ứng viên sẽ nhận một thông báo báo lịch mới.
            </p>
          </section>
        </form>
      </DialogBody>
      <DialogFooter>
        <DashButton variant="secondary" disabled={busy} onClick={onClose} className="max-[480px]:flex-1">
          Giữ lịch cũ
        </DashButton>
        {failedIds.length > 0 && remaining.length === 0 ? null : (
          <DashButton
            type="submit"
            form="rebatch-form"
            icon={failedIds.length > 0 ? "rotate-ccw" : "calendar-clock"}
            loading={busy}
            className="max-[480px]:flex-1"
          >
            {busy
              ? "Đang đổi lịch"
              : failedIds.length > 0
                ? "Bỏ lịch lỗi và thử lại"
                : `Đổi lịch ${count} hồ sơ`}
          </DashButton>
        )}
      </DialogFooter>
    </>
  );
}
