import type { Metadata } from "next";
import { InfoPageShell } from "@/components/marketing/InfoPageShell";
import { Button } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";

export const metadata: Metadata = {
  title: "Tuyển dụng tại InternHub — InternHub",
  description: "Cơ hội gia nhập đội ngũ phát triển nền tảng tuyển dụng thực tập sinh InternHub.",
};

const OPEN_AREAS = [
  {
    team: "Kỹ thuật sản phẩm (Engineering)",
    location: "Hà Nội / TP. Hồ Chí Minh",
    description: "Phát triển hệ thống web, API hiệu năng cao và tính năng gợi ý việc làm cho hàng nghìn sinh viên và doanh nghiệp.",
  },
  {
    team: "Kiểm duyệt & Vận hành (Trust & Operations)",
    location: "Hà Nội / TP. Hồ Chí Minh",
    description: "Xác thực hồ sơ doanh nghiệp, kiểm duyệt tin tuyển dụng và hỗ trợ kịp thời cho sinh viên khi gặp sự cố.",
  },
  {
    team: "Hợp tác Đại học & Doanh nghiệp",
    location: "Hà Nội / TP. Hồ Chí Minh",
    description: "Kết nối mạng lưới phòng hướng nghiệp các trường đại học và cộng đồng doanh nghiệp tuyển thực tập sinh.",
  },
];

export default function CareersPage() {
  return (
    <InfoPageShell
      eyebrow="InternHub"
      title="Tuyển dụng tại InternHub"
      subtitle="Cùng chúng tôi xây dựng hệ sinh thái thực tập minh bạch, công bằng và hiệu quả cho thế hệ nhân lực trẻ Việt Nam."
    >
      <div className="grid gap-4">
        {OPEN_AREAS.map((area) => (
          <Card key={area.team} padding="lg" className="flex flex-wrap items-center justify-between gap-4">
            <div className="grid max-w-2xl gap-1">
              <span className="text-xs font-semibold text-brand-600">{area.location}</span>
              <h2 className="text-lg font-bold text-text-strong">{area.team}</h2>
              <p className="text-sm leading-relaxed text-text-body">{area.description}</p>
            </div>
            <Button as="a" href="/support" variant="secondary" size="sm">
              Ứng tuyển / Liên hệ
            </Button>
          </Card>
        ))}
      </div>

      <Card padding="lg" className="grid gap-2 bg-white">
        <h2 className="text-base font-bold text-text-strong">Cách thức gửi hồ sơ</h2>
        <p className="text-sm leading-relaxed text-text-muted">
          Gửi CV và giới thiệu ngắn về vị trí bạn quan tâm thông qua trang{" "}
          <a href="/support" className="font-medium text-brand-700 underline-offset-2 hover:underline">
            Liên hệ hỗ trợ
          </a>
          . Đội ngũ nhân sự sẽ phản hồi qua email của bạn trong thời gian sớm nhất.
        </p>
      </Card>
    </InfoPageShell>
  );
}
