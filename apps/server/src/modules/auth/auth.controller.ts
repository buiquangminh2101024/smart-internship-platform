import type { NextFunction, Request, Response } from "express";
import type { ApiResponse, AuthTokensResponse, Role } from "@sip/shared-types";
import { AppError } from "../../shared/errors/AppError";
import type { AuthService, AuthTokens, PasswordChangeVia } from "./auth.service";
import {
  clearRefreshCookieOptions,
  readCookie,
  refreshCookieName,
  refreshCookieOptions,
  type RefreshCookieConfig,
} from "./refresh-cookie";

export class AuthController {
  private readonly authService: AuthService;
  private readonly config: RefreshCookieConfig;

  constructor({ authService, config }: { authService: AuthService; config: RefreshCookieConfig }) {
    this.authService = authService;
    this.config = config;
  }

  /**
   * AD-36: refresh token vào cookie HttpOnly của khu vực ứng với role tài khoản,
   * JSON chỉ trả access token. Role lấy từ chính access token vừa cấp.
   */
  private sendSession(res: Response, tokens: AuthTokens): void {
    const role = this.authService.roleOfAccessToken(tokens.accessToken);
    res.cookie(refreshCookieName(role), tokens.refreshToken, refreshCookieOptions(this.config));
    const body: ApiResponse<AuthTokensResponse> = { success: true, data: { accessToken: tokens.accessToken } };
    res.json(body);
  }

  register = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const { email, password, role } = req.body as { email: string; password: string; role: "CANDIDATE" | "EMPLOYER" };
      await this.authService.register({ email, password, role, ip: req.ip ?? "unknown" });
      const body: ApiResponse = { success: true, message: "Registered — check your email for the OTP code" };
      res.status(201).json(body);
    } catch (error) {
      next(error);
    }
  };

  verifyOtp = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const { email, otp } = req.body as { email: string; otp: string };
      const tokens = await this.authService.verifyOtp(email, otp);
      this.sendSession(res, tokens);
    } catch (error) {
      next(error);
    }
  };

  resendOtp = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const { email } = req.body as { email: string };
      await this.authService.resendOtp(email, req.ip ?? "unknown");
      const body: ApiResponse = { success: true, message: "OTP resent" };
      res.json(body);
    } catch (error) {
      next(error);
    }
  };

  login = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const { email, password } = req.body as { email: string; password: string };
      const tokens = await this.authService.login(email, password, req.ip ?? "unknown");
      this.sendSession(res, tokens);
    } catch (error) {
      next(error);
    }
  };

  google = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const { idToken, role } = req.body as { idToken: string; role: "CANDIDATE" | "EMPLOYER" };
      const tokens = await this.authService.loginOrRegisterWithGoogle(idToken, role, req.ip ?? "unknown");
      this.sendSession(res, tokens);
    } catch (error) {
      next(error);
    }
  };

  forgotPassword = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const { email } = req.body as { email: string };
      await this.authService.forgotPassword(email, req.ip ?? "unknown");
      const body: ApiResponse = { success: true, message: "If the email exists, an OTP has been sent" };
      res.json(body);
    } catch (error) {
      next(error);
    }
  };

  resetPassword = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const { email, otp, newPassword, via } = req.body as {
        email: string;
        otp: string;
        newPassword: string;
        via: PasswordChangeVia;
      };
      await this.authService.resetPassword(email, otp, newPassword, { ip: req.ip ?? "unknown", via });
      const body: ApiResponse = { success: true, message: "Password updated" };
      res.json(body);
    } catch (error) {
      next(error);
    }
  };

  refresh = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const { role } = req.body as { role: Role };
      const refreshToken = readCookie(req.headers.cookie, refreshCookieName(role));
      if (!refreshToken) throw new AppError(401, "Missing refresh token");
      const result = await this.authService.refresh(refreshToken, role);
      const body: ApiResponse<{ accessToken: string }> = { success: true, data: result };
      res.json(body);
    } catch (error) {
      next(error);
    }
  };

  // Bảo vệ bằng middleware `authenticate` ở route (xem auth.routes.ts) —
  // req.user luôn có giá trị ở đây, dùng jti/exp của access token hiện tại
  // để blacklist, không cần verify lại token thủ công trong controller.
  logout = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const cookieName = refreshCookieName(req.user!.role);
      const refreshToken = readCookie(req.headers.cookie, cookieName) ?? undefined;
      await this.authService.logout({ jti: req.user!.jti, exp: req.user!.exp }, refreshToken);
      res.clearCookie(cookieName, clearRefreshCookieOptions(this.config));
      const body: ApiResponse = { success: true, message: "Logged out" };
      res.json(body);
    } catch (error) {
      next(error);
    }
  };
}
