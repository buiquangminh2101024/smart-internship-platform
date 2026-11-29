// Chạy: node --import tsx --test tests/unit/job-promotions/job-post-featured.test.ts (từ apps/server)
// Hiển thị công khai của tăng hiển thị (AD-30 đợt 1, docs/06-backend/job-promotions/PLAN.md
// bước 1.2, 1.4, 1.7): thứ tự listedAt, bộ lọc tuyển gấp, khối nổi bật, lượt xuất hiện / bấm.
// Prisma là bản giả ghi lại tham số truy vấn — kết quả SQL thật kiểm trên Neon ở bước 1.8.
import { test } from "node:test";
import assert from "node:assert/strict";
import type { Prisma } from "@prisma/client";
import { JobPostRepository, shuffled, type JobPostWithRelations } from "../../../src/modules/job-posts/job-post.repository";
import { JobPostsService } from "../../../src/modules/job-posts/job-posts.service";
import { activeUntil } from "../../../src/modules/job-posts/job-post.mapper";

function fakePrisma(rows: unknown[] = []) {
  const calls = { findMany: [] as Prisma.JobPostFindManyArgs[], count: [] as unknown[] };
  const prisma = {
    jobPost: {
      findMany: async (args: Prisma.JobPostFindManyArgs) => {
        calls.findMany.push(args);
        return rows;
      },
      count: async (args: unknown) => {
        calls.count.push(args);
        return rows.length;
      },
    },
  };
  return { prisma, calls };
}

function andConditions(where: Prisma.JobPostWhereInput | undefined): Prisma.JobPostWhereInput[] {
  const and = where?.AND;
  return Array.isArray(and) ? and : and ? [and] : [];
}

test("tìm kiếm: sắp theo listedAt mới nhất (tin thiếu listedAt xếp cuối), hoà theo id — cả hai đường", async () => {
  const { prisma, calls } = fakePrisma();
  const repository = new JobPostRepository({ prisma } as never);
  await repository.findPublishedForSearch({}, undefined);
  await repository.findPublishedIdsForSearch({});
  const expected = [{ listedAt: { sort: "desc", nulls: "last" } }, { id: "desc" }];
  assert.deepEqual(calls.findMany[0]!.orderBy, expected);
  assert.deepEqual(calls.findMany[1]!.orderBy, expected);
});

test("tìm kiếm: urgent ⇒ thêm điều kiện urgentUntil > now; không có thì không thêm", async () => {
  const { prisma, calls } = fakePrisma();
  const repository = new JobPostRepository({ prisma } as never);
  await repository.findPublishedForSearch({ urgent: 1 }, undefined);
  await repository.findPublishedIdsForSearch({ urgent: 1 });
  await repository.findPublishedForSearch({}, undefined);
  const hasUrgent = (args: Prisma.JobPostFindManyArgs) =>
    andConditions(args.where).some((condition) => condition.urgentUntil !== undefined);
  assert.equal(hasUrgent(calls.findMany[0]!), true);
  assert.equal(hasUrgent(calls.findMany[1]!), true);
  assert.equal(hasUrgent(calls.findMany[2]!), false);
});

test("khối nổi bật: chỉ tin PUBLISHED còn nổi bật, theo thành phố / ngành, tối đa 50 rồi cắt theo limit", async () => {
  const rows = Array.from({ length: 10 }, (_, index) => ({ id: `j${index}` }));
  const { prisma, calls } = fakePrisma(rows);
  const repository = new JobPostRepository({ prisma } as never);
  const result = await repository.findFeatured({ cityId: "hcm", industryId: "it" }, 3);

  const args = calls.findMany[0]!;
  assert.equal(args.where?.status, "PUBLISHED");
  assert.ok(args.where?.featuredUntil && typeof args.where.featuredUntil === "object" && "gt" in args.where.featuredUntil);
  assert.equal(args.where?.cityId, "hcm");
  assert.equal(args.where?.industryId, "it");
  assert.equal(args.take, 50);
  assert.equal(result.length, 3);
  assert.ok(result.every((row) => rows.includes(row as never)));

  await repository.findFeatured({}, 6);
  assert.equal(calls.findMany[1]!.where?.cityId, undefined);
  assert.equal(calls.findMany[1]!.where?.industryId, undefined);
});

test("xáo: giữ đủ phần tử, không đổi mảng gốc, thứ tự theo hàm random", () => {
  const items = [1, 2, 3, 4];
  const result = shuffled(items, () => 0);
  assert.deepEqual([...result].sort(), [1, 2, 3, 4]);
  assert.deepEqual(items, [1, 2, 3, 4]);
  assert.deepEqual(shuffled(items, () => 0.999), [1, 2, 3, 4]);
});

test("mapper: featuredUntil / urgentUntil chỉ trả khi còn hiệu lực", () => {
  const now = new Date("2026-12-01T00:00:00Z");
  assert.equal(activeUntil(new Date("2026-12-02T00:00:00Z"), now), "2026-12-02T00:00:00.000Z");
  assert.equal(activeUntil(now, now), null);
  assert.equal(activeUntil(null, now), null);
});

function serviceWith(repository: Record<string, unknown>) {
  const warnings: unknown[] = [];
  const service = new JobPostsService({
    jobPostRepository: repository,
    logger: { warn: (...args: unknown[]) => warnings.push(args), info: () => {}, error: () => {} },
  } as unknown as ConstructorParameters<typeof JobPostsService>[0]);
  return { service, warnings };
}

function featuredRow(id: string): JobPostWithRelations {
  const now = new Date();
  return {
    id,
    companyId: "co-1",
    company: { id: "co-1", name: "Cty", logoUrl: null, website: null, isVerified: true, industryId: null, cityId: null, address: null, taxCode: null, description: null },
    title: id,
    description: "",
    jobType: "INTERNSHIP",
    status: "PUBLISHED",
    salaryMin: null,
    salaryMax: null,
    isNegotiable: true,
    requirements: null,
    benefits: null,
    cityId: null,
    city: null,
    address: null,
    industryId: null,
    industry: null,
    publishedAt: now,
    listedAt: now,
    featuredUntil: new Date(now.getTime() + 86_400_000),
    urgentUntil: null,
    expiresAt: null,
    closedAt: null,
    viewCount: 0,
    minExperienceYears: null,
    skills: [],
    majors: [],
    requirementsExtra: null,
    requirementsConfirmedAt: null,
    moderationActions: [],
    _count: { applications: 0 },
    createdAt: now,
    updatedAt: now,
  } as unknown as JobPostWithRelations;
}

test("khối nổi bật (service): ghi lượt xuất hiện đúng các tin trả về; ghi lỗi chỉ log", async () => {
  const recorded: string[][] = [];
  const { service } = serviceWith({
    findFeatured: async () => [featuredRow("a"), featuredRow("b")],
    recordFeaturedImpressions: async (ids: string[]) => void recorded.push(ids),
  });
  const items = await service.listFeatured({ limit: 6 });
  assert.deepEqual(items.map((item) => item.id), ["a", "b"]);
  assert.ok(items.every((item) => item.featuredUntil !== null));
  assert.deepEqual(recorded, [["a", "b"]]);

  const failing = serviceWith({
    findFeatured: async () => [featuredRow("a")],
    recordFeaturedImpressions: async () => {
      throw new Error("db down");
    },
  });
  assert.equal((await failing.service.listFeatured({ limit: 6 })).length, 1);
  assert.equal(failing.warnings.length, 1);
});

test("chi tiết công khai: src=featured ⇒ tính thêm lượt bấm; không có thì không", async () => {
  const increments: unknown[] = [];
  const { service } = serviceWith({
    findById: async () => featuredRow("a"),
    incrementViewCount: async (_id: string, options: unknown) => void increments.push(options),
  });
  await service.getPublicDetail("a", { fromFeatured: true });
  await service.getPublicDetail("a");
  assert.deepEqual(increments, [{ featuredClick: true }, { featuredClick: false }]);
});
