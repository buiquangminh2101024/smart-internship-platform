"use client";

import { useCallback, useState } from "react";
import { useParams, useRouter } from "next/navigation";
import { useQueryClient } from "@tanstack/react-query";
import { useEmployerJobApplications } from "@/hooks/useApplications";
import { useEmployerApplicationMatches } from "@/hooks/useJobMatch";
import { EMPLOYER_INTERVIEWS_KEY, useAwaitingSchedule, useEmployerInterviews } from "@/hooks/useInterviews";
import { MatchScoreBadge } from "@/components/jobs/MatchScoreBadge";
import { Card } from "@/components/ui/Card";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { ToastViewport, type ToastData } from "@/components/ui/Toast";
import { Pagination } from "@/components/ui/Pagination";
import { RowCheckbox, SelectionBar, TriStateCheckbox } from "@/components/interviews/SelectionBar";
import { useInterviewActions } from "@/components/interviews/useInterviewActions";
import { formatVnDayMonth, vnTodayIso } from "@/lib/dashboard-format";
import { addDaysIso, vnIso } from "@/lib/interview-format";
import { APPLICATION_STATUSES, APPLICATION_STATUS_LABEL } from "@/lib/application-status";
import type { ApplicationMatchSummary, ApplicationStatus, EmployerInterview } from "@sip/shared-types";

// Xếp hạng ứng viên (A3, AD-13 mục 9) — docs/05-frontend/phases/candidate-ranker/PLAN.md.
type SortMode = "newest" | "match";
const PAGE_SIZE = 10;

function hasCoverLetter(app: { coverLetter?: string | null }): boolean {
  return !!app.coverLetter?.trim();
}

/**
 * Sort thuần ở FE: điểm giảm dần (đơn chưa SCORED xếp cuối), điểm bằng nhau
 * ⇒ đơn có thư xin việc lên trước. Sort ổn định nên các đơn hoà hoàn toàn giữ
 * thứ tự API trả về.
 */
function sortApplicationsByMatch<T extends { id: string; coverLetter?: string | null }>(
  applications: T[],
  matchByApplication: Map<string, ApplicationMatchSummary>,
): T[] {
  const scoreOf = (app: T): number => {
    const match = matchByApplication.get(app.id);
    return match?.status === "SCORED" && match.score !== null ? match.score : -1;
  };
  return [...applications].sort(
    (a, b) => scoreOf(b) - scoreOf(a) || Number(hasCoverLetter(b)) - Number(hasCoverLetter(a)),
  );
}

let toastIdCounter = 0;

function useToast() {
  const [toasts, setToasts] = useState<ToastData[]>([]);
  const push = useCallback((tone: ToastData["tone"], message: string) => {
    const id = ++toastIdCounter;
    setToasts((prev) => [...prev, { id, tone, message }]);
  }, []);
  const dismiss = useCallback((id: number) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);
  return { toasts, push, dismiss };
}

/** Lịch sắp tới của công ty: 92 ngày (giới hạn một lần gọi của API) kể từ đầu hôm nay. */
function upcomingRange() {
  const today = vnTodayIso();
  return { from: vnIso(today, "00:00"), to: vnIso(addDaysIso(today, 92), "00:00") };
}

/** Vì sao hồ sơ không chọn được để đặt lịch. */
function notSelectableReason(status: ApplicationStatus, hasUpcoming: boolean): string {
  if (hasUpcoming) return "Đã có lịch, không chọn được";
  if (status === "PENDING" || status === "REVIEWING") return "Chưa tới bước phỏng vấn";
  if (status === "SHORTLISTED" || status === "INTERVIEWING") return "Đang tải trạng thái lịch";
  if (status === "JOB_CLOSED") return "Tin đã ngừng nhận hồ sơ";
  return "Hồ sơ đã có kết quả";
}

function candidateNameOf(app: { candidate?: { fullName?: string | null } | null }): string {
  return app.candidate?.fullName?.trim() || "Ứng viên chưa đặt tên";
}

export default function EmployerJobApplicationsPage() {
  const params = useParams();
  const router = useRouter();
  const jobId = params.id as string;
  const queryClient = useQueryClient();
  const { toasts, push, dismiss } = useToast();
  
  const [statusFilter, setStatusFilter] = useState<ApplicationStatus | "">("");
  // null: người dùng chưa tự chọn ⇒ mặc định "Phù hợp nhất" khi có điểm (AD-25, F3).
  const [sortMode, setSortMode] = useState<SortMode | null>(null);
  const [page, setPage] = useState(1);

  const { data: applications, isLoading, isError } = useEmployerJobApplications(jobId, statusFilter ? statusFilter : undefined);
  // Điểm tham khảo, ghép theo applicationId. Trang này chấm trực tiếp nên có điểm cả với tin đã đóng.
  const { data: matches, isError: isMatchesError } = useEmployerApplicationMatches(jobId);
  const matchByApplication = new Map((matches ?? []).map((match) => [match.applicationId, match]));
  // Sửa D4 (candidate-ranker): điểm chưa về thì hiện theo thứ tự API, không skeleton danh sách;
  // điểm về thì xếp theo điểm. Tải điểm lỗi ⇒ giữ "Mới nhất".
  const matchesReady = !!matches;
  const effectiveSortMode: SortMode = matchesReady ? (sortMode ?? "match") : "newest";
  const displayedApplications =
    applications && effectiveSortMode === "match"
      ? sortApplicationsByMatch(applications, matchByApplication)
      : applications;
  const pageCount = Math.max(1, Math.ceil((displayedApplications?.length ?? 0) / PAGE_SIZE));
  const safePage = Math.min(page, pageCount);
  const pagedApplications = (displayedApplications ?? []).slice((safePage - 1) * PAGE_SIZE, safePage * PAGE_SIZE);

  // Lịch phỏng vấn (FE-5): hồ sơ chờ đặt lịch của tin này chọn được; hồ sơ đã có lịch hiện ngày.
  const { data: awaiting } = useAwaitingSchedule(jobId);
  const awaitingById = new Map((awaiting ?? []).map((item) => [item.applicationId, item]));
  const [range] = useState(upcomingRange);
  const [now] = useState(Date.now);
  const { data: upcoming } = useEmployerInterviews(range, { jobPostId: jobId });
  const upcomingByApplication = new Map<string, EmployerInterview>();
  for (const interview of upcoming ?? []) {
    if (new Date(interview.scheduledAt).getTime() <= now) continue;
    if (!upcomingByApplication.has(interview.applicationId)) upcomingByApplication.set(interview.applicationId, interview);
  }
  // Trang này không giữ hàng cũ: sau mọi thao tác, tải lại trạng thái hồ sơ và lịch ngay.
  const interviewActions = useInterviewActions({
    notify: push,
    onChanged: () => {
      void queryClient.invalidateQueries({ queryKey: EMPLOYER_INTERVIEWS_KEY });
      void queryClient.invalidateQueries({ queryKey: ["employer", "job-posts", jobId, "applications"] });
    },
  });
  const { selected, toggle } = interviewActions;
  const selectableInView = pagedApplications.flatMap((app) => {
    const item = awaitingById.get(app.id);
    return item ? [item] : [];
  });
  const selectedInView = selectableInView.filter((item) => selected.has(item.applicationId)).length;

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <h1 className="text-2xl font-bold">Danh sách ứng viên</h1>
        <div className="flex flex-wrap gap-2">
          {/* Đổi trạng thái hồ sơ nằm ở trang "Ứng viên", lọc sẵn theo tin này. */}
          <Button as="a" href={`/employer/applications?job=${encodeURIComponent(jobId)}`} variant="secondary" iconAfter="arrow-right">
            Xử lý hồ sơ của tin này
          </Button>
          <Button variant="secondary" onClick={() => router.back()}>Quay lại tin tuyển dụng</Button>
        </div>
      </div>

      <Card padding="md" className="flex flex-wrap items-center gap-4">
        <span className="text-sm font-medium">Lọc theo trạng thái:</span>
        <select 
          className="border rounded p-2"
          value={statusFilter}
          onChange={(e) => {
            setStatusFilter(e.target.value as ApplicationStatus | "");
            setPage(1);
          }}
        >
          <option value="">Tất cả</option>
          {APPLICATION_STATUSES.map((status) => (
            <option key={status} value={status}>
              {APPLICATION_STATUS_LABEL[status].label}
            </option>
          ))}
        </select>
        <span className="text-sm font-medium">Sắp xếp:</span>
        <select
          className="border rounded p-2"
          value={effectiveSortMode}
          onChange={(e) => {
            setSortMode(e.target.value as SortMode);
            setPage(1);
          }}
        >
          <option value="newest">Mới nhất</option>
          <option value="match" disabled={!matchesReady}>
            Phù hợp nhất
          </option>
        </select>
        <span className="text-xs text-gray-500">
          {matchesReady
            ? "Điểm chỉ mang tính tham khảo, không phải quyết định tuyển dụng."
            : isMatchesError
              ? "Không tải được điểm phù hợp"
              : "Đang tải điểm phù hợp…"}
        </span>
      </Card>

      {isLoading ? (
        <p>Đang tải...</p>
      ) : isError ? (
        <p>Có lỗi xảy ra khi tải danh sách ứng viên.</p>
      ) : !displayedApplications || displayedApplications.length === 0 ? (
        <Card padding="lg">
          <p>Chưa có ứng viên nào.</p>
        </Card>
      ) : (
        <div className="bg-white rounded-lg border overflow-hidden">
          <table className="w-full text-left text-sm">
            <thead className="bg-gray-50 border-b">
              <tr>
                <th className="w-14 py-0 pr-0 pl-3">
                  <TriStateCheckbox
                    label="Chọn tất cả hồ sơ chờ đặt lịch đang hiện"
                    checked={selectableInView.length > 0 && selectedInView === selectableInView.length}
                    indeterminate={selectedInView > 0 && selectedInView < selectableInView.length}
                    disabled={selectableInView.length === 0}
                    onChange={(checked) => toggle(selectableInView, checked)}
                  />
                </th>
                <th className="p-4 font-medium">Ứng viên</th>
                <th className="p-4 font-medium">Email</th>
                <th className="p-4 font-medium">Ngày nộp</th>
                <th className="p-4 font-medium">Trạng thái</th>
                <th className="p-4 font-medium" title="Theo hồ sơ hiện tại của ứng viên — chỉ mang tính tham khảo">
                  Phù hợp
                </th>
                <th className="p-4 font-medium">Thao tác</th>
              </tr>
            </thead>
            <tbody>
              {pagedApplications.map(app => {
                const awaitingItem = awaitingById.get(app.id);
                const upcomingInterview = upcomingByApplication.get(app.id);
                const isSelected = selected.has(app.id);
                return (
                  <tr
                    key={app.id}
                    className={`border-b last:border-0 ${isSelected ? "bg-brand-50" : "hover:bg-gray-50"}`}
                  >
                    <td className="w-14 py-0 pr-0 pl-3">
                      <RowCheckbox
                        label={candidateNameOf(app)}
                        checked={isSelected}
                        disabled={!awaitingItem}
                        disabledReason={notSelectableReason(app.status, upcomingInterview !== undefined)}
                        onChange={(checked) => awaitingItem && toggle([awaitingItem], checked)}
                      />
                    </td>
                    <td className="p-4 font-medium">{candidateNameOf(app)}</td>
                    <td className="p-4 text-gray-600">{app.candidate?.user?.email || "N/A"}</td>
                    <td className="p-4 font-num text-gray-600 tabular-nums">{formatVnDayMonth(app.createdAt)}</td>
                    <td className="p-4">
                      <div className="flex flex-wrap gap-1.5">
                        <Badge tone={APPLICATION_STATUS_LABEL[app.status].tone}>
                          {APPLICATION_STATUS_LABEL[app.status].label}
                        </Badge>
                        {upcomingInterview ? (
                          <Badge tone="neutral" icon="calendar">
                            Đã có lịch {formatVnDayMonth(upcomingInterview.scheduledAt)}
                          </Badge>
                        ) : awaitingItem?.status === "INTERVIEWING" ? (
                          <Badge tone="warning">Cần đặt lại lịch</Badge>
                        ) : null}
                      </div>
                    </td>
                    <td className="p-4">
                      <MatchScoreBadge
                        score={matchByApplication.get(app.id)?.score}
                        status={matchByApplication.get(app.id)?.status}
                      />
                    </td>
                    <td className="p-4">
                      <div className="flex flex-wrap gap-2">
                        <Button as="a" href={"/employer/applications/" + app.id} size="sm" variant="secondary">
                          Xem chi tiết
                        </Button>
                        {upcomingInterview ? (
                          <Button
                            size="sm"
                            variant="secondary"
                            icon="calendar-clock"
                            onClick={() => interviewActions.reschedule(upcomingInterview)}
                          >
                            Đổi lịch
                          </Button>
                        ) : null}
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}

      {displayedApplications && displayedApplications.length > 0 ? (
        <Pagination
          page={safePage}
          pageCount={pageCount}
          onChange={(nextPage) => {
            setPage(nextPage);
            window.scrollTo({ top: 0, behavior: "smooth" });
          }}
          label="Phân trang danh sách ứng viên"
        />
      ) : null}

      <SelectionBar
        count={selected.size}
        onClear={interviewActions.clearSelection}
        onSchedule={() => interviewActions.schedule([...selected.values()])}
      />
      {interviewActions.dialogs}
      <ToastViewport toasts={toasts} onDismiss={dismiss} />
    </div>
  );
}
