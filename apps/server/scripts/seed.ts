import { PrismaClient } from "@prisma/client";

const prisma = new PrismaClient();

const majors = [
  "Công nghệ thông tin",
  "Kỹ thuật phần mềm",
  "Khoa học máy tính",
  "Quản trị kinh doanh",
  "Marketing",
  "Kế toán",
  "Tài chính - Ngân hàng",
  "Thiết kế đồ họa",
];

// Đúng tên + mã trường như scripts/seed-education-catalog.ts nạp từ dữ liệu Bộ
// GD&ĐT — tên tự đặt khác đi (vd. "Đại học FPT" vs "Trường Đại Học FPT") sẽ tạo
// hai mục APPROVED trùng nhau và pipeline dedupe khớp ngẫu nhiên vào một trong hai.
const universities = [
  { code: "BKA", name: "Đại Học Bách Khoa Hà Nội" },
  { code: "QSB", name: "Trường Đại Học Bách Khoa HCM" },
  { code: "QHI", name: "Trường Đại Học Công Nghệ – Đại Học Quốc Gia Hà Nội" },
  { code: "QST", name: "Trường Đại Học Khoa Học Tự Nhiên TPHCM" },
  { code: "KHA", name: "Đại Học Kinh Tế Quốc Dân" },
  { code: "FPT", name: "Trường Đại Học FPT" },
  { code: "NTH", name: "Trường Đại học Ngoại thương" },
];

const industries = [
  "Công nghệ thông tin",
  "Tài chính - Ngân hàng",
  "Thương mại điện tử",
  "Giáo dục",
  "Marketing & Truyền thông",
  "Sản xuất",
];

const cities = ["Hà Nội", "TP. Hồ Chí Minh", "Đà Nẵng", "Cần Thơ", "Hải Phòng"];

const companyTypes = ["Startup", "Doanh nghiệp vừa và nhỏ", "Tập đoàn", "Công ty nước ngoài", "Agency"];

const skills = [
  "JavaScript",
  "TypeScript",
  "React",
  "Node.js",
  "Python",
  "Java",
  "SQL",
  "Figma",
  "Giao tiếp",
  "Quản lý thời gian",
];

// Phase 5 — Subscription & Payment. Giá VND cụ thể là số mẫu, chủ dự án tự
// điều chỉnh lúc seed thật (xem docs/06-backend/phase-05-subscription-payment/PLAN.md).
const paymentMethods: { displayName: string; processorType: "VNPAY" | "MOMO" | "SEPAY" }[] = [
  { displayName: "VNPay", processorType: "VNPAY" },
  { displayName: "Momo", processorType: "MOMO" },
  { displayName: "SePay", processorType: "SEPAY" },
];

// outreachInvitationDailyQuota / outreachPoolMultiplier: AD-23 mục 4,
// hạn mức/ngày = max(S × C × H / T, C × H) với C = 2, T = 14. DB đã có gói thì
// migration 20261109120000_add_auto_outreach cập nhật, vì upsert dưới đây không ghi đè.
const subscriptionPlans = [
  { name: "Cơ bản", description: "Phù hợp doanh nghiệp mới bắt đầu tuyển dụng", jobPostQuota: 5, durationDays: 30, price: 299000, outreachInvitationDailyQuota: 8, outreachPoolMultiplier: 4, featuredQuota: 0, urgentQuota: 1, refreshQuota: 3 },
  { name: "Tiêu chuẩn", description: "Tuyển dụng thường xuyên, nhiều vị trí", jobPostQuota: 20, durationDays: 30, price: 799000, outreachInvitationDailyQuota: 14, outreachPoolMultiplier: 5, featuredQuota: 2, urgentQuota: 3, refreshQuota: 10 },
  { name: "Doanh nghiệp", description: "Tuyển dụng quy mô lớn, không giới hạn theo tháng", jobPostQuota: 100, durationDays: 90, price: 1999000, outreachInvitationDailyQuota: 86, outreachPoolMultiplier: 6, featuredQuota: 5, urgentQuota: 5, refreshQuota: 20 },
];

// AD-30 đợt 2 — giá lẻ một lượt (Q1). Migration 20261130120000_add_job_promotion_purchases
// đã chèn sẵn 3 dòng này; upsert không ghi đè giá Admin đã sửa.
const jobPromotionProducts = [
  { type: "FEATURED" as const, unitPrice: 50000, durationDays: 7 },
  { type: "URGENT" as const, unitPrice: 20000, durationDays: 7 },
  { type: "REFRESH" as const, unitPrice: 10000, durationDays: null },
];

async function seedCatalog<T>(name: string, values: T[], upsert: (value: T) => Promise<unknown>) {
  for (const value of values) {
    await upsert(value);
  }
  console.log(`Seeded ${values.length} ${name}`);
}

async function main() {
  await seedCatalog("majors", majors, (name) =>
    prisma.major.upsert({ where: { name }, update: {}, create: { name } }),
  );
  await seedCatalog("universities", universities, ({ code, name }) =>
    prisma.university.upsert({ where: { code }, update: {}, create: { code, name } }),
  );
  await seedCatalog("industries", industries, (name) =>
    prisma.industry.upsert({ where: { name }, update: {}, create: { name } }),
  );
  await seedCatalog("cities", cities, (name) =>
    prisma.city.upsert({ where: { name }, update: {}, create: { name } }),
  );
  await seedCatalog("company types", companyTypes, (name) =>
    prisma.companyType.upsert({ where: { name }, update: {}, create: { name } }),
  );
  await seedCatalog("skills", skills, (name) =>
    prisma.skill.upsert({ where: { name }, update: {}, create: { name } }),
  );
  await seedCatalog("payment methods", paymentMethods, (item) =>
    prisma.paymentMethod.upsert({
      where: { displayName: item.displayName },
      update: {},
      create: { displayName: item.displayName, processorType: item.processorType, isAvailable: true },
    }),
  );
  await seedCatalog("subscription plans", subscriptionPlans, (item) =>
    prisma.subscriptionPlan.upsert({ where: { name: item.name }, update: {}, create: item }),
  );
  await seedCatalog("job promotion products", jobPromotionProducts, (item) =>
    prisma.jobPromotionProduct.upsert({ where: { type: item.type }, update: {}, create: item }),
  );
}

main()
  .catch((error) => {
    console.error(error);
    process.exitCode = 1;
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
