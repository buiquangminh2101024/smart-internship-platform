import type { Metadata } from "next";
import { InfoPageShell } from "@/components/marketing/InfoPageShell";
import { Button } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";

export const metadata: Metadata = {
  title: "Xác thực doanh nghiệp — InternHub",
  description: "Quy trình xác thực doanh nghiệp trên InternHub giúp bảo vệ sinh viên và nâng cao uy tín nhà tuyển dụng.",
};

const STEPS = [
  {
    step: "Bước 1",
    title: "Đăng ký tài khoản Nhà tuyển dụng & tạo hồ sơ công ty",
    description: "Điền tên doanh nghiệp, mã số thuế (MST), lĩnh vực hoạt động, địa chỉ văn phòng và website chính thức.",
  },
  {
    step: "Bước 2",
    title: "Nộp thông tin xác minh",
    description: "Cung cấp giấy phép đăng ký kinh doanh hoặc thông tin đối chiếu hợp lệ để đội ngũ quản trị kiểm tra tính xác thực.",
  },
  {
    step: "Bước 3",
    title: "Kiểm duyệt trong vòng 24 giờ làm việc",
    description: "Quản trị viên đối chiếu MST và hồ sơ doanh nghiệp. Khi được duyệt, công ty nhận huy hiệu Đã xác thực và có thể đăng tin ngay.",
  },
];

export default function EmployerVerificationPage() {
  return (
    <InfoPageShell
      eyebrow="Doanh nghiệp"
      title="Quy trình xác thực doanh nghiệp"
      subtitle="Mọi công ty tuyển dụng trên InternHub đều được xác minh thông tin pháp lý trước khi hiển thị tin tuyển dụng tới sinh viên."
      role="employer"
    >
      <div className="grid gap-4 md:grid-cols-3">
        {STEPS.map((item) => (
          <Card key={item.step} padding="lg" className="grid content-start gap-2">
            <span className="text-xs font-bold tracking-wider text-brand-600 uppercase">{item.step}</span>
            <h2 className="text-base font-bold text-text-strong">{item.title}</h2>
            <p className="text-sm leading-relaxed text-text-body">{item.description}</p>
          </Card>
        ))}
      </div>

      <Card padding="lg" className="grid gap-3">
        <h2 className="text-lg font-bold text-text-strong">Quyền lợi khi doanh nghiệp được xác thực</h2>
        <ul className="grid gap-2 text-sm leading-relaxed text-text-body">
          <li>• Hiển thị huy hiệu xác thực trên trang công ty và mọi tin tuyển dụng, tăng tỷ lệ sinh viên ứng tuyển.</li>
          <li>• Kích hoạt quyền đăng tin, tìm kiếm ứng viên chủ động, gửi lời mời và đặt lịch phỏng vấn tập trung.</li>
          <li>• Được bảo vệ khỏi tài khoản giả mạo thương hiệu doanh nghiệp.</li>
        </ul>
      </Card>

      <div className="flex flex-wrap gap-3">
        <Button as="a" href="/employer/profile" variant="primary">
          Đi tới hồ sơ công ty
        </Button>
        <Button as="a" href="/register" variant="secondary">
          Đăng ký tài khoản doanh nghiệp
        </Button>
      </div>
    </InfoPageShell>
  );
}
