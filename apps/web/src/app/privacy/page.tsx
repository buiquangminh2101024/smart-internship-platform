import type { Metadata } from "next";
import { InfoPageShell } from "@/components/marketing/InfoPageShell";
import { Card } from "@/components/ui/Card";

export const metadata: Metadata = {
  title: "Chính sách dữ liệu cá nhân — InternHub",
  description: "Cách InternHub thu thập, sử dụng, lưu trữ và bảo vệ dữ liệu cá nhân của ứng viên và nhà tuyển dụng.",
};

const SECTIONS = [
  {
    title: "1. Dữ liệu chúng tôi thu thập",
    body: "InternHub thu thập thông tin bạn chủ động cung cấp khi tạo tài khoản và hồ sơ: họ tên, email, thông tin học vấn, kỹ năng, CV đính kèm (đối với sinh viên) và thông tin doanh nghiệp, người đại diện tuyển dụng (đối với nhà tuyển dụng).",
  },
  {
    title: "2. Mục đích xử lý dữ liệu",
    body: "Dữ liệu được sử dụng để vận hành tính năng tìm việc, nộp hồ sơ, gợi ý mức độ phù hợp, trao đổi tin nhắn, đặt lịch phỏng vấn và gửi thông báo liên quan đến quá trình tuyển dụng.",
  },
  {
    title: "3. Chia sẻ và bảo mật thông tin",
    body: "Hồ sơ ứng tuyển và CV của sinh viên chỉ được chia sẻ với doanh nghiệp mà sinh viên chủ động ứng tuyển hoặc chấp nhận lời mời. Chúng tôi áp dụng các biện pháp kiểm soát truy cập, mã hóa phiên làm việc và không bán dữ liệu cá nhân cho bên thứ ba.",
  },
  {
    title: "4. Quyền của chủ thể dữ liệu",
    body: "Bạn có quyền xem, chỉnh sửa, cập nhật hồ sơ cá nhân, hủy đơn ứng tuyển chờ duyệt hoặc gửi yêu cầu hỗ trợ về dữ liệu cá nhân qua trang Liên hệ hỗ trợ bất cứ lúc nào.",
  },
];

export default function PrivacyPage() {
  return (
    <InfoPageShell
      eyebrow="Pháp lý"
      title="Chính sách bảo vệ dữ liệu cá nhân"
      subtitle="InternHub cam kết tôn trọng và bảo vệ dữ liệu cá nhân của người dùng theo quy định pháp luật hiện hành."
    >
      {SECTIONS.map((section) => (
        <Card key={section.title} padding="lg" className="grid gap-2">
          <h2 className="text-lg font-bold text-text-strong">{section.title}</h2>
          <p className="text-sm leading-relaxed text-text-body">{section.body}</p>
        </Card>
      ))}
    </InfoPageShell>
  );
}
