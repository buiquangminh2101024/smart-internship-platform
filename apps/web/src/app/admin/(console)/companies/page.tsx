"use client";

import { useState } from "react";
import { useInfiniteQuery } from "@tanstack/react-query";
import type { Company, CompanyVerificationStatus, PaginatedResponse } from "@sip/shared-types";
import { apiFetch } from "@/lib/api-client";
import { Card } from "@/components/ui/Card";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { Pagination } from "@/components/ui/Pagination";
import { useCursorPagination } from "@/hooks/useCursorPagination";

const STATUS_LABEL: Record<CompanyVerificationStatus, { label: string; tone: "success" | "warning" | "danger" }> = {
  VERIFIED: { label: "Đã xác thực", tone: "success" },
  PENDING: { label: "Chờ xác thực", tone: "warning" },
  REJECTED: { label: "Bị từ chối", tone: "danger" },
};

const FILTERS: { value: CompanyVerificationStatus | "ALL"; label: string }[] = [
  { value: "PENDING", label: "Chờ xác thực" },
  { value: "VERIFIED", label: "Đã xác thực" },
  { value: "REJECTED", label: "Bị từ chối" },
  { value: "ALL", label: "Tất cả" },
];

export default function AdminCompaniesPage() {
  const [status, setStatus] = useState<CompanyVerificationStatus | "ALL">("PENDING");

  const query = useInfiniteQuery({
    queryKey: ["admin-companies", status],
    initialPageParam: undefined as string | undefined,
    queryFn: ({ pageParam }) => {
      const params = new URLSearchParams();
      if (status !== "ALL") params.set("status", status);
      if (pageParam) params.set("cursor", pageParam);
      const qs = params.toString();
      return apiFetch<PaginatedResponse<Company>>("admin", `/companies${qs ? `?${qs}` : ""}`);
    },
    getNextPageParam: (lastPage) => (lastPage.hasMore ? lastPage.nextCursor : undefined),
  });

  const companies = query.data?.pages.flatMap((p) => p.items) ?? [];
  const { page, pageCount, pagedItems, setPage, goToPage } = useCursorPagination({
    items: companies,
    hasNextPage: Boolean(query.hasNextPage),
    isFetchingNextPage: query.isFetchingNextPage,
    fetchNextPage: () => query.fetchNextPage(),
    pageSize: 10,
  });

  return (
    <div className="mx-auto grid w-full max-w-[1360px] gap-6 p-5 text-[15px] sm:p-7">
      <div className="animate-fade-up grid gap-1">
        <h1 className="text-3xl font-extrabold tracking-tight text-text-strong">Quản lý công ty</h1>
        <p className="text-base text-text-muted">Xác minh hồ sơ doanh nghiệp và quản lý trạng thái hoạt động.</p>
      </div>

      <div className="flex flex-wrap gap-2">
        {FILTERS.map((f) => (
          <Button
            key={f.value}
            variant={status === f.value ? "primary" : "secondary"}
            size="sm"
            onClick={() => {
              setStatus(f.value);
              setPage(1);
            }}
          >
            {f.label}
          </Button>
        ))}
      </div>

      {query.isLoading ? (
        <p className="text-sm text-text-muted">Đang tải...</p>
      ) : companies.length === 0 ? (
        <p className="text-sm text-text-muted">Không có công ty nào.</p>
      ) : (
        <div className="grid gap-3">
          {pagedItems.map((company) => {
            const statusInfo = STATUS_LABEL[company.verificationStatus];
            return (
              <Card key={company.id} padding="md" className="flex items-center justify-between gap-4">
                <div className="min-w-0">
                  <p className="truncate font-medium text-text-strong">{company.name}</p>
                  <p className="text-sm text-text-muted">MST: {company.taxCode ?? "—"}</p>
                </div>
                <div className="flex shrink-0 items-center gap-3">
                  <Badge tone={statusInfo.tone}>{statusInfo.label}</Badge>
                  <Button as="a" href={`/admin/companies/${company.id}`} variant="secondary" size="sm">
                    Xem chi tiết
                  </Button>
                </div>
              </Card>
            );
          })}
          <Pagination
            page={page}
            pageCount={pageCount}
            onChange={(nextPage) => {
              void goToPage(nextPage).then(() => window.scrollTo({ top: 0, behavior: "smooth" }));
            }}
            label="Phân trang danh sách công ty"
            className="mt-2"
          />
        </div>
      )}
    </div>
  );
}
