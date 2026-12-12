import type { Metadata } from "next";
import Image from "next/image";
import { InfoPageShell } from "@/components/marketing/InfoPageShell";
import { Button } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";

export const metadata: Metadata = {
  title: "Về chúng tôi — InternHub",
  description: "Tìm hiểu sứ mệnh của InternHub trong việc kết nối sinh viên thực tập và doanh nghiệp đã xác thực tại Việt Nam.",
};

export default function AboutPage() {
  return (
    <InfoPageShell
      eyebrow="InternHub"
      title="Về chúng tôi"
      subtitle="InternHub là nền tảng tuyển dụng chuyên biệt cho thực tập sinh tại Việt Nam, tập trung vào tính minh bạch và độ phù hợp giữa sinh viên với doanh nghiệp."
    >
      <div className="overflow-hidden rounded-2xl border border-border-subtle bg-white">
        <Image
          src="/images/about-team.webp"
          alt="Đội ngũ trẻ và thực tập sinh làm việc nhóm tại văn phòng InternHub"
          width={1200}
          height={675}
          className="h-auto w-full object-cover max-h-80"
        />
      </div>

      <Card padding="lg" className="grid gap-3">
        <h2 className="text-lg font-bold text-text-strong">Sứ mệnh của InternHub</h2>
        <p className="text-sm leading-relaxed text-text-body">
          Kỳ thực tập đầu tiên là bước đệm quan trọng để sinh viên tiếp cận môi trường làm việc thực tế. InternHub xây dựng
          một không gian tuyển dụng an toàn, nơi mọi doanh nghiệp đều được xác thực thông tin pháp lý và mọi tin tuyển dụng
          đều trải qua kiểm duyệt rõ ràng.
        </p>
      </Card>

      <div className="grid gap-4 md:grid-cols-3">
        <Card padding="lg" className="grid content-start gap-2">
          <h3 className="text-base font-bold text-text-strong">Doanh nghiệp xác thực</h3>
          <p className="text-sm leading-relaxed text-text-muted">
            Hạn chế tối đa tin ảo, tin mập mờ quyền lợi bằng quy trình xác minh mã số thuế và hồ sơ công ty.
          </p>
        </Card>
        <Card padding="lg" className="grid content-start gap-2">
          <h3 className="text-base font-bold text-text-strong">Gợi ý phù hợp thông minh</h3>
          <p className="text-sm leading-relaxed text-text-muted">
            Đối chiếu kỹ năng, chuyên ngành và hồ sơ thực tế để giúp sinh viên tìm đúng cơ hội và nhà tuyển dụng lọc hồ sơ nhanh.
          </p>
        </Card>
        <Card padding="lg" className="grid content-start gap-2">
          <h3 className="text-base font-bold text-text-strong">Trao đổi tập trung</h3>
          <p className="text-sm leading-relaxed text-text-muted">
            Theo dõi trạng thái đơn, nhắn tin trực tiếp và đặt lịch phỏng vấn ngay trên một nền tảng thống nhất.
          </p>
        </Card>
      </div>

      <div className="flex flex-wrap gap-3">
        <Button as="a" href="/jobs" variant="primary">
          Khám phá việc làm
        </Button>
        <Button as="a" href="/support" variant="secondary">
          Liên hệ với chúng tôi
        </Button>
      </div>
    </InfoPageShell>
  );
}
