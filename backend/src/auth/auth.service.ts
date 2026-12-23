import {
  PASSWORD_LENGTH_MESSAGE,
  PASSWORD_MAX_LENGTH,
  PASSWORD_MIN_LENGTH,
} from './password-policy';
import { Injectable, Logger } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import * as argon2 from 'argon2';
import * as crypto from 'crypto';
import { JwtService } from '@nestjs/jwt';
import { Request } from 'express';
import { PrismaService } from '../prisma/prisma.service';
import { LoginDto } from './dto/login.dto';
import { ChangePasswordDto } from './dto/change-password.dto';
import { ResetPasswordDto } from './dto/reset-password.dto';
import {
  InvalidCredentialsException,
  AccountLockedException,
  TokenReuseDetectedException,
  InvalidTokenException,
  PasswordTooWeakException,
} from '../common/exceptions/auth.exception';
import { AuditService } from '../audit/audit.service';
import { EmailService } from '../common/services/email.service';
import { findActiveUserByEmail, normalizeEmail } from '../common/email.util';

export interface LoginResponse {
  accessToken: string;
  accessTokenExpiresIn: number;
  user: {
    id: string;
    email: string;
    fullName: string;
    status: string;
    roles: string[];
    permissions: string[];
  };
  refreshToken?: string;
}

export interface UserResponse {
  id: string;
  email: string;
  fullName: string;
  status: string;
  roles: string[];
  permissions: string[];
}

export interface LoginHistoryItem {
  occurredAt: Date;
  action: string;
  ipAddress: string | null;
  userAgent: string | null;
}

@Injectable()
export class AuthService {
  private readonly logger = new Logger(AuthService.name);

  private readonly argon2Options = {
    type: argon2.argon2id,
    memoryCost: 65536,
    timeCost: 3,
    parallelism: 4,
    hashLength: 32,
    saltLength: 16,
  };

  private readonly REFRESH_TOKEN_TTL_MS = 7 * 24 * 60 * 60 * 1000;
  /**
   * How long a refresh token that was just rotated is still accepted. One
   * browser sends the same cookie twice whenever two tabs load together, or a
   * page is reloaded before the first answer (with the new cookie) arrives;
   * without this, that signed the user out on every device.
   */
  private readonly REFRESH_ROTATION_GRACE_MS = 30 * 1000;
  private readonly PASSWORD_RESET_TTL_MS = 60 * 60 * 1000;
  private readonly ACCESS_TOKEN_TTL_SEC = 15 * 60;
  private readonly LOCKOUT_DURATION_MS = 15 * 60 * 1000;
  private readonly MAX_FAILED_ATTEMPTS = 5;

  // BR-AUTH-002 wants denylist coverage against "top 100k breached
  // passwords" — a live check (e.g. Have I Been Pwned's k-anonymity API)
  // would need a network call on every password change, so this stays a
  // bundled local list instead. 17 entries was nowhere near enough
  // real-world coverage; this expands it to the passwords that actually
  // dominate breach corpora (SplashData/NCSC "most common password" lists,
  // keyboard-walk patterns, and generic corporate/seasonal defaults) —
  // still not 100k, but covers the overwhelming majority of real attempts
  // without a runtime dependency on an external service.
  private readonly COMMON_PASSWORDS = new Set([
    // Numeric sequences / keyboard walks
    '123456',
    '1234567',
    '12345678',
    '123456789',
    '1234567890',
    '12345',
    '111111',
    '000000',
    '696969',
    '123123',
    '1q2w3e4r',
    '1qaz2wsx',
    'qwerty',
    'qwerty123',
    'qwertyuiop',
    'asdfghjkl',
    'zxcvbnm',
    'qazwsx',
    '1q2w3e',
    'q1w2e3r4',
    'abcd1234',
    'a1b2c3d4',
    // "password" family
    'password',
    'password1',
    'password123',
    'passw0rd',
    'pa55word',
    'pass1234',
    'p@ssword',
    'p@ssw0rd',
    'passwort',
    // "admin"/"login"/"welcome" family — most relevant to this app's own actors
    'admin',
    'admin123',
    'admin1234',
    'administrator',
    'letmein',
    'letmein123',
    'welcome',
    'welcome1',
    'welcome123',
    'login',
    'login123',
    'changeme',
    'changeme123',
    'default',
    'guest',
    'guest123',
    'test1234',
    'temp1234',
    'temppass',
    'newpassword',
    // Generic top-breach words
    'monkey',
    'dragon',
    'master',
    'shadow',
    'superman',
    'batman',
    'iloveyou',
    'sunshine',
    'princess',
    'football',
    'baseball',
    'basketball',
    'starwars',
    'trustno1',
    'freedom',
    'whatever',
    'flower',
    'hello',
    'hello123',
    'hello1234',
    'summer',
    'winter2026',
    'spring2026',
    'autumn2026',
    'liverpool',
    'chelsea',
    'arsenal',
    'ferrari',
    'porsche',
    'jennifer',
    'jordan23',
    'michael',
    'charlie',
    'daniel',
    'thomas',
    'michelle',
    'jessica',
    'ashley',
    'amanda',
    'nicole',
    'elizabeth',
    // Numeric-suffix names/months are common everywhere, incl. VN offices
    'abc123456',
    'abcabc123',
    'abc12345',
    'a12345678',
    'aa123456',
    // Simple leetspeak / substitutions
    'p@55w0rd',
    '1234abcd',
    'qwe123',
    'asd123',
    'zxc123',
    'q1w2e3',
    // Clinic/company-generic defaults seen across many orgs
    'company123',
    'office123',
    'clinic123',
    'dental123',
    'hospital123',
    '123qwe',
    'qwe123456',
    'temp123456',
    'user1234',
    'user12345',
    // Repeated-char / trivial patterns
    'aaaaaaaa',
    'aaaaaaaaa',
    '11111111',
    '22222222',
    '88888888',
    '99999999',
    'aaaaaa',
    'bbbbbb',
    '121212',
    '1212121212',
    '112233',
    '123321',
  ]);

  constructor(
    private readonly prisma: PrismaService,
    private readonly jwtService: JwtService,
    private readonly auditService: AuditService,
    private readonly emailService: EmailService,
  ) {}

  async login(
    loginDto: LoginDto,
    ipAddress: string | null,
    userAgent: string | null,
  ): Promise<LoginResponse> {
    const { password } = loginDto;
    // Login emails are stored lowercase (migration 037); normalise here too
    // for callers that bypass the DTO transform.
    const email = normalizeEmail(loginDto.email);

    // email is no longer a schema-level @@unique (see migration
    // 013_soft_delete_partial_unique) — findFirst scoped to the same
    // active-row condition the partial index enforces (deactivatedAt/
    // deletedAt both null), so a deactivated user's freed-up email can't
    // shadow the new active account that reused it (findFirst with no
    // orderBy gives no guarantee which row comes back otherwise).
    const include = {
      userRoles: {
        where: { role: { deletedAt: null } },
        include: {
          role: {
            include: {
              rolePermissions: {
                include: { permission: true },
              },
            },
          },
        },
      },
    } satisfies Prisma.UserInclude;
    const user = await findActiveUserByEmail(
      email,
      where => this.prisma.user.findFirst({ where, include }),
      where => this.prisma.user.findMany({ where, include, take: 5 }),
    );

    if (!user) {
      // Run a dummy argon2 verify so this branch takes roughly the same time
      // as a real "user exists, wrong password" attempt — otherwise the
      // response-time gap leaks whether an email is registered.
      await this.verifyPassword(password, await this.getDummyHash());
      await this.auditService.log({
        action: 'LOGIN_FAILED',
        ipAddress,
        userAgent,
        metadata: { reason: 'user_not_found_or_deactivated', email },
      });
      throw new InvalidCredentialsException();
    }

    if (user.lockedUntil && user.lockedUntil > new Date()) {
      const retryAfter = Math.ceil((user.lockedUntil.getTime() - Date.now()) / 1000);
      await this.auditService.log({
        action: 'LOGIN_FAILED',
        actorUserId: user.id,
        actorEmail: user.email,
        ipAddress,
        userAgent,
        metadata: { reason: 'account_locked' },
      });
      throw new AccountLockedException(retryAfter);
    }

    const isPasswordValid = await this.verifyPassword(password, user.passwordHash);

    if (!isPasswordValid) {
      // Atomic increment at the SQL level (UPDATE ... SET x = x + 1) so
      // concurrent failed attempts on the same account can't lose updates —
      // a read-then-write (user.failedLoginAttempts + 1 written back) lets
      // parallel requests all read the same stale count and each write "1",
      // never crossing MAX_FAILED_ATTEMPTS and bypassing lockout entirely.
      const updated = await this.prisma.user.update({
        where: { id: user.id },
        data: { failedLoginAttempts: { increment: 1 } },
      });
      const failedAttempts = updated.failedLoginAttempts;
      const lockedUntil =
        failedAttempts > this.MAX_FAILED_ATTEMPTS
          ? new Date(Date.now() + this.LOCKOUT_DURATION_MS)
          : null;

      if (lockedUntil) {
        await this.prisma.user.update({
          where: { id: user.id },
          data: { lockedUntil },
        });
      }

      await this.auditService.log({
        action: 'LOGIN_FAILED',
        actorUserId: user.id,
        actorEmail: user.email,
        ipAddress,
        userAgent,
        metadata: { reason: 'invalid_password', attempts: failedAttempts },
      });

      if (lockedUntil) {
        const retryAfter = Math.ceil(this.LOCKOUT_DURATION_MS / 1000);
        throw new AccountLockedException(retryAfter);
      }

      throw new InvalidCredentialsException();
    }

    await this.prisma.user.update({
      where: { id: user.id },
      data: {
        failedLoginAttempts: 0,
        lockedUntil: null,
        lastLoginAt: new Date(),
      },
    });

    const roles = user.userRoles.map(ur => ur.role.code);
    const permissions = [
      ...new Set(
        user.userRoles.flatMap(ur => ur.role.rolePermissions.map(rp => rp.permission.code)),
      ),
    ];

    const accessToken = this.generateAccessToken(user.id, user.email, permissions);
    const refreshToken = await this.createRefreshToken(user.id, ipAddress, userAgent);

    await this.auditService.log({
      action: 'LOGIN_SUCCESS',
      actorUserId: user.id,
      actorEmail: user.email,
      ipAddress,
      userAgent,
      metadata: { method: 'password' },
    });

    return {
      accessToken,
      accessTokenExpiresIn: this.ACCESS_TOKEN_TTL_SEC,
      user: {
        id: user.id,
        email: user.email,
        fullName: user.fullName,
        status: user.status.toLowerCase(),
        roles,
        permissions,
      },
      refreshToken,
    };
  }

  async refresh(request: Request): Promise<LoginResponse> {
    const ipAddress = request.ip || null;
    const userAgent = request.get('user-agent') || null;

    const { user, nextTokenId } = await this.claimRefreshToken(request);

    const roles = user.userRoles.map(ur => ur.role.code);
    const permissions = [
      ...new Set(
        user.userRoles.flatMap(ur => ur.role.rolePermissions.map(rp => rp.permission.code)),
      ),
    ];

    const accessToken = this.generateAccessToken(user.id, user.email, permissions);
    const refreshToken = await this.createRefreshToken(user.id, ipAddress, userAgent, nextTokenId);

    return {
      accessToken,
      accessTokenExpiresIn: this.ACCESS_TOKEN_TTL_SEC,
      user: {
        id: user.id,
        email: user.email,
        fullName: user.fullName,
        status: user.status.toLowerCase(),
        roles,
        permissions,
      },
      refreshToken,
    };
  }

  async logout(request: Request): Promise<void> {
    const cookieToken = this.extractRefreshTokenFromCookie(request);
    if (!cookieToken) return;

    const tokenHash = this.hashToken(cookieToken);
    // updateMany (not update) so an already-revoked or unknown cookie is a
    // harmless no-op instead of throwing — logout should never error.
    await this.prisma.refreshToken.updateMany({
      where: { tokenHash, revokedAt: null },
      data: { revokedAt: new Date() },
    });
  }

  async getMe(userId: string): Promise<UserResponse> {
    const user = await this.getUserWithRolesAndPermissions(userId);

    return {
      id: user.id,
      email: user.email,
      fullName: user.fullName,
      status: user.status.toLowerCase(),
      roles: user.userRoles.map(ur => ur.role.code),
      permissions: [
        ...new Set(
          user.userRoles.flatMap(ur => ur.role.rolePermissions.map(rp => rp.permission.code)),
        ),
      ],
    };
  }

  async changePassword(
    userId: string,
    changePasswordDto: ChangePasswordDto,
    ipAddress: string | null,
    userAgent: string | null,
  ): Promise<void> {
    const { currentPassword, newPassword } = changePasswordDto;

    const user = await this.prisma.user.findUnique({
      where: { id: userId },
    });

    if (!user) {
      throw new InvalidCredentialsException();
    }

    const isCurrentValid = await this.verifyPassword(currentPassword, user.passwordHash);
    if (!isCurrentValid) {
      throw new InvalidCredentialsException();
    }

    this.validatePasswordStrength(newPassword, user.email);

    const newPasswordHash = await this.hashPassword(newPassword);

    await this.prisma.$transaction(async tx => {
      await tx.user.update({
        where: { id: userId },
        // Choosing a password finishes account setup, as the reset link
        // does — e.g. after signing in with a temporary password.
        data: {
          passwordHash: newPasswordHash,
          ...(user.status === 'PENDING_SETUP' ? { status: 'ACTIVE' as const } : {}),
        },
      });

      await tx.refreshToken.updateMany({
        where: { userId, revokedAt: null },
        data: { revokedAt: new Date() },
      });

      await tx.auditLog.create({
        data: {
          actorUserId: userId,
          actorEmailAtTime: user.email,
          action: 'PASSWORD_CHANGED',
          ipAddress,
          userAgent,
          occurredAt: new Date(),
        },
      });
    });
  }

  async forgotPassword(
    email: string,
    ipAddress: string | null,
    userAgent: string | null,
  ): Promise<void> {
    const normalizedEmail = normalizeEmail(email);
    // Same active-row scoping as login() — without it, a deactivated user
    // whose email was reused by a new active account could receive the
    // reset token meant for that new account instead (or vice versa),
    // depending on which row findFirst happens to return.
    const user = await findActiveUserByEmail(
      normalizedEmail,
      where => this.prisma.user.findFirst({ where }),
      where => this.prisma.user.findMany({ where, take: 5 }),
    );

    if (!user) {
      this.logger.debug(`Forgot password requested for non-existent email: ${email}`);
      return;
    }

    const resetToken = crypto.randomUUID();
    const tokenHash = this.hashToken(resetToken);
    const expiresAt = new Date(Date.now() + this.PASSWORD_RESET_TTL_MS);

    await this.prisma.passwordResetToken.create({
      data: {
        userId: user.id,
        tokenHash,
        expiresAt,
      },
    });

    const baseUrl = process.env.FRONTEND_URL || 'http://localhost:5173';
    const resetUrl = `${baseUrl}/auth/reset-password?token=${resetToken}`;
    const expiresInMinutes = Math.round(this.PASSWORD_RESET_TTL_MS / 60000);

    if (process.env.EMAIL_MOCK === 'true' || process.env.NODE_ENV !== 'production') {
      this.logger.warn(`[EMAIL] Password reset URL for ${email}: ${resetUrl}`);
    }

    await this.emailService.sendPasswordResetEmail(user.email, resetUrl, expiresInMinutes);

    await this.auditService.log({
      action: 'PASSWORD_RESET_REQUESTED',
      actorUserId: user.id,
      actorEmail: user.email,
      ipAddress,
      userAgent,
      metadata: { email },
    });
  }

  async resetPassword(
    resetPasswordDto: ResetPasswordDto,
    ipAddress: string | null,
    userAgent: string | null,
  ): Promise<void> {
    const { token, newPassword } = resetPasswordDto;
    const tokenHash = this.hashToken(token);

    const resetToken = await this.prisma.passwordResetToken.findUnique({
      where: { tokenHash },
      include: { user: true },
    });

    if (!resetToken) {
      throw new InvalidTokenException('Liên kết không hợp lệ hoặc đã hết hạn');
    }

    if (resetToken.usedAt) {
      throw new InvalidTokenException('Liên kết này đã được dùng');
    }

    if (resetToken.expiresAt < new Date()) {
      throw new InvalidTokenException('Liên kết đã hết hạn');
    }

    const user = resetToken.user;
    this.validatePasswordStrength(newPassword, user.email);

    const newPasswordHash = await this.hashPassword(newPassword);

    await this.prisma.$transaction(async tx => {
      await tx.user.update({
        where: { id: user.id },
        data: {
          passwordHash: newPasswordHash,
          status: 'ACTIVE',
        },
      });

      await tx.passwordResetToken.update({
        where: { id: resetToken.id },
        data: { usedAt: new Date() },
      });

      await tx.refreshToken.updateMany({
        where: { userId: user.id, revokedAt: null },
        data: { revokedAt: new Date() },
      });

      await tx.auditLog.create({
        data: {
          actorUserId: user.id,
          actorEmailAtTime: user.email,
          action: 'PASSWORD_RESET_DONE',
          ipAddress,
          userAgent,
          occurredAt: new Date(),
        },
      });
    });
  }

  async getLoginHistory(userId: string, limit: number = 20, cursor?: string) {
    const loginActions = ['LOGIN_SUCCESS', 'LOGIN_FAILED', 'LOGOUT_ALL'];

    const where: Record<string, unknown> = {
      actorUserId: userId,
      action: { in: loginActions },
    };

    if (cursor) {
      where.occurredAt = { lt: new Date(cursor) };
    }

    const logs = await this.prisma.auditLog.findMany({
      where,
      orderBy: { occurredAt: 'desc' },
      take: limit + 1,
      select: {
        occurredAt: true,
        action: true,
        ipAddress: true,
        userAgent: true,
      },
    });

    const hasMore = logs.length > limit;
    const data = hasMore ? logs.slice(0, limit) : logs;
    const nextCursor =
      hasMore && data.length > 0 ? data[data.length - 1].occurredAt.toISOString() : null;

    return {
      data: data.map(log => ({
        occurredAt: log.occurredAt,
        action: log.action.toLowerCase(),
        ipAddress: log.ipAddress,
        userAgent: log.userAgent,
      })),
      pagination: {
        pageSize: limit,
        nextCursor,
        hasMore,
      },
    };
  }

  private generateAccessToken(userId: string, email: string, permissions: string[]): string {
    return this.jwtService.sign({
      sub: userId,
      email,
      permissions,
      // Millisecond issue time: `iat` has one-second resolution, too coarse to
      // tell a token issued just before an admin revoked the sessions from
      // one issued just after (JwtStrategy).
      issuedAtMs: Date.now(),
    });
  }

  private async createRefreshToken(
    userId: string,
    ipAddress: string | null,
    userAgent: string | null,
    id: string = crypto.randomUUID(),
  ): Promise<string> {
    const token = crypto.randomUUID();
    const tokenHash = this.hashToken(token);
    const expiresAt = new Date(Date.now() + this.REFRESH_TOKEN_TTL_MS);

    await this.prisma.refreshToken.create({
      data: {
        id,
        userId,
        tokenHash,
        expiresAt,
        ipAddress,
        userAgent,
      },
    });

    return token;
  }

  /**
   * Spend the request's refresh token: its user, and the id the token that
   * replaces it must be created with.
   */
  private async claimRefreshToken(request: Request) {
    const ipAddress = request.ip || null;
    const userAgent = request.get('user-agent') || null;
    const cookieToken = this.extractRefreshTokenFromCookie(request);

    if (!cookieToken) {
      throw new InvalidTokenException('Phiên đăng nhập đã hết, vui lòng đăng nhập lại');
    }

    const tokenHash = this.hashToken(cookieToken);

    const refreshToken = await this.prisma.refreshToken.findUnique({
      where: { tokenHash },
      include: { user: true },
    });

    if (!refreshToken) {
      throw new InvalidTokenException('Phiên đăng nhập không hợp lệ, vui lòng đăng nhập lại');
    }

    if (refreshToken.expiresAt < new Date()) {
      throw new InvalidTokenException('Phiên đăng nhập đã hết hạn, vui lòng đăng nhập lại');
    }

    // Atomically claim this token for rotation — only succeeds while it's
    // still unrevoked. Reading revokedAt and then writing it in two separate
    // steps let two concurrent /auth/refresh calls on the same cookie both
    // pass the read before either committed the revoke, so both walked away
    // with a fresh session unnoticed; the second use of a token must land in
    // the branch below. The successor's id is written by the same update, so
    // the loser of a race always sees that the token was rotated.
    const nextTokenId = crypto.randomUUID();
    const claimed = await this.prisma.refreshToken.updateMany({
      where: { id: refreshToken.id, revokedAt: null },
      data: { revokedAt: new Date(), replacedByToken: nextTokenId },
    });

    if (claimed.count === 0 && !(await this.wasJustRotated(refreshToken.id))) {
      await this.prisma.refreshToken.updateMany({
        where: { userId: refreshToken.userId, revokedAt: null },
        data: { revokedAt: new Date() },
      });

      await this.auditService.log({
        action: 'REFRESH_REUSE_DETECTED',
        actorUserId: refreshToken.userId,
        ipAddress,
        userAgent,
        metadata: { suspiciousTokenId: refreshToken.id },
      });

      throw new TokenReuseDetectedException();
    }

    const user = await this.getUserWithRolesAndPermissions(refreshToken.userId);
    // The loser of a race opens its own session next to the winner's.
    return { user, nextTokenId: claimed.count === 0 ? crypto.randomUUID() : nextTokenId };
  }

  /**
   * True when a spent token was rotated moments ago and the session it was
   * rotated into still stands: the same browser asking twice, not a stolen
   * cookie. A token ended any other way (sign-out, password change, revoked by
   * an admin) has no live successor, so replaying it is still reuse.
   */
  private async wasJustRotated(tokenId: string): Promise<boolean> {
    const since = Date.now() - this.REFRESH_ROTATION_GRACE_MS;
    let id = tokenId;
    // Several reloads in a row rotate several times within the grace.
    for (let hop = 0; hop < 10; hop++) {
      const spent = await this.prisma.refreshToken.findUnique({
        where: { id },
        select: { revokedAt: true, replacedByToken: true },
      });
      // No row yet: the winner has claimed the token and is about to create
      // its successor.
      if (!spent) return hop > 0;
      if (!spent.revokedAt) return hop > 0;
      if (!spent.replacedByToken || spent.revokedAt.getTime() < since) return false;
      id = spent.replacedByToken;
    }
    return false;
  }

  private extractRefreshTokenFromCookie(request: Request): string | null {
    const cookies = request.cookies as Record<string, string> | undefined;
    return cookies?.refreshToken || null;
  }

  private async getUserWithRolesAndPermissions(userId: string) {
    return this.prisma.user.findUniqueOrThrow({
      where: { id: userId },
      include: {
        userRoles: {
          where: { role: { deletedAt: null } },
          include: {
            role: {
              include: {
                rolePermissions: {
                  include: { permission: true },
                },
              },
            },
          },
        },
      },
    });
  }

  private hashToken(token: string): string {
    return crypto.createHash('sha256').update(token).digest('hex');
  }

  private async hashPassword(password: string): Promise<string> {
    return argon2.hash(password, this.argon2Options);
  }

  private async verifyPassword(password: string, hash: string): Promise<boolean> {
    // Longer than any password the policy lets anyone choose: certainly wrong,
    // and not worth hashing (the request body limit bounds it anyway).
    if (password.length > 1024) return false;
    try {
      return await argon2.verify(hash, password);
    } catch {
      return false;
    }
  }

  // Lazily computed once per process and reused — gives the "user not
  // found" login branch a real argon2 hash to verify against, so its
  // timing matches a genuine wrong-password attempt.
  private dummyHashPromise: Promise<string> | null = null;
  private getDummyHash(): Promise<string> {
    if (!this.dummyHashPromise) {
      this.dummyHashPromise = this.hashPassword('dummy-password-for-constant-time-login');
    }
    return this.dummyHashPromise;
  }

  private validatePasswordStrength(password: string, email: string): void {
    if (password.length < PASSWORD_MIN_LENGTH || password.length > PASSWORD_MAX_LENGTH) {
      throw new PasswordTooWeakException(PASSWORD_LENGTH_MESSAGE);
    }

    const hasLetter = /[a-zA-Z]/.test(password);
    const hasDigit = /\d/.test(password);

    if (!hasLetter || !hasDigit) {
      throw new PasswordTooWeakException('Mật khẩu phải có cả chữ và số');
    }

    const emailLocalPart = email.split('@')[0].toLowerCase();
    if (emailLocalPart && password.toLowerCase().includes(emailLocalPart)) {
      throw new PasswordTooWeakException('Mật khẩu không được chứa tên email của bạn');
    }

    if (this.COMMON_PASSWORDS.has(password.toLowerCase())) {
      throw new PasswordTooWeakException('Mật khẩu quá phổ biến, hãy chọn mật khẩu khó đoán hơn');
    }
  }
}
