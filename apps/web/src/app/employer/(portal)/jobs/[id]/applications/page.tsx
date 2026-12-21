import { redirect } from "next/navigation";

/**
 * Trang hồ sơ theo tin đã gộp vào trang "Ứng viên" (employer-application-pages mục 3.1):
 * giữ đường dẫn cũ (thông báo, dấu trang) và chuyển sang danh sách đã lọc tin, xếp phù hợp nhất.
 * Id lạ hoặc của công ty khác: trang "Ứng viên" tự bỏ bộ lọc khi API trả 404.
 */
export default async function EmployerJobApplicationsRedirect({ params }: PageProps<"/employer/jobs/[id]/applications">) {
  const { id } = await params;
  redirect(`/employer/applications?job=${encodeURIComponent(id)}&sort=match`);
}
