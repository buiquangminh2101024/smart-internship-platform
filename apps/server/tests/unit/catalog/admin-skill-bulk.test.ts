// Chạy: node --import tsx --test tests/unit/catalog/admin-skill-bulk.test.ts (từ apps/server)
// Duyệt / từ chối / gộp kỹ năng hàng loạt (docs/06-backend/admin-skill-bulk/PLAN.md B4–B9):
// - một transaction cho cả lượt, có mục đổi giữa chừng thì không mục nào đổi;
// - đánh dấu chấm lại một lần cho cả lượt, nhật ký mỗi kỹ năng một dòng `bulk: true`;
// - 409 kèm tên mục đã bị xử lý, đích phải đã duyệt;
// - thao tác từng mục vẫn chạy sau khi tách hàm dùng chung.
// Prisma là bản giả trong bộ nhớ; $transaction chụp trạng thái và khôi phục khi lỗi.
import { test } from "node:test";
import assert from "node:assert/strict";
import { bulkMergeSkillsSchema, bulkSkillIdsSchema } from "../../../src/modules/skills/skills.dto";
import { SkillsRepository } from "../../../src/modules/skills/skills.repository";
import { SkillsService } from "../../../src/modules/skills/skills.service";
import { AppError } from "../../../src/shared/errors/AppError";

interface SkillRow {
  id: string;
  name: string;
  status: "PENDING" | "APPROVED";
  pendingMatchSkillId: string | null;
}
interface CandidateLink {
  candidateId: string;
  skillId: string;
  yearsOfExperience: number | null;
}
interface JobPostLink {
  jobPostId: string;
  skillId: string;
  importance: "REQUIRED" | "PREFERRED";
  minYears: number | null;
}
interface State {
  skills: SkillRow[];
  candidateSkills: CandidateLink[];
  jobPostSkills: JobPostLink[];
  aliases: Array<{ alias: string; skillId: string }>;
}

function initialState(): State {
  return {
    skills: [
      { id: "a-react", name: "React", status: "APPROVED", pendingMatchSkillId: null },
      { id: "a-node", name: "Node.js", status: "APPROVED", pendingMatchSkillId: null },
      { id: "s1", name: "ReactJS", status: "PENDING", pendingMatchSkillId: "a-react" },
      { id: "s2", name: "React.js", status: "PENDING", pendingMatchSkillId: "a-react" },
      { id: "s3", name: "Nodejs", status: "PENDING", pendingMatchSkillId: "a-node" },
      { id: "s4", name: "Rust", status: "PENDING", pendingMatchSkillId: null },
      { id: "p-other", name: "Chờ duyệt khác", status: "PENDING", pendingMatchSkillId: null },
    ],
    candidateSkills: [
      { candidateId: "c1", skillId: "s1", yearsOfExperience: 2 },
      { candidateId: "c2", skillId: "s3", yearsOfExperience: 1 },
      { candidateId: "c3", skillId: "s4", yearsOfExperience: null },
    ],
    jobPostSkills: [{ jobPostId: "j1", skillId: "s2", importance: "REQUIRED", minYears: null }],
    aliases: [{ alias: "reactjs cũ", skillId: "s1" }],
  };
}

type IdFilter = string | { in: string[] };
const hit = (value: string | null, filter: IdFilter | undefined) =>
  filter === undefined || (typeof filter === "string" ? value === filter : value !== null && filter.in.includes(value));

function buildPrisma(state: State) {
  const cascade = (ids: string[]) => {
    state.skills = state.skills.filter((skill) => !ids.includes(skill.id));
    state.candidateSkills = state.candidateSkills.filter((link) => !ids.includes(link.skillId));
    state.jobPostSkills = state.jobPostSkills.filter((link) => !ids.includes(link.skillId));
    state.aliases = state.aliases.filter((alias) => !ids.includes(alias.skillId));
  };
  const client = {
    skill: {
      findMany: async ({ where }: { where: { id?: IdFilter; status?: string } }) =>
        state.skills
          .filter((skill) => hit(skill.id, where.id) && (!where.status || skill.status === where.status))
          .map((skill) => ({ ...skill })),
      findUnique: async ({ where }: { where: { id: string } }) =>
        state.skills.find((skill) => skill.id === where.id) ?? null,
      updateMany: async ({
        where,
        data,
      }: {
        where: { id?: IdFilter; pendingMatchSkillId?: IdFilter };
        data: Partial<SkillRow>;
      }) => {
        for (const skill of state.skills) {
          if (hit(skill.id, where.id) && hit(skill.pendingMatchSkillId, where.pendingMatchSkillId)) {
            Object.assign(skill, data);
          }
        }
      },
      update: async ({ where, data }: { where: { id: string }; data: Partial<SkillRow> }) => {
        const skill = state.skills.find((row) => row.id === where.id)!;
        return Object.assign(skill, data);
      },
      deleteMany: async ({ where }: { where: { id: { in: string[] } } }) => cascade(where.id.in),
      delete: async ({ where }: { where: { id: string } }) => cascade([where.id]),
    },
    skillAlias: {
      updateMany: async ({ where, data }: { where: { skillId: string }; data: { skillId: string } }) => {
        for (const alias of state.aliases) if (alias.skillId === where.skillId) alias.skillId = data.skillId;
      },
    },
    candidateSkill: {
      findMany: async ({ where }: { where: { skillId: string; candidateId?: { in: string[] } } }) =>
        state.candidateSkills
          .filter((link) => link.skillId === where.skillId && hit(link.candidateId, where.candidateId))
          .map(({ candidateId, yearsOfExperience }) => ({ candidateId, yearsOfExperience })),
      createMany: async ({ data }: { data: CandidateLink[] }) => {
        state.candidateSkills.push(...data);
      },
      update: async () => {},
    },
    jobPostSkill: {
      findMany: async ({ where }: { where: { skillId: string; jobPostId?: { in: string[] } } }) =>
        state.jobPostSkills
          .filter((link) => link.skillId === where.skillId && hit(link.jobPostId, where.jobPostId))
          .map(({ jobPostId, importance, minYears }) => ({ jobPostId, importance, minYears })),
      createMany: async ({ data }: { data: JobPostLink[] }) => {
        state.jobPostSkills.push(...data);
      },
      update: async () => {},
    },
  };
  return {
    ...client,
    $transaction: async (fn: (tx: typeof client) => Promise<unknown>, options?: unknown) => {
      transactionOptions.push(options);
      const snapshot = structuredClone(state);
      try {
        return await fn(client);
      } catch (error) {
        Object.assign(state, snapshot);
        throw error;
      }
    },
  };
}

const transactionOptions: unknown[] = [];

function setup(options: { beforeChange?: (state: State) => void } = {}) {
  const state = initialState();
  const markCalls: string[][] = [];
  const audits: Array<{ action: string; entityId: string; summary: string; metadata?: unknown }> = [];
  const repository = new SkillsRepository({
    prisma: buildPrisma(state) as never,
    skillAliasRepository: {
      upsert: async (alias: string, skillId: string) => {
        state.aliases.push({ alias, skillId });
      },
    } as never,
  });
  const service = new SkillsService({
    skillsRepository: repository,
    skillDedupeService: {} as never,
    auditLogService: { record: async (entry: (typeof audits)[number]) => void audits.push(entry) } as never,
    candidateRescoreMarker: {
      markSkillHolders: async (ids: string[], change: () => Promise<unknown>) => {
        markCalls.push(ids);
        // Giả lập admin khác / cron LLM xử lý một mục giữa lần đọc trước và transaction.
        options.beforeChange?.(state);
        return change();
      },
    } as never,
  });
  return { state, service, repository, markCalls, audits };
}

const statusOf = (state: State, id: string) => state.skills.find((skill) => skill.id === id)?.status ?? "DELETED";

async function rejects409(promise: Promise<unknown>, pattern: RegExp) {
  await assert.rejects(promise, (error: unknown) => {
    assert.ok(error instanceof AppError);
    assert.equal(error.statusCode, 409);
    assert.match(error.message, pattern);
    return true;
  });
}

// ─── Duyệt ──────────────────────────────────────────────────────────────────

test("duyệt 3 mục: cả 3 đã duyệt, bỏ gợi ý, đánh dấu một lần, 3 dòng nhật ký", async () => {
  const { state, service, markCalls, audits } = setup();
  const result = await service.bulkApprove("admin", ["s1", "s3", "s4"]);

  assert.deepEqual(result, { count: 3 });
  for (const id of ["s1", "s3", "s4"]) {
    assert.equal(statusOf(state, id), "APPROVED");
    assert.equal(state.skills.find((skill) => skill.id === id)!.pendingMatchSkillId, null);
  }
  assert.equal(statusOf(state, "s2"), "PENDING");
  assert.deepEqual(markCalls, [["s1", "s3", "s4"]]);
  assert.deepEqual(
    audits.map((audit) => [audit.action, audit.entityId]),
    [
      ["CATALOG_ENTRY_APPROVED", "s1"],
      ["CATALOG_ENTRY_APPROVED", "s3"],
      ["CATALOG_ENTRY_APPROVED", "s4"],
    ],
  );
  assert.ok(audits.every((audit) => (audit.metadata as { bulk: boolean }).bulk === true));
  assert.deepEqual(transactionOptions.at(-1), { maxWait: 10_000, timeout: 30_000 });
});

test("duyệt: có mục đã được duyệt từ trước thì 409 kèm tên, không mục nào đổi", async () => {
  const { state, service, markCalls, audits } = setup();
  await rejects409(service.bulkApprove("admin", ["s1", "a-react"]), /đã được xử lý: React\./);
  assert.equal(statusOf(state, "s1"), "PENDING");
  assert.deepEqual(markCalls, []);
  assert.deepEqual(audits, []);
});

test("duyệt: mục không còn tồn tại thì 409 báo số mục", async () => {
  const { service } = setup();
  await rejects409(service.bulkApprove("admin", ["s1", "khong-co"]), /1 kỹ năng không còn tồn tại/);
});

test("duyệt: mục bị xử lý giữa lúc kiểm và lúc ghi thì transaction huỷ, 409 kèm tên, không mục nào đổi", async () => {
  const { state, service, audits } = setup({
    beforeChange: (current) => {
      current.skills = current.skills.filter((skill) => skill.id !== "s3"); // cron LLM vừa gộp s3
    },
  });
  await rejects409(service.bulkApprove("admin", ["s1", "s3"]), /đã được xử lý: Nodejs\./);
  assert.equal(statusOf(state, "s1"), "PENDING");
  assert.deepEqual(audits, []);
});

// ─── Từ chối ────────────────────────────────────────────────────────────────

test("từ chối 2 mục: xoá kỹ năng và liên kết, 2 dòng nhật ký", async () => {
  const { state, service, markCalls, audits } = setup();
  const result = await service.bulkReject("admin", ["s3", "s4"]);

  assert.deepEqual(result, { count: 2 });
  assert.equal(statusOf(state, "s3"), "DELETED");
  assert.equal(statusOf(state, "s4"), "DELETED");
  assert.deepEqual(
    state.candidateSkills.map((link) => link.candidateId),
    ["c1"],
  );
  assert.deepEqual(markCalls, [["s3", "s4"]]);
  assert.deepEqual(
    audits.map((audit) => audit.action),
    ["CATALOG_ENTRY_REJECTED", "CATALOG_ENTRY_REJECTED"],
  );
});

test("từ chối: có mục đã duyệt thì 409, không xoá gì", async () => {
  const { state, service } = setup();
  await rejects409(service.bulkReject("admin", ["s4", "a-node"]), /Node\.js/);
  assert.equal(statusOf(state, "s4"), "PENDING");
  assert.equal(state.candidateSkills.length, 3);
});

// ─── Gộp ────────────────────────────────────────────────────────────────────

test("gộp 3 mục vào 2 đích khác nhau: liên kết và alias chuyển đúng đích, nguồn bị xoá", async () => {
  const { state, service, markCalls, audits } = setup();
  const result = await service.bulkMerge("admin", [
    { sourceId: "s1", targetId: "a-react" },
    { sourceId: "s2", targetId: "a-react" },
    { sourceId: "s3", targetId: "a-node" },
  ]);

  assert.deepEqual(result, { count: 3 });
  for (const id of ["s1", "s2", "s3"]) assert.equal(statusOf(state, id), "DELETED");
  assert.deepEqual(state.candidateSkills.find((link) => link.candidateId === "c1")?.skillId, "a-react");
  assert.deepEqual(state.candidateSkills.find((link) => link.candidateId === "c2")?.skillId, "a-node");
  assert.deepEqual(state.jobPostSkills.find((link) => link.jobPostId === "j1")?.skillId, "a-react");
  // Alias cũ của nguồn chuyển sang đích; tên nguồn thành alias của đích.
  assert.deepEqual(
    state.aliases.map((alias) => `${alias.alias}→${alias.skillId}`).sort(),
    ["Nodejs→a-node", "React.js→a-react", "ReactJS→a-react", "reactjs cũ→a-react"],
  );
  assert.deepEqual(markCalls, [["s1", "s2", "s3"]]);
  assert.deepEqual(
    audits.map((audit) => audit.summary),
    ['Gộp kỹ năng "ReactJS" vào "React"', 'Gộp kỹ năng "React.js" vào "React"', 'Gộp kỹ năng "Nodejs" vào "Node.js"'],
  );
  assert.deepEqual(audits[2]!.metadata, { targetId: "a-node", bulk: true });
});

test("gộp 3 mục cùng một đích", async () => {
  const { state, service } = setup();
  await service.bulkMerge("admin", [
    { sourceId: "s1", targetId: "a-react" },
    { sourceId: "s2", targetId: "a-react" },
    { sourceId: "s4", targetId: "a-react" },
  ]);
  assert.deepEqual(
    state.candidateSkills.filter((link) => link.skillId === "a-react").map((link) => link.candidateId),
    ["c1", "c3"],
  );
  assert.deepEqual(
    state.skills.map((skill) => skill.id),
    ["a-react", "a-node", "s3", "p-other"],
  );
});

test("gộp: đích đang chờ duyệt thì 409, đích không tồn tại thì 404, không gộp gì", async () => {
  const { state, service } = setup();
  await rejects409(
    service.bulkMerge("admin", [{ sourceId: "s1", targetId: "p-other" }]),
    /Chỉ gộp được vào kỹ năng đã duyệt: Chờ duyệt khác/,
  );
  await assert.rejects(
    service.bulkMerge("admin", [{ sourceId: "s1", targetId: "khong-co" }]),
    (error: unknown) => error instanceof AppError && error.statusCode === 404,
  );
  assert.equal(statusOf(state, "s1"), "PENDING");
});

test("gộp: đích bị gộp đi giữa lúc kiểm và lúc ghi thì transaction huỷ, nguồn đầu tiên không bị đổi", async () => {
  const { state, service, audits } = setup({
    beforeChange: (current) => {
      current.skills.find((skill) => skill.id === "a-node")!.status = "PENDING";
    },
  });
  await rejects409(
    service.bulkMerge("admin", [
      { sourceId: "s1", targetId: "a-react" },
      { sourceId: "s3", targetId: "a-node" },
    ]),
    /đã được xử lý: Node\.js\./,
  );
  assert.equal(statusOf(state, "s1"), "PENDING");
  assert.equal(state.candidateSkills.find((link) => link.candidateId === "c1")?.skillId, "s1");
  assert.deepEqual(audits, []);
});

test("gộp: lỗi ở mục thứ hai thì mục thứ nhất đã gộp cũng được hoàn lại (một transaction cho cả lượt)", async () => {
  const { state, repository } = setup();
  const failing = new SkillsRepository({
    prisma: (repository as unknown as { prisma: unknown }).prisma as never,
    skillAliasRepository: {
      upsert: async (alias: string, skillId: string) => {
        if (alias === "Nodejs") throw new Error("lỗi ghi alias");
        state.aliases.push({ alias, skillId });
      },
    } as never,
  });
  await assert.rejects(
    failing.mergeMany(
      [
        { sourceId: "s1", targetId: "a-react" },
        { sourceId: "s3", targetId: "a-node" },
      ],
      "ADMIN_MERGE",
    ),
    /lỗi ghi alias/,
  );
  assert.equal(statusOf(state, "s1"), "PENDING");
  assert.equal(state.candidateSkills.find((link) => link.candidateId === "c1")?.skillId, "s1");
  assert.ok(!state.aliases.some((alias) => alias.alias === "ReactJS"));
});

// ─── Thao tác từng mục sau khi tách hàm ────────────────────────────────────

test("từng mục: từ chối và gộp vẫn chạy như cũ", async () => {
  const { state, service } = setup();
  await service.reject("admin", "s4");
  assert.equal(statusOf(state, "s4"), "DELETED");
  await service.merge("admin", "s1", "a-react");
  assert.equal(statusOf(state, "s1"), "DELETED");
  assert.equal(state.candidateSkills.find((link) => link.candidateId === "c1")?.skillId, "a-react");
});

// ─── Schema ─────────────────────────────────────────────────────────────────

test("schema id: 1–10 mục, không trùng", () => {
  const ids = (count: number) => Array.from({ length: count }, (_, index) => `s${index}`);
  assert.equal(bulkSkillIdsSchema.safeParse({ ids: [] }).success, false);
  assert.equal(bulkSkillIdsSchema.safeParse({ ids: ids(10) }).success, true);
  assert.equal(bulkSkillIdsSchema.safeParse({ ids: ids(11) }).success, false);
  assert.equal(bulkSkillIdsSchema.safeParse({ ids: ["s1", "s1"] }).success, false);
});

test("schema gộp: nguồn trùng, tự gộp, đích là một nguồn trong lượt đều bị chặn", () => {
  const parse = (items: Array<{ sourceId: string; targetId: string }>) => bulkMergeSkillsSchema.safeParse({ items });
  assert.equal(parse([{ sourceId: "s1", targetId: "a" }]).success, true);
  assert.equal(parse([]).success, false);
  assert.equal(
    parse([
      { sourceId: "s1", targetId: "a" },
      { sourceId: "s1", targetId: "b" },
    ]).success,
    false,
  );
  assert.equal(parse([{ sourceId: "s1", targetId: "s1" }]).success, false);
  const chained = parse([
    { sourceId: "s1", targetId: "s2" },
    { sourceId: "s2", targetId: "a" },
  ]);
  assert.equal(chained.success, false);
  assert.match(chained.error!.issues[0]!.message, /đích không được là một kỹ năng đang được gộp/);
});
