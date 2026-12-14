"use client";

import { Suspense, useRef, type KeyboardEvent } from "react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import type { OutreachInvitationStatus } from "@sip/shared-types";
import { type CompanyInvitationFilter, useOutreachSummary } from "@/hooks/useCandidateOutreach";
import { BlockError, BlockSkeleton } from "@/components/dashboard/BlockState";
import {
  AutoShareSettingsPanel,
  CompanyInvitationsPanel,
  OutreachJobsPanel,
  OutreachStats,
} from "@/components/employer/OutreachHubBlocks";

// Trang "Lời mời" cấp công ty — docs/05-frontend/phases/outreach-hub/PLAN.md.
// Bộ lọc nằm trên URL (?status=&job=&mine=1) để quay lại vẫn giữ.

const STATUS_PARAMS: Record<string, OutreachInvitationStatus> = {
  pending: "PENDING",
  accepted: "ACCEPTED",
  declined: "DECLINED",
  expired: "EXPIRED",
};

type OutreachTab = "jobs" | "invitations";

const TABS: { value: OutreachTab; label: string }[] = [
  { value: "jobs", label: "Tìm ứng viên theo tin" },
  { value: "invitations", label: "Lời mời đã gửi" },
];
const tabId = (tab: OutreachTab) => `outreach-tab-${tab}`;
const PANEL_ID = "outreach-panel";

export default function EmployerOutreachPage() {
  // useSearchParams() cần Suspense boundary khi Next prerender route này.
  return (
    <Suspense
      fallback={
        <div className="mx-auto w-full max-w-[1240px] p-4 sm:p-6">
          <BlockSkeleton height={480} />
        </div>
      }
    >
      <OutreachPageContent />
    </Suspense>
  );
}

function OutreachPageContent() {
  const searchParams = useSearchParams();
  const router = useRouter();
  const pathname = usePathname();
  const summary = useOutreachSummary();

  const jobParam = searchParams.get("job") || null;
  const filter: CompanyInvitationFilter = {
    status: STATUS_PARAMS[searchParams.get("status") ?? ""] ?? null,
    // Tin không còn trong danh sách của công ty (link cũ, id sai) ⇒ bỏ lọc thay vì báo lỗi.
    jobPostId:
      jobParam && summary.data && !summary.data.jobs.some((job) => job.jobPostId === jobParam) ? null : jobParam,
    mine: searchParams.get("mine") === "1",
  };
  // ?tab=invitations; link cũ có bộ lọc lời mời mà không có tab thì mở tab Lời mời đã gửi.
  const tabParam = searchParams.get("tab");
  const hasInvitationFilter = searchParams.has("status") || searchParams.has("job") || searchParams.has("mine");
  const tab: OutreachTab =
    tabParam === "invitations" || (tabParam === null && hasInvitationFilter) ? "invitations" : "jobs";
  const tabRefs = useRef<Partial<Record<OutreachTab, HTMLButtonElement | null>>>({});

  function selectTab(next: OutreachTab) {
    if (next === tab) return;
    const params = new URLSearchParams(next === "invitations" ? searchParams.toString() : "");
    if (next === "invitations") params.set("tab", "invitations");
    const query = params.toString();
    router.push(query ? `${pathname}?${query}` : pathname, { scroll: false });
  }

  function handleTabKey(event: KeyboardEvent<HTMLDivElement>) {
    if (event.key !== "ArrowLeft" && event.key !== "ArrowRight") return;
    event.preventDefault();
    const index = TABS.findIndex((item) => item.value === tab);
    const next = TABS[(index + (event.key === "ArrowRight" ? 1 : TABS.length - 1)) % TABS.length]!.value;
    selectTab(next);
    tabRefs.current[next]?.focus();
  }

  function updateFilter(patch: Partial<CompanyInvitationFilter>) {
    const next = { ...filter, ...patch };
    const params = new URLSearchParams({ tab: "invitations" });
    if (next.status) params.set("status", next.status.toLowerCase());
    if (next.jobPostId) params.set("job", next.jobPostId);
    if (next.mine) params.set("mine", "1");
    router.replace(`${pathname}?${params.toString()}`, { scroll: false });
  }

  return (
    <div className="mx-auto flex w-full max-w-[1240px] flex-col gap-6 p-5 text-[15px] text-text-body sm:p-7">
      <header className="animate-fade-up">
        <h1 className="text-3xl font-extrabold tracking-tight text-text-strong">Lời mời</h1>
        <p className="mt-1.5 text-base text-text-muted">Mời ứng viên phù hợp ứng tuyển vào tin của bạn.</p>
      </header>

      {summary.isPending ? (
        <>
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
            <BlockSkeleton height={188} />
            <BlockSkeleton height={188} />
          </div>
        </>
      ) : summary.isError ? (
        <BlockError
          what="số liệu lời mời"
          onRetry={() => void summary.refetch()}
          retrying={summary.isFetching}
          minHeight={120}
        />
      ) : (
        <>
          <OutreachStats summary={summary.data} />
          {summary.data.quota.mode !== "BLOCKED" && summary.data.quota.autoAllowed ? (
            <AutoShareSettingsPanel dailyQuota={summary.data.quota.dailyQuota} />
          ) : null}
        </>
      )}

      <div className="flex flex-col gap-4">
        <div
          role="tablist"
          aria-label="Lời mời"
          onKeyDown={handleTabKey}
          className="flex gap-1 border-b border-border-subtle"
        >
          {TABS.map((item) => {
            const isSelected = item.value === tab;
            return (
              <button
                key={item.value}
                ref={(element) => {
                  tabRefs.current[item.value] = element;
                }}
                type="button"
                role="tab"
                id={tabId(item.value)}
                aria-selected={isSelected}
                aria-controls={PANEL_ID}
                tabIndex={isSelected ? 0 : -1}
                onClick={() => selectTab(item.value)}
                className={`-mb-px inline-flex h-11 shrink-0 cursor-pointer items-center gap-2 border-b-2 px-3 text-sm font-bold whitespace-nowrap transition-colors duration-150 focus-visible:rounded-md focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-brand-500 motion-reduce:transition-none ${
                  isSelected ? "border-brand-600 text-brand-700" : "border-transparent text-text-muted hover:text-text-strong"
                }`}
              >
                {item.label}
              </button>
            );
          })}
        </div>

        <div role="tabpanel" id={PANEL_ID} aria-labelledby={tabId(tab)}>
          {tab === "jobs" ? (
            summary.isPending ? (
              <BlockSkeleton height={320} />
            ) : summary.isError ? null : (
              <OutreachJobsPanel jobs={summary.data.jobs} />
            )
          ) : (
            <CompanyInvitationsPanel
              filter={filter}
              jobs={summary.data?.jobs}
              onFilterChange={updateFilter}
              onReset={() => router.replace(`${pathname}?tab=invitations`, { scroll: false })}
            />
          )}
        </div>
      </div>
    </div>
  );
}
