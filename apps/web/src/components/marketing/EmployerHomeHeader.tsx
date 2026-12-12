"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { apiFetch } from "@/lib/api-client";
import { useEmployerAuthStore, useCurrentUser } from "@/stores/auth-store";
import { Button } from "@/components/ui/Button";
import { Icon } from "@/components/ui/Icon";

const NAV_LINKS = [
  { label: "Vì sao chọn InternHub", href: "/employer#vi-sao-chon" },
  { label: "Cách hoạt động", href: "/employer#cach-hoat-dong" },
  { label: "Dành cho sinh viên", href: "/" },
];

// Đích redirect sau đăng nhập Employer tạm thời chính là "/employer" (chưa có
// portal thật tới Phase 4/5) nên header cũng cần đổi theo trạng thái đăng
// nhập, cùng nguyên tắc "chỉ đổi navbar" đã áp dụng ở CandidateHomeHeader.
export function EmployerHomeHeader() {
  const router = useRouter();
  const user = useCurrentUser("employer");
  const hasHydrated = useEmployerAuthStore((s) => s.hasHydrated);

  async function handleLogout() {
    const refreshToken = useEmployerAuthStore.getState().refreshToken ?? undefined;
    try {
      await apiFetch("employer", "/auth/logout", { method: "POST", body: JSON.stringify({ refreshToken }) });
    } catch {
      // Ưu tiên clear phía client ngay cả khi API logout thất bại.
    } finally {
      useEmployerAuthStore.getState().clear();
      router.refresh();
    }
  }

  return (
    <header data-role="employer" className="sticky top-0 z-30 border-b border-border-subtle bg-white/90 backdrop-blur-xl">
      <div className="mx-auto flex h-16 max-w-7xl items-center gap-4 px-4 sm:gap-8 sm:px-6">
        <Link href="/employer" className="flex shrink-0 items-center gap-2.5">
          <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-brand-500 text-white shadow-xs">
            <Icon name="layers" size={18} />
          </span>
          <span className="text-[18px] font-extrabold tracking-tight text-text-strong">
            Intern<span className="text-brand-500">Hub</span>
          </span>
          <span className="hidden rounded-full bg-brand-50 px-2.5 py-0.5 text-[11px] font-bold text-brand-700 md:inline">
            Doanh nghiệp
          </span>
        </Link>
        <nav className="hidden flex-1 gap-1 xl:flex" aria-label="Điều hướng doanh nghiệp">
          {NAV_LINKS.map((link) => (
            <Link
              key={link.label}
              href={link.href}
              className="rounded-lg px-3.5 py-2 text-[15px] font-medium text-text-body transition-colors hover:bg-surface-hover hover:text-brand-600"
            >
              {link.label}
            </Link>
          ))}
        </nav>
        {!hasHydrated ? (
          <div className="ml-auto h-9 w-10 sm:w-[260px]" aria-hidden />
        ) : user ? (
          <div className="ml-auto flex items-center gap-3">
            {/* Màn hình hẹp chỉ hiện icon; nhãn vẫn còn cho trình đọc màn hình (sr-only).
                Email chỉ hiện khi menu đang ẩn (lg): từ xl, email dài đẩy menu xuống nhiều dòng. */}
            <Button as="a" href="/employer/jobs" variant="ghost" size="sm" icon="briefcase">
              <span className="sr-only sm:not-sr-only">Tin tuyển dụng</span>
            </Button>
            <Button as="a" href="/employer/profile" variant="ghost" size="sm" icon="user-round">
              <span className="sr-only lg:not-sr-only lg:max-w-60 lg:truncate xl:sr-only">{user.email}</span>
            </Button>
            <Button variant="ghost" size="sm" onClick={handleLogout}>
              Đăng xuất
            </Button>
          </div>
        ) : (
          <div className="ml-auto flex items-center gap-2">
            <Button as="a" href="/login?role=EMPLOYER" variant="ghost">
              <span>
                Đăng nhập<span className="hidden md:inline"> nhà tuyển dụng</span>
              </span>
            </Button>
            <Button as="a" href="/register?role=EMPLOYER">
              <span>
                Đăng tin<span className="hidden md:inline"> miễn phí</span>
              </span>
            </Button>
          </div>
        )}
      </div>
    </header>
  );
}
