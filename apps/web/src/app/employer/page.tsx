import type { Metadata } from "next";
import Image from "next/image";
import { EmployerHomeHeader } from "@/components/marketing/EmployerHomeHeader";
import { SiteFooter } from "@/components/marketing/SiteFooter";
import { Button } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { Icon } from "@/components/ui/Icon";
import { StatCard } from "@/components/ui/StatCard";

export const metadata: Metadata = {
  title: "InternHub cho Doanh nghiệp — Tuyển thực tập sinh",
  description: "Đăng tin tuyển dụng thực tập sinh, tiếp cận ứng viên đã xác thực trên InternHub.",
};

const VALUE_PROPS = [
  {
    icon: "badge-check",
    title: "Ứng viên đã xác thực",
    body: "Sinh viên tạo hồ sơ đầy đủ trước khi ứng tuyển, không còn hồ sơ ảo hay thông tin thiếu.",
  },
  {
    icon: "shield-check",
    title: "Quy trình duyệt rõ ràng",
    body: "Mỗi tin tuyển dụng đi qua kiểm duyệt minh bạch, có lịch sử xử lý và lý do khi từ chối.",
  },
  {
    icon: "message-circle",
    title: "Nhắn tin trực tiếp",
    body: "Trao đổi với ứng viên ngay trên nền tảng, không cần chuyển sang email hay Zalo.",
  },
];

const LIFECYCLE_STEPS = [
  ["Đăng tin", "Soạn tin tuyển dụng và gửi duyệt chỉ trong vài phút."],
  ["Kiểm duyệt", "Admin kiểm tra nội dung, thường trong 8 giờ."],
  ["Nhận hồ sơ", "Ứng viên phù hợp chủ động ứng tuyển vào tin của bạn."],
  ["Tuyển chọn", "Xem CV, trao đổi và chốt kết quả ngay trên nền tảng."],
];

export default function EmployerHomePage() {
  return (
    <div data-role="employer" className="flex min-h-screen flex-col">
      <EmployerHomeHeader />

      {/* Light Editorial Hero */}
      <section className="relative overflow-hidden border-b border-border-subtle bg-white px-6 py-16 lg:py-24">
        <div className="dot-pattern pointer-events-none absolute inset-0 opacity-45" />
        <div className="pointer-events-none absolute -top-40 right-0 h-[520px] w-[520px] rounded-full bg-brand-50/90 blur-3xl" />

        <div className="relative mx-auto grid max-w-7xl items-center gap-12 lg:grid-cols-12">
          <div className="grid gap-6 lg:col-span-7">
            <span className="animate-fade-up inline-flex w-fit items-center gap-2 rounded-full border border-brand-200 bg-brand-50 px-3.5 py-1.5 text-xs font-semibold text-brand-700">
              <Icon name="building-2" size={14} />
              Dành cho nhà tuyển dụng
            </span>

            <h1 className="animate-fade-up max-w-2xl text-4xl font-extrabold tracking-tight text-text-strong sm:text-5xl sm:leading-[1.15]">
              Tuyển thực tập sinh <span className="text-brand-500">chất lượng</span>, quản lý hồ sơ tập trung.
            </h1>

            <p className="animate-fade-up max-w-xl text-base leading-relaxed text-text-muted sm:text-[17px]">
              Xác thực doanh nghiệp một lần, sau đó đăng tin nhanh chóng. Hồ sơ ứng viên, lịch phỏng vấn và tin nhắn
              được đồng bộ về một không gian làm việc duy nhất.
            </p>

            <div className="animate-fade-up flex flex-wrap gap-3 pt-1">
              <Button as="a" href="/register?role=EMPLOYER" icon="building-2">
                Đăng tin tuyển dụng
              </Button>
              <Button as="a" href="#cach-hoat-dong" variant="secondary">
                Xem cách hoạt động
              </Button>
            </div>
          </div>

          {/* Visual + Floating HR Pipeline Preview Card */}
          <div className="relative hidden lg:col-span-5 lg:block">
            <div className="absolute -top-4 -right-4 -z-10 h-full w-full rounded-2xl border border-border-subtle bg-surface-page" />
            <div className="grid gap-4 rounded-2xl border border-border-default bg-white p-5 shadow-[0_20px_48px_-12px_rgba(13,17,23,0.12)]">
              <div className="relative aspect-[16/10] w-full overflow-hidden rounded-xl border border-border-subtle bg-surface-page">
                <Image
                  src="/images/hero-employer.webp"
                  alt="Nhà tuyển dụng và mentor hướng dẫn thực tập sinh tại doanh nghiệp"
                  fill
                  priority
                  sizes="(min-width: 1024px) 460px, 100vw"
                  className="object-cover"
                />
              </div>
              <div className="flex items-center justify-between">
                <div>
                  <span className="text-xs font-bold tracking-wider text-brand-600 uppercase">Bảng tuyển dụng trực tiếp</span>
                  <h3 className="mt-0.5 text-base font-bold text-text-strong">Thực tập sinh Frontend</h3>
                </div>
                <span className="rounded-full bg-emerald-50 px-2.5 py-1 text-xs font-semibold text-emerald-700">
                  Đang hiển thị
                </span>
              </div>

              <div className="grid grid-cols-4 gap-2 rounded-xl border border-border-subtle bg-surface-page p-4 text-center">
                <div>
                  <span className="font-mono text-xl font-extrabold text-text-strong">82</span>
                  <span className="mt-0.5 block text-[11px] text-text-muted">Đã nộp</span>
                </div>
                <div>
                  <span className="font-mono text-xl font-extrabold text-brand-600">41</span>
                  <span className="mt-0.5 block text-[11px] text-text-muted">Đã xem</span>
                </div>
                <div>
                  <span className="font-mono text-xl font-extrabold text-amber-600">12</span>
                  <span className="mt-0.5 block text-[11px] text-text-muted">Phỏng vấn</span>
                </div>
                <div>
                  <span className="font-mono text-xl font-extrabold text-emerald-600">04</span>
                  <span className="mt-0.5 block text-[11px] text-text-muted">Nhận Offer</span>
                </div>
              </div>

              <div className="flex items-center justify-between rounded-xl border border-brand-100 bg-brand-50/70 p-3.5 text-xs">
                <span className="font-semibold text-brand-700">Đặt lịch phỏng vấn hàng loạt &amp; nhắn tin trực tiếp</span>
                <Icon name="arrow-right" size={15} className="text-brand-600" />
              </div>
            </div>
          </div>
        </div>
      </section>

      <section id="vi-sao-chon" className="mx-auto grid w-full max-w-7xl scroll-mt-20 gap-6 px-6 py-16">
        <div className="grid max-w-xl gap-2">
          <span className="text-xs font-bold tracking-wider text-brand-600 uppercase">Lợi ích nổi bật</span>
          <h2 className="text-2xl font-extrabold tracking-tight text-text-strong sm:text-3xl">
            Vì sao doanh nghiệp chọn InternHub
          </h2>
        </div>
        <div className="grid gap-5 md:grid-cols-3">
          {VALUE_PROPS.map((v) => (
            <Card key={v.title} padding="lg" interactive className="grid content-start gap-3">
              <span className="flex h-11 w-11 items-center justify-center rounded-xl bg-brand-50 text-brand-600">
                <Icon name={v.icon} size={20} />
              </span>
              <h3 className="text-lg font-bold text-text-strong">{v.title}</h3>
              <p className="text-[15px] leading-relaxed text-text-muted">{v.body}</p>
            </Card>
          ))}
        </div>
      </section>

      <section id="cach-hoat-dong" className="scroll-mt-20 border-y border-border-subtle bg-white">
        <div className="mx-auto grid max-w-7xl gap-8 px-6 py-16">
          <div>
            <span className="text-xs font-bold tracking-wider text-brand-600 uppercase">Quy trình tuyển dụng</span>
            <h2 className="mt-1 text-2xl font-extrabold tracking-tight text-text-strong sm:text-3xl">
              Từ đăng tin tới tuyển chọn, chỉ bốn bước
            </h2>
          </div>
          <div className="grid gap-6 md:grid-cols-4">
            {LIFECYCLE_STEPS.map(([title, desc], i) => (
              <div key={title} className="grid gap-2 border-t-2 border-brand-500 pt-4">
                <span className="font-mono text-sm font-bold text-brand-600">0{i + 1}</span>
                <span className="text-lg font-bold text-text-strong">{title}</span>
                <span className="text-sm leading-relaxed text-text-muted">{desc}</span>
              </div>
            ))}
          </div>
        </div>
      </section>

      <section className="mx-auto grid w-full max-w-7xl gap-4 px-6 py-16 md:grid-cols-3">
        <StatCard icon="badge-check" label="Doanh nghiệp đã xác thực" value="1.240" />
        <StatCard icon="clock" label="Thời gian duyệt tin trung bình" value="8" unit="giờ" />
        <StatCard icon="users" label="Hồ sơ / tin trung bình" value="19" unit="hồ sơ" />
      </section>

      <SiteFooter />
    </div>
  );
}
