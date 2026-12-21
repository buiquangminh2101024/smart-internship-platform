// Chạy: node --import tsx --test tests/unit/catalog/admin-skill-list-page.test.ts (từ apps/server)
// Danh sách kỹ năng của Admin phân trang bằng số (docs/06-backend/admin-skill-bulk/PLAN.md B1–B3):
// - 10 mục mỗi trang, `total` / `hasMore` đúng;
// - năm kiểu sắp xếp, hoà theo id, `suggestion` đưa mục không có gợi ý xuống cuối;
// - lọc nghi trùng / kỹ năng mới, `counts` chỉ có khi lọc chờ duyệt.
// Prisma là bản giả lọc và sắp xếp trong bộ nhớ theo đúng các toán tử repository dùng.
import { test } from "node:test";
import assert from "node:assert/strict";
import { adminSkillListQuerySchema, type AdminSkillListQuery } from "../../../src/modules/skills/skills.dto";
import { ADMIN_SKILL_PAGE_SIZE, SkillsRepository } from "../../../src/modules/skills/skills.repository";
import { SkillsService } from "../../../src/modules/skills/skills.service";

interface Row {
  id: string;
  name: string;
  status: "PENDING" | "APPROVED";
  createdAt: Date;
  pendingMatchSkillId: string | null;
}

const BASE = Date.UTC(2026, 11, 1);
const at = (minute: number) => new Date(BASE + minute * 60_000);

// 3 kỹ năng đã duyệt làm đích gợi ý; 23 kỹ năng chờ duyệt (đủ 3 trang):
// s00–s08 có gợi ý (React ×4, Node.js ×3, Excel ×2), s09–s22 không có.
// s21 và s22 cùng createdAt và cùng tên để kiểm hoà theo id.
const APPROVED: Row[] = [
  { id: "a-react", name: "React", status: "APPROVED", createdAt: at(-30), pendingMatchSkillId: null },
  { id: "a-node", name: "Node.js", status: "APPROVED", createdAt: at(-20), pendingMatchSkillId: null },
  { id: "a-excel", name: "Excel", status: "APPROVED", createdAt: at(-10), pendingMatchSkillId: null },
];
const SUGGESTED = ["a-react", "a-node", "a-react", "a-excel", "a-react", "a-node", "a-excel", "a-react", "a-node"];
const PENDING: Row[] = Array.from({ length: 23 }, (_, index) => ({
  id: `s${String(index).padStart(2, "0")}`,
  name: index >= 21 ? "Trùng tên" : `Kỹ năng ${String.fromCharCode(65 + ((index * 7) % 26))}${index}`,
  status: "PENDING" as const,
  createdAt: at(Math.min(index, 21)),
  pendingMatchSkillId: SUGGESTED[index] ?? null,
}));
const ROWS = [...APPROVED, ...PENDING];
const nameOf = (id: string | null) => ROWS.find((row) => row.id === id)?.name ?? null;

type Where = { status?: string; pendingMatchSkillId?: null | { not: null } };

function matches(row: Row, where: Where): boolean {
  if (where.status && row.status !== where.status) return false;
  if (where.pendingMatchSkillId === null && row.pendingMatchSkillId !== null) return false;
  if (where.pendingMatchSkillId && row.pendingMatchSkillId === null) return false;
  return true;
}

type OrderEntry = Record<string, "asc" | "desc" | { name: "asc" | "desc" }>;

function sortValue(row: Row, key: string): string | number | null {
  if (key === "pendingMatchSkill") return nameOf(row.pendingMatchSkillId);
  if (key === "createdAt") return row.createdAt.getTime();
  return row[key as "id" | "name"];
}

function compare(a: Row, b: Row, orderBy: OrderEntry[]): number {
  for (const entry of orderBy) {
    const [key, spec] = Object.entries(entry)[0]!;
    const direction = typeof spec === "string" ? spec : spec.name;
    const left = sortValue(a, key);
    const right = sortValue(b, key);
    if (left === right) continue;
    // Postgres: NULL lớn nhất, nên đứng cuối khi ASC.
    if (left === null) return direction === "asc" ? 1 : -1;
    if (right === null) return direction === "asc" ? -1 : 1;
    const result = left < right ? -1 : 1;
    return direction === "asc" ? result : -result;
  }
  return 0;
}

function buildPrisma() {
  return {
    skill: {
      findMany: async (args: { where: Where; orderBy: OrderEntry[]; skip: number; take: number }) =>
        ROWS.filter((row) => matches(row, args.where))
          .sort((a, b) => compare(a, b, args.orderBy))
          .slice(args.skip, args.skip + args.take)
          .map((row) => ({
            id: row.id,
            name: row.name,
            status: row.status,
            createdAt: row.createdAt,
            createdBy: null,
            pendingMatchSkill: row.pendingMatchSkillId
              ? { id: row.pendingMatchSkillId, name: nameOf(row.pendingMatchSkillId)! }
              : null,
            _count: { candidateSkills: 0, jobPostSkills: 0 },
          })),
      count: async (args: { where: Where }) => ROWS.filter((row) => matches(row, args.where)).length,
    },
  };
}

function buildService() {
  const repository = new SkillsRepository({ prisma: buildPrisma() as never, skillAliasRepository: {} as never });
  return new SkillsService({
    skillsRepository: repository,
    skillDedupeService: {} as never,
    auditLogService: {} as never,
    candidateRescoreMarker: {} as never,
  });
}

function query(input: Record<string, unknown>): AdminSkillListQuery {
  return adminSkillListQuerySchema.parse(input);
}

async function allIds(service: SkillsService, input: Record<string, unknown>): Promise<string[]> {
  const ids: string[] = [];
  for (let page = 1; page <= 5; page += 1) {
    const result = await service.listForAdmin(query({ ...input, page: String(page) }));
    ids.push(...result.items.map((item) => item.id));
    if (!result.hasMore) break;
  }
  return ids;
}

test("cỡ trang là 10", () => {
  assert.equal(ADMIN_SKILL_PAGE_SIZE, 10);
});

test("chờ duyệt: trang 1, 2 đủ 10 mục, trang cuối 3 mục; total và hasMore đúng", async () => {
  const service = buildService();
  const pages = await Promise.all(
    [1, 2, 3].map((page) => service.listForAdmin(query({ status: "PENDING", page: String(page) }))),
  );
  assert.deepEqual(
    pages.map((page) => page.items.length),
    [10, 10, 3],
  );
  assert.ok(pages.every((page) => page.total === 23));
  assert.deepEqual(
    pages.map((page) => page.hasMore),
    [true, true, false],
  );
});

test("mặc định xếp mới thêm trước, hoà theo id giảm dần, không trùng / sót mục", async () => {
  const ids = await allIds(buildService(), { status: "PENDING" });
  assert.equal(ids.length, 23);
  assert.equal(new Set(ids).size, 23);
  // s21, s22 cùng createdAt (mới nhất): id lớn hơn đứng trước.
  assert.deepEqual(ids.slice(0, 3), ["s22", "s21", "s20"]);
  assert.equal(ids.at(-1), "s00");
});

test("cũ trước: ngược với mặc định", async () => {
  const ids = await allIds(buildService(), { status: "PENDING", sort: "oldest" });
  assert.deepEqual(ids.slice(0, 2), ["s00", "s01"]);
  assert.deepEqual(ids.slice(-2), ["s21", "s22"]);
});

test("A→Z và Z→A theo tên qua nhiều trang, tên trùng hoà theo id", async () => {
  const service = buildService();
  const asc = await allIds(service, { status: "PENDING", sort: "name_asc" });
  const names = asc.map((id) => nameOf(id)!);
  assert.deepEqual(names, [...names].sort((a, b) => (a < b ? -1 : a > b ? 1 : 0)));
  assert.deepEqual(asc.slice(-2), ["s21", "s22"]);

  const desc = await allIds(service, { status: "PENDING", sort: "name_desc" });
  assert.deepEqual(desc, [...asc].reverse());
});

test("theo kỹ năng gợi ý: các mục cùng gợi ý liền nhau, mục không có gợi ý xếp cuối", async () => {
  const ids = await allIds(buildService(), { status: "PENDING", sort: "suggestion" });
  const suggestions = ids.map((id) => nameOf(PENDING.find((row) => row.id === id)!.pendingMatchSkillId));
  assert.deepEqual(suggestions.slice(0, 9), [
    "Excel",
    "Excel",
    "Node.js",
    "Node.js",
    "Node.js",
    "React",
    "React",
    "React",
    "React",
  ]);
  assert.ok(suggestions.slice(9).every((name) => name === null));
  // Trong cùng nhóm: theo tên của chính mục.
  const reactGroup = ids.slice(5, 9).map((id) => nameOf(id)!);
  assert.deepEqual(reactGroup, [...reactGroup].sort());
});

test("lọc nghi trùng / kỹ năng mới và counts", async () => {
  const service = buildService();
  const suspected = await service.listForAdmin(query({ status: "PENDING", match: "suspected" }));
  assert.equal(suspected.total, 9);
  assert.ok(suspected.items.every((item) => item.pendingMatchSkill !== null));
  assert.deepEqual(suspected.counts, { suspected: 9, new: 14 });

  const fresh = await service.listForAdmin(query({ status: "PENDING", match: "new" }));
  assert.equal(fresh.total, 14);
  assert.ok(fresh.items.every((item) => item.pendingMatchSkill === null));
});

test("đã duyệt / tất cả: không có counts", async () => {
  const service = buildService();
  const approved = await service.listForAdmin(query({ status: "APPROVED" }));
  assert.equal(approved.total, 3);
  assert.equal(approved.counts, undefined);
  const all = await service.listForAdmin(query({}));
  assert.equal(all.total, 26);
  assert.equal(all.counts, undefined);
});

test("schema: mặc định trang 1, xếp mới thêm; chặn match khi không lọc chờ duyệt, trang sai, sort lạ", () => {
  assert.deepEqual(adminSkillListQuerySchema.parse({}), { sort: "newest", page: 1 });
  assert.equal(adminSkillListQuerySchema.safeParse({ match: "new" }).success, false);
  assert.equal(adminSkillListQuerySchema.safeParse({ status: "APPROVED", match: "suspected" }).success, false);
  assert.equal(adminSkillListQuerySchema.safeParse({ page: "0" }).success, false);
  assert.equal(adminSkillListQuerySchema.safeParse({ page: "501" }).success, false);
  assert.equal(adminSkillListQuerySchema.safeParse({ sort: "random" }).success, false);
});
