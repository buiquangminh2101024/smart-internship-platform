// Chạy: node --import tsx --test tests/unit/job-posts/job-post-owned-page.test.ts (từ apps/server)
// Phân trang bằng số cho danh sách tin của Employer (trang /employer/jobs):
// - query `page` không đi cùng `cursor`;
// - repository bỏ qua đúng số tin, đếm tổng theo cùng bộ lọc, thứ tự hoà theo id;
// - service trả `total`, `hasMore` tính từ tổng; không có `page` thì vẫn đi đường cursor.
// Prisma là bản giả lọc dữ liệu trong bộ nhớ theo đúng các toán tử repository dùng.
import { test } from "node:test";
import assert from "node:assert/strict";
import { employerJobPostListQuerySchema } from "../../../src/modules/job-posts/job-posts.dto";
import { JOB_POST_PAGE_SIZE, JobPostRepository } from "../../../src/modules/job-posts/job-post.repository";
import { JobPostsService } from "../../../src/modules/job-posts/job-posts.service";

interface Row {
  id: string;
  companyId: string;
  status: string;
  title: string;
  createdAt: Date;
}

const BASE = Date.UTC(2026, 11, 1);
// 45 tin của co-1 (đủ 3 trang), tin chẵn PUBLISHED, tin lẻ DRAFT; 5 tin của công ty khác.
// Hai tin cuối cùng createdAt để kiểm thứ tự hoà theo id.
const ROWS: Row[] = [
  ...Array.from({ length: 45 }, (_, index) => ({
    id: `j${String(index).padStart(2, "0")}`,
    companyId: "co-1",
    status: index % 2 === 0 ? "PUBLISHED" : "DRAFT",
    title: index < 3 ? `Java ${index}` : `Frontend ${index}`,
    createdAt: new Date(BASE + Math.min(index, 43) * 60_000),
  })),
  ...Array.from({ length: 5 }, (_, index) => ({
    id: `x${index}`,
    companyId: "co-2",
    status: "PUBLISHED",
    title: `Khác ${index}`,
    createdAt: new Date(BASE + index * 60_000),
  })),
];

type Condition = Record<string, unknown>;

function matches(row: Row, where: Condition): boolean {
  return Object.entries(where).every(([key, condition]) => {
    const value = row[key as keyof Row];
    if (condition !== null && typeof condition === "object") {
      const contains = (condition as { contains?: string }).contains;
      return contains === undefined || String(value).toLowerCase().includes(contains.toLowerCase());
    }
    return value === condition;
  });
}

function fakePrisma(rows: Row[]) {
  const calls: Array<{ orderBy: unknown }> = [];
  const prisma = {
    jobPost: {
      findMany: async ({ where, skip = 0, take, orderBy }: { where: Condition; skip?: number; take: number; orderBy: unknown }) => {
        calls.push({ orderBy });
        return rows
          .filter((row) => matches(row, where))
          .sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime() || b.id.localeCompare(a.id))
          .slice(skip, skip + take);
      },
      count: async ({ where }: { where: Condition }) => rows.filter((row) => matches(row, where)).length,
    },
  };
  return { prisma, calls };
}

function buildRepository() {
  const { prisma, calls } = fakePrisma(ROWS);
  const repository = new JobPostRepository({
    prisma: prisma as unknown as ConstructorParameters<typeof JobPostRepository>[0]["prisma"],
  });
  return { repository, calls };
}

test("dto: page là số nguyên ≥ 1, không đi cùng cursor", () => {
  const parsed = employerJobPostListQuerySchema.safeParse({ page: "2" });
  assert.equal(parsed.success, true);
  assert.equal(parsed.success && parsed.data.page, 2);
  assert.equal(employerJobPostListQuerySchema.safeParse({ page: "0" }).success, false);
  assert.equal(employerJobPostListQuerySchema.safeParse({ page: "1.5" }).success, false);
  assert.equal(employerJobPostListQuerySchema.safeParse({ page: "2", cursor: "j10" }).success, false);
  assert.equal(employerJobPostListQuerySchema.safeParse({ page: "2", status: "DRAFT", q: "java" }).success, true);
});

test("repository: trang 1, 2, 3 nối nhau không lặp / sót, tổng chỉ tính tin của công ty", async () => {
  const { repository, calls } = buildRepository();
  const pages = await Promise.all([1, 2, 3].map((page) => repository.findOwnedByCompanyPage("co-1", {}, page)));
  assert.deepEqual(
    pages.map((page) => page.items.length),
    [JOB_POST_PAGE_SIZE, JOB_POST_PAGE_SIZE, 45 - 2 * JOB_POST_PAGE_SIZE],
  );
  assert.ok(pages.every((page) => page.total === 45));
  const ids = pages.flatMap((page) => page.items.map((item) => item.id));
  assert.equal(new Set(ids).size, 45);
  // Hai tin cùng createdAt (j43, j44): id lớn hơn trước.
  assert.deepEqual(ids.slice(0, 2), ["j44", "j43"]);
  assert.deepEqual(calls[0]?.orderBy, [{ createdAt: "desc" }, { id: "desc" }]);
});

test("repository: tổng đếm theo cùng bộ lọc trạng thái và tìm kiếm", async () => {
  const { repository } = buildRepository();
  const published = await repository.findOwnedByCompanyPage("co-1", { status: "PUBLISHED" }, 2);
  assert.equal(published.total, 23);
  assert.equal(published.items.length, 3);
  assert.ok(published.items.every((item) => item.status === "PUBLISHED"));
  const java = await repository.findOwnedByCompanyPage("co-1", { q: "java" }, 1);
  assert.equal(java.total, 3);
});

test("repository: trang vượt trang cuối trả rỗng nhưng vẫn có tổng", async () => {
  const { repository } = buildRepository();
  const page = await repository.findOwnedByCompanyPage("co-1", {}, 4);
  assert.deepEqual(page.items, []);
  assert.equal(page.total, 45);
});

function buildService(total: number) {
  const calls: string[] = [];
  const jobPostRepository = {
    findOwnedByCompanyPage: async (_companyId: string, _filter: unknown, page: number) => {
      calls.push(`page:${page}`);
      return { items: [], total };
    },
    findOwnedByCompany: async () => {
      calls.push("cursor");
      return { items: [], hasMore: true, nextCursor: "j10" };
    },
  };
  const service = new JobPostsService({
    jobPostRepository,
    employerIdentityCache: { require: async () => ({ employerId: "emp-1", userId: "user-1", companyId: "co-1" }) },
  } as unknown as ConstructorParameters<typeof JobPostsService>[0]);
  return { service, calls };
}

test("service: có page thì trả total và hasMore theo tổng", async () => {
  const { service, calls } = buildService(45);
  const second = await service.listOwn("user-1", { page: 2 });
  assert.equal(second.total, 45);
  assert.equal(second.hasMore, true);
  assert.equal(second.nextCursor, undefined);
  const third = await service.listOwn("user-1", { page: 3 });
  assert.equal(third.hasMore, false);
  assert.deepEqual(calls, ["page:2", "page:3"]);
});

test("service: không có page thì giữ đường cursor cũ, không có total", async () => {
  const { service, calls } = buildService(45);
  const result = await service.listOwn("user-1", {});
  assert.deepEqual(calls, ["cursor"]);
  assert.equal(result.total, undefined);
  assert.equal(result.nextCursor, "j10");
});
