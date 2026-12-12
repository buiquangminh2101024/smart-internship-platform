import type { Metadata } from "next";
import { InfoPageShell } from "@/components/marketing/InfoPageShell";
import { Card } from "@/components/ui/Card";

export const metadata: Metadata = {
  title: "Điều khoản sử dụng — InternHub",
  description: "Quy định về quyền, nghĩa vụ và trách nhiệm khi sử dụng nền tảng InternHub.",
};

const CLAUSES = [
  {
    title: "1. Phạm vi áp dụng",
    body: "Bằng việc đăng ký tài khoản hoặc truy cập InternHub, bạn đồng ý tuân thủ các điều khoản sử dụng này. Nền tảng cung cấp công cụ kết nối giữa sinh viên tìm kiếm cơ hội thực tập và doanh nghiệp có nhu cầu tuyển dụng hợp pháp tại Việt Nam.",
  },
  {
    title: "2. Tài khoản và thông tin cung cấp",
    body: "Người dùng chịu trách nhiệm bảo mật thông tin đăng nhập và đảm bảo tính trung thực của hồ sơ cá nhân (đối với ứng viên) hoặc thông tin pháp nhân, mã số thuế, nội dung tin tuyển dụng (đối với doanh nghiệp). Nghiêm cấm mạo danh cá nhân hoặc tổ chức khác.",
  },
  {
    title: "3. Nội dung bị nghiêm cấm",
    body: "Không đăng tải tin tuyển dụng giả mạo, thu phí ứng viên trái quy định, mô hình đa cấp bất hợp pháp, nội dung phân biệt đối xử hoặc xâm phạm quyền sở hữu trí tuệ. Ban quản trị có quyền gỡ bỏ tin vi phạm và tạm khóa tài khoản liên quan.",
  },
  {
    title: "4. Gói dịch vụ và thanh toán",
    body: "Doanh nghiệp mua gói dịch vụ hoặc lượt tăng hiển thị trên InternHub được áp dụng đúng hạn mức và thời hạn công bố tại thời điểm thanh toán. Mọi khiếu nại liên quan đến giao dịch sẽ được tiếp nhận và đối soát qua kênh hỗ trợ chính thức.",
  },
];

export default function TermsPage() {
  return (
    <InfoPageShell
      eyebrow="Pháp lý"
      title="Điều khoản sử dụng"
      subtitle="Cập nhật lần cuối: 2026. Quy định chung dành cho ứng viên, nhà tuyển dụng và khách truy cập InternHub."
    >
      {CLAUSES.map((clause) => (
        <Card key={clause.title} padding="lg" className="grid gap-2">
          <h2 className="text-lg font-bold text-text-strong">{clause.title}</h2>
          <p className="text-sm leading-relaxed text-text-body">{clause.body}</p>
        </Card>
      ))}
    </InfoPageShell>
  );
}
