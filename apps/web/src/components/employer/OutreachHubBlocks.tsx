import Link from "next/link";
import { type FormEvent, useState } from "react";
import type { EmployerOutreachSummary, OutreachInvitationStatus, OutreachJobSummary } from "@sip/shared-types";
import {
  type CompanyInvitationFilter,
  useCompanyOutreachInvitations,
  useCompanyOutreachSettings,
  useUpdateCompanyOutreachSettings,
} from "@/hooks/useCandidateOutreach";
import { useEmployerMe } from "@/hooks/useEmployerMe";
import { ApiError } from "@/lib/api-client";
import { formatNumber } from "@/lib/dashboard-format";
import { formatDeadline, JOB_STATUS_LABEL } from "@/lib/job-post-display";
import { Select } from "@/components/ui/Select";
import { StatCard } from "@/components/ui/StatCard";
import { Pagination } from "@/components/ui/Pagination";
import { useCursorPagination } from "@/hooks/useCursorPagination";
import { BlockError, BlockSkeleton } from "@/components/dashboard/BlockState";
import { DashButton } from "@/components/dashboard/DashButton";
import { Panel, PanelHead } from "@/components/dashboard/Panel";
import { QuotaBar } from "@/components/dashboard/QuotaBar";
import { ChipGroup, type ChipOption } from "@/components/dashboard/RangeChips";
import { SegmentBar } from "@/components/dashboard/SegmentBar";
import { INVITATION_STATUS_LABEL, SentInvitationRow } from "./SentInvitationRow";

// Các khối của trang "Lời mời" (docs/05-frontend/phases/outreach-hub/PLAN.md).
// Số liệu cấp công ty (Q1); tìm / mời vẫn ở trang tìm ứng viên của từng tin.

// ─── Hàng số liệu ──────────────────────────────────────────────────────────

export function OutreachStats({ summary }: { summary: EmployerOutreachSummary }) {
  const { quota, last30Days } = summary;
  const expired = Math.max(0, last30Days.sent - last30Days.accepted - last30Days.declined - last30Days.pending);

  return (
    <section aria-label="Số liệu lời mời" className="grid grid-cols-1 gap-4 md:grid-cols-2">
      {quota.mode === "BLOCKED" ? (
        <StatCard
          label="Lời mời còn lại hôm nay"
          icon="send"
          value="—"
          hint="Cần gói còn hiệu lực để gửi lời mời"
          footer={
            <DashButton href="/employer/subscription" variant="secondary" size="sm" iconAfter="arrow-right" className="self-start">
              Xem gói dịch vụ
            </DashButton>
          }
        />
      ) : (
        <StatCard
          label="Lời mời còn lại hôm nay"
          icon="send"
          value={formatNumber(quota.remainingToday)}
          unit={`/ ${formatNumber(quota.dailyQuota)} lời mời`}
          hint={quota.mode === "TRIAL" ? "Đang dùng thử, đặt lại lúc 07:00 mỗi ngày" : "Đặt lại lúc 07:00 mỗi ngày"}
          footer={
            <QuotaBar
              used={quota.usedToday}
              total={quota.dailyQuota}
              // AD-23 — phần hệ thống tự mời đã dùng trong hạn mức của công ty.
              {...(quota.autoAllowed
                ? {
                    extra: {
                      label:
                        // Hạ tỉ lệ sau khi đã tự mời trong ngày ⇒ đã dùng vượt giới hạn mới, ghi rõ thay vì "26/0".
                        quota.autoUsedToday > quota.autoLimitToday ? (
                          <>
                            Tự động: <Num value={quota.autoUsedToday} /> đã gửi, giới hạn mới{" "}
                            <Num value={quota.autoLimitToday} /> nên hôm nay ngừng tự mời · Tổng:{" "}
                            <Num value={quota.usedToday} />/<Num value={quota.dailyQuota} />
                          </>
                        ) : (
                          <>
                            Tự động: <Num value={quota.autoUsedToday} />/<Num value={quota.autoLimitToday} /> · Tổng:{" "}
                            <Num value={quota.usedToday} />/<Num value={quota.dailyQuota} /> hôm nay
                          </>
                        ),
                    },
                  }
                : {})}
            />
          }
        />
      )}

      <StatCard
        label="Kết quả 30 ngày"
        icon="mail-check"
        value={formatNumber(last30Days.sent)}
        unit="lời mời đã gửi"
        hint={
          last30Days.sent > 0
            ? `Chấp nhận ${formatNumber(last30Days.accepted)} / ${formatNumber(last30Days.sent)} (${Math.round(
                (last30Days.accepted / last30Days.sent) * 100,
              )}%)`
            : "Chưa gửi lời mời nào trong 30 ngày qua"
        }
        footer={
          <SegmentBar
            label="Kết quả lời mời 30 ngày"
            segments={[
              { label: "Chấp nhận", value: last30Days.accepted, tone: "success" },
              { label: "Đang chờ", value: last30Days.pending, tone: "wait-mid" },
              { label: "Từ chối", value: last30Days.declined, tone: "brand-soft" },
              { label: "Hết hạn", value: expired, tone: "muted" },
            ]}
          />
        }
      />
    </section>
  );
}

// ─── Tỉ lệ hạn mức dành cho tự động mời (AD-23 mục 5) ──────────────────────

const AUTO_SHARE_TITLE_ID = "outreach-auto-share-title";
const AUTO_SHARE_INPUT_ID = "outreach-auto-share";

/** Số nguyên 0–100, khớp `updateCompanyOutreachSettingsSchema` của backend; sai thì null. */
function parseSharePercent(value: string): number | null {
  if (!/^\d{1,3}$/.test(value.trim())) return null;
  const percent = Number(value.trim());
  return percent <= 100 ? percent : null;
}

/**
 * Chỉ hiện khi gói có tự động mời (không hiện ở gói Dùng thử). Quản trị viên công ty sửa
 * được, người khác chỉ xem. Số lượt tính như backend: `floor(hạn mức × tỉ lệ / 100)`.
 */
export function AutoShareSettingsPanel({ dailyQuota }: { dailyQuota: number }) {
  const settings = useCompanyOutreachSettings(true);
  const update = useUpdateCompanyOutreachSettings();
  const { data: me } = useEmployerMe();
  const isAdmin = me?.employer?.isCompanyAdmin ?? false;
  const [draft, setDraft] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);

  const head = (
    <PanelHead
      as="h2"
      id={AUTO_SHARE_TITLE_ID}
      title="Tự động mời"
      subtitle="Phần hạn mức mỗi ngày hệ thống được dùng để tự mời ứng viên cho các tin bật tự động mời."
    />
  );

  if (settings.isPending) {
    return (
      <Panel labelledBy={AUTO_SHARE_TITLE_ID}>
        {head}
        <BlockSkeleton height={96} />
      </Panel>
    );
  }
  if (settings.isError) {
    return (
      <Panel labelledBy={AUTO_SHARE_TITLE_ID}>
        {head}
        <BlockError what="cài đặt tự động mời" onRetry={() => void settings.refetch()} retrying={settings.isFetching} />
      </Panel>
    );
  }

  const current = settings.data.autoSharePercent;
  const input = draft ?? String(current);
  const percent = parseSharePercent(input);
  const shown = percent ?? current;
  const autoLimit = Math.floor((dailyQuota * shown) / 100);
  const manualLeft = dailyQuota - autoLimit;
  const error = percent === null ? "Nhập số nguyên từ 0 đến 100." : undefined;
  const changed = percent !== null && percent !== current;

  function submit(event: FormEvent) {
    event.preventDefault();
    if (percent === null || !changed) return;
    update.mutate(
      { autoSharePercent: percent },
      {
        onSuccess: () => {
          setDraft(null);
          setSaved(true);
        },
      },
    );
  }

  return (
    <Panel labelledBy={AUTO_SHARE_TITLE_ID}>
      {head}
      {isAdmin ? (
        <form onSubmit={submit} className="grid gap-2" noValidate>
          <div className="flex flex-wrap items-center gap-2 text-text-body">
            <label htmlFor={AUTO_SHARE_INPUT_ID}>Tự động mời được dùng tối đa</label>
            <input
              id={AUTO_SHARE_INPUT_ID}
              type="number"
              inputMode="numeric"
              min={0}
              max={100}
              step={1}
              value={input}
              aria-invalid={error ? true : undefined}
              aria-describedby={`${AUTO_SHARE_INPUT_ID}-calc`}
              onChange={(event) => {
                setDraft(event.target.value);
                setSaved(false);
                update.reset();
              }}
              className={[
                "h-9 w-24 rounded-lg border bg-white px-3 text-right font-num tabular-nums outline-none transition-colors",
                "focus:border-brand-500 focus:ring-2 focus:ring-brand-100",
                error ? "border-red-400" : "border-border-default",
              ].join(" ")}
            />
            <span>% hạn mức mỗi ngày</span>
          </div>
          {error ? <p className="text-red-600">{error}</p> : null}
          <p id={`${AUTO_SHARE_INPUT_ID}-calc`} className="text-text-body">
            → <Num value={autoLimit} /> / <Num value={dailyQuota} /> lời mời. Còn ít nhất <Num value={manualLeft} /> lượt
            để bạn tự mời.
          </p>
          {shown === 100 ? (
            <p className="rounded-lg border-l-[3px] border-marigold-500 bg-marigold-100 px-3 py-2 text-marigold-800" role="status">
              Tự động có thể dùng hết lượt, bạn sẽ không mời tay được trong ngày.
            </p>
          ) : null}
          <p className="text-text-muted">
            Đề xuất: 80%. Hệ thống tự mời phần lớn, bạn vẫn còn lượt để mời thêm người mình chọn.
          </p>
          <div className="flex flex-wrap items-center gap-3">
            <DashButton type="submit" size="sm" disabled={!changed} loading={update.isPending}>
              Lưu tỉ lệ
            </DashButton>
            {update.isError ? (
              <p className="text-red-600" role="alert">
                {update.error instanceof ApiError ? update.error.message : "Không lưu được tỉ lệ, vui lòng thử lại."}
              </p>
            ) : saved ? (
              <p className="text-success-700" role="status">
                Đã lưu tỉ lệ {current}%.
              </p>
            ) : null}
          </div>
        </form>
      ) : (
        <div className="grid gap-1 text-text-body">
          <p>
            Tự động mời được dùng tối đa <Num value={current} />% hạn mức mỗi ngày → <Num value={autoLimit} /> /{" "}
            <Num value={dailyQuota} /> lời mời.
          </p>
          <p className="text-text-muted">Chỉ quản trị viên công ty đổi được tỉ lệ này.</p>
        </div>
      )}
    </Panel>
  );
}

// ─── Tìm ứng viên theo tin ─────────────────────────────────────────────────

const JOBS_TITLE_ID = "outreach-jobs-title";

const JOBS_PAGE_SIZE = 5;

export function OutreachJobsPanel({ jobs }: { jobs: OutreachJobSummary[] }) {
  // Q3 — chỉ tin đang hiển thị mới tìm / mời được. Tin bạn đăng (tìm được) lên trước,
  // giữ nguyên thứ tự API trong mỗi nhóm.
  const published = jobs
    .filter((job) => job.status === "PUBLISHED")
    .sort((a, b) => Number(b.isOwner) - Number(a.isOwner));
  // `summary.jobs` đã có đủ tin của công ty (giới hạn theo hạn mức gói), nên chia trang tại trình duyệt.
  const [page, setPage] = useState(1);
  const pageCount = Math.max(1, Math.ceil(published.length / JOBS_PAGE_SIZE));
  const safePage = Math.min(page, pageCount);
  const pagedJobs = published.slice((safePage - 1) * JOBS_PAGE_SIZE, safePage * JOBS_PAGE_SIZE);

  return (
    <Panel labelledBy={JOBS_TITLE_ID}>
      <PanelHead
        as="h2"
        id={JOBS_TITLE_ID}
        title="Tìm ứng viên theo tin"
        subtitle="Mỗi lượt tìm gợi ý tối đa 10 ứng viên phù hợp với một tin đang hiển thị."
      />
      {published.length === 0 ? (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg bg-surface-page p-4">
          <p className="text-text-body">Chưa có tin nào đang hiển thị. Đăng tin để bắt đầu mời ứng viên.</p>
          <DashButton href="/employer/jobs/new" icon="plus" size="sm">
            Đăng tin mới
          </DashButton>
        </div>
      ) : (
        <>
          <ul className="divide-y divide-border-subtle">
            {pagedJobs.map((job) => (
              <OutreachJobRow key={job.jobPostId} job={job} />
            ))}
          </ul>
          <Pagination page={safePage} pageCount={pageCount} onChange={setPage} label="Phân trang tin tuyển dụng" />
        </>
      )}
    </Panel>
  );
}

function OutreachJobRow({ job }: { job: OutreachJobSummary }) {
  const { invitations } = job;

  return (
    <li className="flex flex-wrap items-center justify-between gap-3 py-3 first:pt-0 last:pb-0">
      <div className="grid min-w-0 flex-1 gap-0.5">
        <Link
          href={`/employer/jobs/${job.jobPostId}`}
          className="font-semibold break-words text-text-strong hover:text-brand-700 hover:underline"
        >
          {job.title}
        </Link>
        <p className="text-text-muted">
          {formatDeadline(job.expiresAt)} · Đã mời <Num value={invitations.total} /> · Chấp nhận{" "}
          <Num value={invitations.accepted} /> · Đang chờ <Num value={invitations.pending} />
        </p>
        {job.isOwner ? null : (
          <p className="text-text-muted">
            Chỉ người đăng tin mới tìm và mời được.
          </p>
        )}
      </div>
      {job.isOwner ? (
        <DashButton href={`/employer/jobs/${job.jobPostId}/candidate-search`} variant="secondary" size="sm" icon="search">
          Tìm ứng viên
        </DashButton>
      ) : (
        <DashButton variant="secondary" size="sm" icon="lock" disabled>
          Tìm ứng viên
        </DashButton>
      )}
    </li>
  );
}

function Num({ value }: { value: number }) {
  return <span className="font-num font-bold tabular-nums text-text-strong">{formatNumber(value)}</span>;
}

// ─── Lời mời đã gửi ────────────────────────────────────────────────────────

const STATUS_ORDER: OutreachInvitationStatus[] = ["PENDING", "ACCEPTED", "DECLINED", "EXPIRED"];
const STATUS_OPTIONS: ChipOption<OutreachInvitationStatus | "ALL">[] = [
  { value: "ALL", label: "Tất cả" },
  ...STATUS_ORDER.map((status) => ({ value: status, label: INVITATION_STATUS_LABEL[status].label })),
];
const SCOPE_OPTIONS: ChipOption<"all" | "mine">[] = [
  { value: "all", label: "Cả công ty" },
  { value: "mine", label: "Bạn gửi" },
];
const INVITATIONS_TITLE_ID = "outreach-invitations-title";

export interface CompanyInvitationsPanelProps {
  filter: CompanyInvitationFilter;
  /** `summary.jobs` — undefined khi số liệu chưa tải xong (ô chọn tin chỉ có "Tất cả tin"). */
  jobs: OutreachJobSummary[] | undefined;
  onFilterChange: (patch: Partial<CompanyInvitationFilter>) => void;
  onReset: () => void;
}

export function CompanyInvitationsPanel({ filter, jobs, onFilterChange, onReset }: CompanyInvitationsPanelProps) {
  const query = useCompanyOutreachInvitations(filter);
  const items = query.data?.pages.flatMap((page) => page.items) ?? [];
  const { page, pageCount, pagedItems, setPage, goToPage } = useCursorPagination({
    items,
    hasNextPage: Boolean(query.hasNextPage),
    isFetchingNextPage: query.isFetchingNextPage,
    fetchNextPage: () => query.fetchNextPage(),
    pageSize: 15,
  });
  const filtered = filter.status !== null || filter.jobPostId !== null || filter.mine;

  const jobOptions = [
    { value: "", label: "Tất cả tin" },
    ...(jobs ?? []).map((job) => ({
      value: job.jobPostId,
      label: job.status === "PUBLISHED" ? job.title : `${job.title} (${JOB_STATUS_LABEL[job.status].label})`,
    })),
  ];

  return (
    <Panel labelledBy={INVITATIONS_TITLE_ID}>
      <PanelHead
        as="h2"
        id={INVITATIONS_TITLE_ID}
        title="Lời mời đã gửi"
        subtitle="Mới nhất trước. Trạng thái tự cập nhật khi ứng viên trả lời."
      />

      <div className="flex flex-wrap items-center gap-3">
        <ChipGroup
          label="Lọc theo trạng thái"
          options={STATUS_OPTIONS}
          value={filter.status ?? "ALL"}
          onChange={(value) => {
            setPage(1);
            onFilterChange({ status: value === "ALL" ? null : value });
          }}
          className="flex-wrap"
        />
        <ChipGroup
          label="Người gửi"
          options={SCOPE_OPTIONS}
          value={filter.mine ? "mine" : "all"}
          onChange={(value) => {
            setPage(1);
            onFilterChange({ mine: value === "mine" });
          }}
        />
        <div className="w-full sm:w-72">
          <Select
            id="outreach-job-filter"
            aria-label="Lọc theo tin"
            size="sm"
            options={jobOptions}
            value={filter.jobPostId ?? ""}
            onChange={(event) => {
              setPage(1);
              onFilterChange({ jobPostId: event.target.value || null });
            }}
          />
        </div>
      </div>

      {query.isPending ? (
        <div className="grid gap-3" aria-busy="true" aria-label="Đang tải lời mời">
          {[0, 1, 2].map((index) => (
            <BlockSkeleton key={index} height={112} />
          ))}
        </div>
      ) : query.isError && items.length === 0 ? (
        <BlockError what="danh sách lời mời" onRetry={() => void query.refetch()} retrying={query.isFetching} />
      ) : items.length === 0 ? (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg bg-surface-page p-4">
          <p className="text-text-body">
            {filtered
              ? "Không có lời mời nào khớp bộ lọc."
              : "Bạn chưa gửi lời mời nào. Chọn một tin ở tab Tìm ứng viên theo tin để tìm ứng viên phù hợp."}
          </p>
          {filtered ? (
            <DashButton variant="secondary" size="sm" icon="x" onClick={onReset}>
              Xoá bộ lọc
            </DashButton>
          ) : null}
        </div>
      ) : (
        <>
          <div className="grid gap-3">
            {pagedItems.map((invitation) => (
              <SentInvitationRow
                key={invitation.invitationId}
                invitation={invitation}
                jobPost={invitation.jobPost}
                sentByMe={invitation.sentByMe}
              />
            ))}
          </div>
          {query.isFetchNextPageError ? (
            <BlockError what="thêm lời mời" onRetry={() => void query.fetchNextPage()} retrying={query.isFetchingNextPage} />
          ) : null}
          <Pagination
            page={page}
            pageCount={pageCount}
            onChange={(nextPage) => void goToPage(nextPage)}
            label="Phân trang lời mời đã gửi"
          />
        </>
      )}
    </Panel>
  );
}
