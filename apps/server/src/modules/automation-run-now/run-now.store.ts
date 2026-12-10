import type { PrismaClient } from "@prisma/client";
import type { Redis } from "ioredis";
import type { RunNowLastResult, RunNowTask } from "@sip/shared-types";

/** Kết quả lần bấm gần nhất giữ 7 ngày, như tóm tắt lượt của thẻ "Hệ thống tự động". */
const LAST_RESULT_TTL_SECONDS = 7 * 24 * 60 * 60;
/** Ô chọn công ty của lượt chấm lại một công ty. */
const COMPANY_LIMIT = 200;

const cooldownKey = (task: RunNowTask) => `run-now:cooldown:${task}`;
const lastResultKey = (task: RunNowTask) => `run-now:last:${task}`;

/**
 * Trạng thái của nút "Chạy ngay" trên Redis (AD-34 mục 2–3): thời gian chờ theo lượt
 * (`SET NX EX`, tự hết hạn) và kết quả lần bấm gần nhất.
 */
export class RunNowStore {
  private readonly redis: Redis;

  constructor({ redis }: { redis: Redis }) {
    this.redis = redis;
  }

  /** true nếu bắt đầu được thời gian chờ; false nếu lượt còn trong thời gian chờ. */
  async tryStartCooldown(task: RunNowTask, seconds: number): Promise<boolean> {
    if (seconds <= 0) return true;
    return (await this.redis.set(cooldownKey(task), "1", "EX", seconds, "NX")) === "OK";
  }

  async clearCooldown(task: RunNowTask): Promise<void> {
    await this.redis.del(cooldownKey(task));
  }

  /** Số giây còn chờ; 0 khi không còn khoá. */
  async cooldownRemaining(task: RunNowTask): Promise<number> {
    const ttl = await this.redis.ttl(cooldownKey(task));
    return ttl > 0 ? ttl : 0;
  }

  async saveLastResult(task: RunNowTask, result: RunNowLastResult): Promise<void> {
    await this.redis.set(lastResultKey(task), JSON.stringify(result), "EX", LAST_RESULT_TTL_SECONDS);
  }

  async getLastResult(task: RunNowTask): Promise<RunNowLastResult | null> {
    const value = await this.redis.get(lastResultKey(task));
    if (!value) return null;
    try {
      return JSON.parse(value) as RunNowLastResult;
    } catch {
      return null;
    }
  }
}

/** Đọc công ty cho ô chọn và tên công ty cho kết quả / audit. Chỉ đọc. */
export class RunNowRepository {
  private readonly prisma: PrismaClient;

  constructor({ prisma }: { prisma: PrismaClient }) {
    this.prisma = prisma;
  }

  /** Công ty có tin đang hiển thị (lượt chấm lại một công ty chỉ chấm tin đang hiển thị). */
  listCompaniesWithPublishedJobs(): Promise<{ id: string; name: string }[]> {
    return this.prisma.company.findMany({
      where: { jobPosts: { some: { status: "PUBLISHED" } } },
      select: { id: true, name: true },
      orderBy: { name: "asc" },
      take: COMPANY_LIMIT,
    });
  }

  async findCompanyName(companyId: string): Promise<string | null> {
    const company = await this.prisma.company.findUnique({ where: { id: companyId }, select: { name: true } });
    return company?.name ?? null;
  }
}
