import type { Metadata } from "next";
import Image from "next/image";
import { InfoPageShell } from "@/components/marketing/InfoPageShell";
import { Button } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";

export const metadata: Metadata = {
  title: "Cẩm nang thực tập — InternHub",
  description: "Tổng hợp kinh nghiệm chuẩn bị CV, ứng tuyển, phỏng vấn và lưu ý an toàn dành cho sinh viên thực tập.",
};

const GUIDES = [
  {
    step: "01 · Chuẩn bị hồ sơ",
    title: "Viết CV & hoàn thiện hồ sơ năng lực",
    description:
      "Trình bày gọn gàng trong 1 trang, làm nổi bật đồ án môn học, dự án cá nhân và bộ kỹ năng cốt lõi phù hợp với vị trí thực tập.",
    ctaLabel: "Xem Cẩm nang viết CV",
    ctaHref: "/cv-guide",
  },
  {
    step: "02 · Tìm việc & Ứng tuyển",
    title: "Chọn tin phù hợp thay vì rải đơn hàng loạt",
    description:
      "Đọc kỹ mô tả công việc, kiểm tra huy hiệu doanh nghiệp đã xác thực và viết lời giới thiệu ngắn gọn nêu rõ lý do bạn phù hợp.",
    ctaLabel: "Tìm việc thực tập",
    ctaHref: "/jobs",
  },
  {
    step: "03 · Phỏng vấn thực tập",
    title: "Chuẩn bị câu hỏi kỹ thuật & tình huống",
    description:
      "Ôn lại kiến thức nền tảng, chuẩn bị phần trình bày về một dự án bạn tâm đắc nhất và đặt 2–3 câu hỏi cho mentor về lộ trình thực tập.",
    ctaLabel: "Xem công ty đã xác thực",
    ctaHref: "/companies",
  },
  {
    step: "04 · An toàn ứng tuyển",
    title: "Nhận diện dấu hiệu tuyển dụng không minh bạch",
    description:
      "Không đóng bất kỳ khoản phí giữ chỗ, phí đồng phục hay đặt cọc nào. Nếu phát hiện tin có dấu hiệu bất thường, hãy báo cáo ngay.",
    ctaLabel: "Quy trình báo cáo vi phạm",
    ctaHref: "/report-policy",
  },
];

export default function GuidesPage() {
  return (
    <InfoPageShell
      eyebrow="Cẩm nang sinh viên"
      title="Cẩm nang thực tập toàn diện"
      subtitle="Hướng dẫn từng bước từ lúc chuẩn bị hồ sơ, ứng tuyển, tham gia phỏng vấn đến khi bắt đầu kỳ thực tập đầu tiên."
    >
      <div className="overflow-hidden rounded-2xl border border-border-subtle bg-white">
        <Image
          src="/images/hero-candidate.webp"
          alt="Sinh viên thực tập hợp tác và trao đổi trong môi trường doanh nghiệp"
          width={1152}
          height={864}
          className="h-auto w-full object-cover max-h-72"
        />
      </div>

      <div className="grid gap-4 md:grid-cols-2">
        {GUIDES.map((guide) => (
          <Card key={guide.title} padding="lg" className="flex flex-col justify-between gap-4">
            <div className="grid gap-2">
              <span className="font-mono text-xs font-bold text-brand-600">{guide.step}</span>
              <h2 className="text-lg font-bold text-text-strong">{guide.title}</h2>
              <p className="text-sm leading-relaxed text-text-body">{guide.description}</p>
            </div>
            <div>
              <Button as="a" href={guide.ctaHref} variant="secondary" size="sm" iconAfter="arrow-right">
                {guide.ctaLabel}
              </Button>
            </div>
          </Card>
        ))}
      </div>

      <Card padding="lg" className="flex flex-wrap items-center justify-between gap-4 bg-white">
        <div className="grid gap-1">
          <h2 className="text-base font-bold text-text-strong">Bắt đầu ngay hôm nay</h2>
          <p className="text-sm text-text-muted">Tạo CV chuẩn chỉnh trên InternHub và khám phá hàng trăm vị trí thực tập đang mở.</p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button as="a" href="/cv" variant="primary" size="sm">
            Tạo CV trực tuyến
          </Button>
          <Button as="a" href="/jobs" variant="secondary" size="sm">
            Khám phá việc làm
          </Button>
        </div>
      </Card>
    </InfoPageShell>
  );
}
