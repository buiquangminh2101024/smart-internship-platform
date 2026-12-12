import type { ReactNode } from "react";
import { CandidateHomeHeader } from "./CandidateHomeHeader";
import { SiteFooter } from "./SiteFooter";

interface InfoPageShellProps {
  eyebrow?: string;
  title: string;
  subtitle: string;
  role?: "candidate" | "employer";
  children: ReactNode;
}

/**
 * Khung trang thông tin công khai dùng chung cho các trang hướng dẫn, giới thiệu
 * và pháp lý liên kết từ footer.
 */
export function InfoPageShell({ eyebrow, title, subtitle, role, children }: InfoPageShellProps) {
  return (
    <div data-role={role} className="flex min-h-screen flex-col bg-surface-page">
      <CandidateHomeHeader />

      <main className="mx-auto w-full max-w-4xl flex-1 px-4 py-12 sm:px-6">
        <header className="mb-8 border-b border-border-subtle pb-6">
          {eyebrow ? (
            <p className="mb-2 text-xs font-bold tracking-wider text-brand-600 uppercase">{eyebrow}</p>
          ) : null}
          <h1 className="text-3xl font-extrabold tracking-tight text-text-strong sm:text-4xl">{title}</h1>
          <p className="mt-3 max-w-2xl text-base leading-relaxed text-text-muted">{subtitle}</p>
        </header>

        <div className="grid gap-6">{children}</div>
      </main>

      <SiteFooter />
    </div>
  );
}
