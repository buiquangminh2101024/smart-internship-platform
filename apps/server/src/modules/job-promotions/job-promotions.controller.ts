import type { NextFunction, Request, Response } from "express";
import type { JobPromotionType } from "@prisma/client";
import type {
  AdminJobPromotionStatsDto,
  ApiResponse,
  ApplyJobPromotionRequest,
  ApplyJobPromotionResponse,
  JobPostPromotionsDto,
  JobPromotionBalanceDto,
  CheckoutResponse,
  JobPromotionProductDto,
  JobPromotionPurchaseDto,
  PaginatedResponse,
  PromotionCheckoutRequest,
  UpdateJobPromotionProductRequest,
} from "@sip/shared-types";
import type { JobPromotionAdminService } from "./job-promotion-admin.service";
import type { JobPromotionPurchaseService } from "./job-promotion-purchase.service";
import type { AdminPromotionStatsQuery } from "./job-promotions.dto";
import type { JobPromotionsService } from "./job-promotions.service";

// Như SubscriptionsController: VNPay sandbox từ chối IP dạng "::ffff:127.0.0.1".
function normalizeClientIp(ip: string): string {
  const ipv4Mapped = /^::ffff:(\d{1,3}\.\d{1,3}\.\d{1,3}\.\d{1,3})$/.exec(ip);
  return ipv4Mapped ? ipv4Mapped[1]! : ip;
}

export class JobPromotionsController {
  private readonly jobPromotionsService: JobPromotionsService;
  private readonly jobPromotionAdminService: JobPromotionAdminService;
  private readonly jobPromotionPurchaseService: JobPromotionPurchaseService;

  constructor({
    jobPromotionsService,
    jobPromotionAdminService,
    jobPromotionPurchaseService,
  }: {
    jobPromotionsService: JobPromotionsService;
    jobPromotionAdminService: JobPromotionAdminService;
    jobPromotionPurchaseService: JobPromotionPurchaseService;
  }) {
    this.jobPromotionsService = jobPromotionsService;
    this.jobPromotionAdminService = jobPromotionAdminService;
    this.jobPromotionPurchaseService = jobPromotionPurchaseService;
  }

  // ─── Đợt 2 — mua lẻ (bước 2.2) ─────────────────────────────────────────────

  checkoutPurchase = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const result = await this.jobPromotionPurchaseService.checkout(
        req.user!.id,
        req.body as PromotionCheckoutRequest,
        normalizeClientIp(req.ip ?? "127.0.0.1"),
      );
      const body: ApiResponse<CheckoutResponse> = { success: true, data: result };
      res.status(201).json(body);
    } catch (error) {
      next(error);
    }
  };

  listPurchases = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const { cursor } = req.query as { cursor?: string };
      const result = await this.jobPromotionPurchaseService.listPurchases(req.user!.id, cursor);
      const body: ApiResponse<PaginatedResponse<JobPromotionPurchaseDto>> = { success: true, data: result };
      res.json(body);
    } catch (error) {
      next(error);
    }
  };

  balance = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const result = await this.jobPromotionsService.getBalanceForUser(req.user!.id);
      const body: ApiResponse<JobPromotionBalanceDto> = { success: true, data: result };
      res.json(body);
    } catch (error) {
      next(error);
    }
  };

  apply = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const { type } = req.body as ApplyJobPromotionRequest;
      const result = await this.jobPromotionsService.apply(req.user!.id, req.params.id as string, type);
      const body: ApiResponse<ApplyJobPromotionResponse> = { success: true, data: result };
      res.status(201).json(body);
    } catch (error) {
      next(error);
    }
  };

  listForJobPost = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const result = await this.jobPromotionsService.getJobPostPromotions(req.user!.id, req.params.id as string);
      const body: ApiResponse<JobPostPromotionsDto> = { success: true, data: result };
      res.json(body);
    } catch (error) {
      next(error);
    }
  };

  // ─── Đợt 2 — giá lẻ và số liệu tổng (bước 2.3) ─────────────────────────────

  listProducts = async (_req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const result = await this.jobPromotionAdminService.listProducts();
      const body: ApiResponse<JobPromotionProductDto[]> = { success: true, data: result };
      res.json(body);
    } catch (error) {
      next(error);
    }
  };

  updateProduct = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const result = await this.jobPromotionAdminService.updateProduct(
        req.params.type as JobPromotionType,
        req.body as UpdateJobPromotionProductRequest,
      );
      const body: ApiResponse<JobPromotionProductDto> = { success: true, data: result };
      res.json(body);
    } catch (error) {
      next(error);
    }
  };

  adminStats = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const { range } = req.query as unknown as AdminPromotionStatsQuery;
      const result = await this.jobPromotionAdminService.stats(range);
      const body: ApiResponse<AdminJobPromotionStatsDto> = { success: true, data: result };
      res.json(body);
    } catch (error) {
      next(error);
    }
  };
}
