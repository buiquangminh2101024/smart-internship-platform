import type { Metadata } from "next";
import { InfoPageShell } from "@/components/marketing/InfoPageShell";
import { Button } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";

export const metadata: Metadata = {
  title: "Xử lý báo cáo vi phạm — InternHub",
  description: "Quy trình tiếp nhận, xác minh và xử lý các báo cáo tin tuyển dụng hoặc hành vi vi phạm trên InternHub.",
};

const PROCESS = [
  {
    title: "1. Tiếp nhận báo cáo từ người dùng",
    body: "Mỗi trang tin tuyển dụng đều có nút Báo cáo tin để sinh viên phản ánh các dấu hiệu bất thường như: thu phí ứng tuyển, sai sự thật về công việc/phụ cấp, lừa đảo hoặc nội dung không phù hợp.",
  },
  {
    title: "2. Kiểm tra và đối chiếu chứng cứ",
    body: "Quản trị viên xem xét lý do báo cáo, hình ảnh/bằng chứng đính kèm và lịch sử hoạt động của doanh nghiệp đăng tin. Các báo cáo có mức độ nghiêm trọng cao được ưu tiên xử lý sớm.",
  },
  {
    title: "3. Biện pháp xử lý",
    body: "Nếu xác nhận vi phạm, tin tuyển dụng sẽ bị gỡ bỏ ngay lập tức, người dùng đã báo cáo nhận thông báo kết quả xử lý, và tài khoản doanh nghiệp vi phạm có thể bị cảnh cáo hoặc khóa vĩnh viễn.",
  },
];

export default function ReportPolicyPage() {
  return (
    <InfoPageShell
      eyebrow="Pháp lý"
      title="Quy trình xử lý báo cáo vi phạm"
      subtitle="InternHub duy trì môi trường tuyển dụng an toàn thông qua cơ chế báo cáo minh bạch và kiểm duyệt chủ động."
    >
      {PROCESS.map((item) => (
        <Card key={item.title} padding="lg" className="grid gap-2">
          <h2 className="text-lg font-bold text-text-strong">{item.title}</h2>
          <p className="text-sm leading-relaxed text-text-body">{item.body}</p>
        </Card>
      ))}

      <Card padding="lg" className="flex flex-wrap items-center justify-between gap-4 bg-white">
        <div className="grid gap-1">
          <h2 className="text-base font-bold text-text-strong">Cần báo cáo sự cố khẩn cấp hoặc khiếu nại?</h2>
          <p className="text-sm text-text-muted">Gửi thông tin chi tiết tới đội ngũ quản trị viên để được hỗ trợ kiểm tra.</p>
        </div>
        <Button as="a" href="/support" variant="primary" size="sm">
          Gửi yêu cầu hỗ trợ
        </Button>
      </Card>
    </InfoPageShell>
  );
}
