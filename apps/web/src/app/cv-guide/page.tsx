import type { Metadata } from "next";
import Image from "next/image";
import { InfoPageShell } from "@/components/marketing/InfoPageShell";
import { Button } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";

export const metadata: Metadata = {
  title: "Cẩm nang viết CV thực tập — InternHub",
  description: "Hướng dẫn trình bày CV thực tập sinh rõ ràng, làm nổi bật dự án và kỹ năng để vượt qua vòng lọc hồ sơ.",
};

const SECTIONS = [
  {
    title: "1. Độ dài và bố cục chuẩn 1 trang",
    points: [
      "Sinh viên thực tập nên gói gọn CV trong 1 trang A4, ưu tiên font chữ dễ đọc và khoảng trắng hợp lý.",
      "Đặt thông tin liên hệ (email chuyên nghiệp, số điện thoại, GitHub/Portfolio) ở phần đầu.",
      "Sắp xếp theo thứ tự: Mục tiêu ngắn gọn → Học vấn → Kỹ năng → Dự án / Kinh nghiệm → Chứng chỉ & Hoạt động.",
    ],
  },
  {
    title: "2. Làm nổi bật dự án học tập và cá nhân",
    points: [
      "Nếu chưa có kinh nghiệm đi làm, hãy mô tả 2–3 đồ án môn học hoặc dự án cá nhân tiêu biểu.",
      "Nêu rõ vai trò của bạn, công nghệ/công cụ sử dụng và kết quả cụ thể thay vì chỉ liệt kê tên đề tài.",
      "Đính kèm liên kết mã nguồn hoặc bản demo nếu có để nhà tuyển dụng kiểm chứng nhanh.",
    ],
  },
  {
    title: "3. Trình bày kỹ năng trung thực và đúng trọng tâm",
    points: [
      "Chia nhóm kỹ năng rõ ràng (Ngôn ngữ lập trình, Framework, Công cụ, Ngoại ngữ) và khớp với tin tuyển dụng.",
      "Tránh tự chấm điểm dạng thanh phần trăm mơ hồ; thay vào đó hãy thể hiện qua sản phẩm hoặc mức độ thành thạo thực tế.",
      "Kiểm tra kỹ chính tả và xuất CV dưới định dạng PDF trước khi nộp.",
    ],
  },
];

export default function CvGuidePage() {
  return (
    <InfoPageShell
      eyebrow="Sinh viên"
      title="Cẩm nang viết CV thực tập"
      subtitle="Những nguyên tắc thực tế giúp hồ sơ của bạn nổi bật với nhà tuyển dụng ngay cả khi chưa có nhiều kinh nghiệm đi làm."
    >
      <div className="overflow-hidden rounded-2xl border border-border-subtle bg-white">
        <Image
          src="/images/cv-guide.webp"
          alt="Minh họa bàn làm việc với mẫu CV thực tập 1 trang gọn gàng"
          width={1200}
          height={675}
          className="h-auto w-full object-cover max-h-72"
        />
      </div>

      {SECTIONS.map((section) => (
        <Card key={section.title} padding="lg" className="grid gap-3">
          <h2 className="text-lg font-bold text-text-strong">{section.title}</h2>
          <ul className="grid gap-2 text-sm leading-relaxed text-text-body">
            {section.points.map((point) => (
              <li key={point} className="flex gap-2">
                <span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-brand-600" aria-hidden />
                <span>{point}</span>
              </li>
            ))}
          </ul>
        </Card>
      ))}

      <Card padding="lg" className="flex flex-wrap items-center justify-between gap-4 bg-white">
        <div className="grid gap-1">
          <h2 className="text-base font-bold text-text-strong">Sẵn sàng tạo CV chuyên nghiệp?</h2>
          <p className="text-sm text-text-muted">Sử dụng trình tạo CV trực tuyến hoặc tải lên PDF để AI trích xuất hồ sơ tự động.</p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button as="a" href="/cv" variant="primary" size="sm">
            Tạo CV ngay
          </Button>
          <Button as="a" href="/jobs" variant="secondary" size="sm">
            Tìm việc thực tập
          </Button>
        </div>
      </Card>
    </InfoPageShell>
  );
}
