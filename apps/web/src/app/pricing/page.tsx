import type { Metadata } from "next";
import { InfoPageShell } from "@/components/marketing/InfoPageShell";
import { Button } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";

export const metadata: Metadata = {
  title: "Giá dịch vụ — InternHub",
  description: "Thông tin gói đăng tin tuyển dụng và lượt tăng hiển thị dành cho doanh nghiệp trên InternHub.",
};

const TIERS = [
  {
    name: "Dùng thử xác thực",
    tag: "Miễn phí",
    description: "Dành cho doanh nghiệp mới hoàn tất xác thực hồ sơ công ty để trải nghiệm quy trình tuyển thực tập sinh.",
    features: [
      "Đăng tin thực tập tiêu chuẩn theo hạn mức dùng thử",
      "Tiếp nhận & quản lý hồ sơ ứng viên tập trung",
      "Nhắn tin trực tiếp và đặt lịch phỏng vấn với ứng viên",
    ],
  },
  {
    name: "Gói đăng tin theo kỳ",
    tag: "Linh hoạt",
    description: "Phù hợp cho doanh nghiệp tuyển thực tập sinh theo đợt hoặc xuyên suốt học kỳ với hạn mức tin đăng lớn.",
    features: [
      "Mở rộng số lượng tin đăng đồng thời trong thời hạn gói",
      "Kèm sẵn lượt tăng hiển thị (Nổi bật, Tuyển gấp, Làm mới)",
      "Chủ động tìm kiếm ứng viên và gửi lời mời ứng tuyển",
    ],
  },
  {
    name: "Lượt tăng hiển thị lẻ",
    tag: "Mua thêm",
    description: "Bổ sung nhanh khi doanh nghiệp cần đẩy tin tuyển dụng gấp hoặc thu hút thêm hồ sơ chất lượng.",
    features: [
      "Tin nổi bật: ghim vị trí ưu tiên trên trang chủ và tìm kiếm",
      "Nhãn Tuyển gấp: làm nổi bật tin cần ứng viên sớm",
      "Làm mới tin: đưa tin quay lại đầu danh sách mới nhất",
    ],
  },
];

export default function PricingPage() {
  return (
    <InfoPageShell
      eyebrow="Doanh nghiệp"
      title="Gói dịch vụ tuyển dụng"
      subtitle="Sinh viên sử dụng InternHub hoàn toàn miễn phí. Doanh nghiệp có thể bắt đầu với hạn mức dùng thử hoặc nâng cấp gói phù hợp."
      role="employer"
    >
      <div className="grid gap-4 md:grid-cols-3">
        {TIERS.map((tier) => (
          <Card key={tier.name} padding="lg" className="flex flex-col justify-between gap-4">
            <div className="grid gap-2">
              <span className="w-fit rounded-full bg-brand-50 px-2.5 py-0.5 text-xs font-semibold text-brand-700">
                {tier.tag}
              </span>
              <h2 className="text-lg font-bold text-text-strong">{tier.name}</h2>
              <p className="text-sm leading-relaxed text-text-muted">{tier.description}</p>
              <ul className="mt-2 grid gap-2 text-sm text-text-body">
                {tier.features.map((feat) => (
                  <li key={feat} className="flex gap-2">
                    <span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-brand-600" aria-hidden />
                    <span>{feat}</span>
                  </li>
                ))}
              </ul>
            </div>
          </Card>
        ))}
      </div>

      <Card padding="lg" className="flex flex-wrap items-center justify-between gap-4 bg-white">
        <div className="grid gap-1">
          <h2 className="text-base font-bold text-text-strong">Xem bảng giá chi tiết theo tài khoản công ty</h2>
          <p className="text-sm text-text-muted">
            Đăng nhập bằng tài khoản Nhà tuyển dụng để xem giá gói hiện hành và thanh toán trực tuyến qua VNPay, MoMo hoặc SePay.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button as="a" href="/employer/subscription" variant="primary" size="sm">
            Xem gói dịch vụ
          </Button>
          <Button as="a" href="/support" variant="secondary" size="sm">
            Tư vấn gói doanh nghiệp
          </Button>
        </div>
      </Card>
    </InfoPageShell>
  );
}
