import { Test } from '@nestjs/testing';
import { JwtService } from '@nestjs/jwt';
import type { Request } from 'express';
import * as argon2 from 'argon2';
import { UserStatus } from '@prisma/client';
import { ACTION_AUDIT } from '../../test/helpers/fixtures';
const ActionAudit = ACTION_AUDIT;
import { AuthService } from './auth.service';
import { PrismaService } from '../prisma/prisma.service';
import { AuditService } from '../audit/audit.service';
import { EmailService } from '../common/services/email.service';
import { createPrismaMock, PrismaMockShape } from '../../test/helpers/prisma-mock';
import {
  validUser,
  validRole,
  validUserRole,
  validRefreshToken,
} from '../../test/helpers/fixtures';
import {
  InvalidCredentialsException,
  AccountLockedException,
  PasswordTooWeakException,
  InvalidTokenException,
  TokenReuseDetectedException,
} from '../common/exceptions/auth.exception';

jest.mock('argon2');

describe('AuthService', () => {
  let service: AuthService;
  let prisma: PrismaMockShape;
  let jwt: { sign: jest.Mock };
  let audit: { log: jest.Mock };
  let emailService: { send: jest.Mock; sendPasswordResetEmail: jest.Mock };

  const buildUserWithRoles = (overrides: Partial<any> = {}) => ({
    ...validUser(),
    deactivatedAt: null,
    lockedUntil: null,
    failedLoginAttempts: 0,
    userRoles: [
      {
        ...validUserRole(),
        role: {
          ...validRole(),
          rolePermissions: [{ permission: { code: 'patient.read' } }],
        },
      },
    ],
    ...overrides,
  });

  beforeEach(async () => {
    prisma = createPrismaMock();
    jwt = { sign: jest.fn().mockReturnValue('signed-access-token') };
    audit = { log: jest.fn().mockResolvedValue(undefined) };
    emailService = {
      send: jest.fn().mockResolvedValue(true),
      sendPasswordResetEmail: jest.fn().mockResolvedValue(true),
    };

    (argon2.verify as jest.Mock).mockResolvedValue(true);
    (argon2.hash as jest.Mock).mockResolvedValue('hashed-password');

    const module = await Test.createTestingModule({
      providers: [
        AuthService,
        { provide: PrismaService, useValue: prisma },
        { provide: JwtService, useValue: jwt },
        { provide: AuditService, useValue: audit },
        { provide: EmailService, useValue: emailService },
      ],
    }).compile();

    service = module.get(AuthService);
  });

  afterEach(() => {
    jest.clearAllMocks();
  });

  describe('login', () => {
    it('returns access + refresh token for valid credentials', async () => {
      const user = buildUserWithRoles();
      (prisma.user.findFirst as jest.Mock).mockResolvedValue(user);
      (prisma.user.update as jest.Mock).mockResolvedValue(user);
      (prisma.refreshToken.create as jest.Mock).mockResolvedValue(validRefreshToken());

      const result = await service.login(
        { email: 'test@example.com', password: 'GoodPass123!' },
        '127.0.0.1',
        'jest',
      );

      expect(result.accessToken).toBe('signed-access-token');
      expect(result.refreshToken).toBeDefined();
      expect(result.user.email).toBe('test@example.com');
      expect(result.user.roles).toContain('admin');
      expect(result.user.permissions).toContain('patient.read');
      expect(prisma.user.update).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({ failedLoginAttempts: 0 }),
        }),
      );
      expect(audit.log).toHaveBeenCalledWith(
        expect.objectContaining({ action: ActionAudit.LOGIN_SUCCESS }),
      );
    });

    it('looks the account up by the lowercase email (login is case-insensitive)', async () => {
      (prisma.user.findFirst as jest.Mock).mockResolvedValue(null);

      await expect(
        service.login({ email: '  BS.An@Clinic.VN ', password: 'x' }, null, null),
      ).rejects.toThrow(InvalidCredentialsException);

      expect(prisma.user.findFirst).toHaveBeenCalledWith(
        expect.objectContaining({
          where: { email: 'bs.an@clinic.vn', deactivatedAt: null, deletedAt: null },
        }),
      );
    });

    it('falls back to a single case-insensitive match (mixed-case row left by migration 037)', async () => {
      const user = buildUserWithRoles({ email: 'BS.An@clinic.vn' });
      (prisma.user.findFirst as jest.Mock).mockResolvedValue(null);
      (prisma.user.findMany as jest.Mock).mockResolvedValue([user]);
      (prisma.user.update as jest.Mock).mockResolvedValue(user);
      (prisma.refreshToken.create as jest.Mock).mockResolvedValue(validRefreshToken());

      const result = await service.login(
        { email: 'bs.an@clinic.vn', password: 'GoodPass123!' },
        null,
        null,
      );

      expect(result.user.id).toBe(user.id);
      expect(prisma.user.findMany).toHaveBeenCalledWith(
        expect.objectContaining({
          where: {
            email: { equals: 'bs.an@clinic.vn', mode: 'insensitive' },
            deactivatedAt: null,
            deletedAt: null,
          },
        }),
      );
    });

    it('treats two case-insensitive matches as unknown (generic error, nothing leaked)', async () => {
      (prisma.user.findFirst as jest.Mock).mockResolvedValue(null);
      (prisma.user.findMany as jest.Mock).mockResolvedValue([
        buildUserWithRoles({ id: 'a', email: 'BS.An@clinic.vn' }),
        buildUserWithRoles({ id: 'b', email: 'bs.AN@clinic.vn' }),
      ]);

      await expect(
        service.login({ email: 'bs.an@clinic.vn', password: 'x' }, null, null),
      ).rejects.toThrow(InvalidCredentialsException);
      expect(prisma.user.update).not.toHaveBeenCalled();
    });

    it('treats an exact match as unknown when a mixed-case look-alike is also active', async () => {
      const lower = buildUserWithRoles({ id: 'a', email: 'bs.an@clinic.vn' });
      (prisma.user.findFirst as jest.Mock).mockResolvedValue(lower);
      (prisma.user.findMany as jest.Mock).mockResolvedValue([
        lower,
        buildUserWithRoles({ id: 'b', email: 'BS.An@clinic.vn' }),
      ]);

      await expect(
        service.login({ email: 'bs.an@clinic.vn', password: 'x' }, null, null),
      ).rejects.toThrow(InvalidCredentialsException);
      expect(prisma.user.update).not.toHaveBeenCalled();
    });

    it('throws InvalidCredentialsException when user not found', async () => {
      (prisma.user.findFirst as jest.Mock).mockResolvedValue(null);

      await expect(
        service.login({ email: 'nobody@example.com', password: 'x' }, null, null),
      ).rejects.toThrow(InvalidCredentialsException);

      expect(audit.log).toHaveBeenCalledWith(
        expect.objectContaining({
          action: ActionAudit.LOGIN_FAILED,
          metadata: expect.objectContaining({ reason: 'user_not_found_or_deactivated' }),
        }),
      );
    });

    it('throws InvalidCredentialsException when the only matching user is deactivated', async () => {
      // The partial unique index (migration 013_soft_delete_partial_unique)
      // lets a deactivated user's email be reused by a new active account,
      // so this is no longer a post-hoc check on the returned row — the
      // deactivated row must never come back from the query in the first
      // place, or a lucky findFirst could return it instead of the active
      // account that reused the email.
      (prisma.user.findFirst as jest.Mock).mockResolvedValue(null);

      await expect(
        service.login({ email: 'test@example.com', password: 'x' }, null, null),
      ).rejects.toThrow(InvalidCredentialsException);

      expect(prisma.user.findFirst).toHaveBeenCalledWith(
        expect.objectContaining({
          where: expect.objectContaining({ deactivatedAt: null, deletedAt: null }),
        }),
      );
    });

    it('throws AccountLockedException when lockedUntil > now', async () => {
      (prisma.user.findFirst as jest.Mock).mockResolvedValue(
        buildUserWithRoles({ lockedUntil: new Date(Date.now() + 60_000) }),
      );

      await expect(
        service.login({ email: 'test@example.com', password: 'x' }, null, null),
      ).rejects.toThrow(AccountLockedException);
    });

    it('locks account after exceeding MAX_FAILED_ATTEMPTS', async () => {
      (prisma.user.findFirst as jest.Mock).mockResolvedValue(
        buildUserWithRoles({ failedLoginAttempts: 5 }),
      );
      (argon2.verify as jest.Mock).mockResolvedValue(false);
      // Simulates the DB-side atomic increment: 5 -> 6.
      (prisma.user.update as jest.Mock).mockResolvedValue({ failedLoginAttempts: 6 });

      await expect(
        service.login({ email: 'test@example.com', password: 'wrong' }, null, null),
      ).rejects.toThrow(AccountLockedException);

      expect(prisma.user.update).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({ failedLoginAttempts: { increment: 1 } }),
        }),
      );
      expect(prisma.user.update).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({ lockedUntil: expect.any(Date) as unknown as Date }),
        }),
      );
    });

    it('throws InvalidCredentialsException when password is wrong (no lockout yet)', async () => {
      (prisma.user.findFirst as jest.Mock).mockResolvedValue(
        buildUserWithRoles({ failedLoginAttempts: 0 }),
      );
      (argon2.verify as jest.Mock).mockResolvedValue(false);
      (prisma.user.update as jest.Mock).mockResolvedValue({ failedLoginAttempts: 1 });

      await expect(
        service.login({ email: 'test@example.com', password: 'wrong' }, null, null),
      ).rejects.toThrow(InvalidCredentialsException);

      expect(prisma.user.update).toHaveBeenCalledTimes(1);
      expect(prisma.user.update).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({ failedLoginAttempts: { increment: 1 } }),
        }),
      );
    });
  });

  describe('refresh (rotation + reuse detection)', () => {
    const req = {
      cookies: { refreshToken: 'raw-cookie-token' },
      ip: '127.0.0.1',
      get: () => 'jest',
    } as unknown as Request;
    const futureExpiry = new Date(Date.now() + 60 * 60_000);

    it('rotates the token and returns a new session on a normal, unraced refresh', async () => {
      (prisma.refreshToken.findUnique as jest.Mock).mockResolvedValue(
        validRefreshToken({ revokedAt: null, expiresAt: futureExpiry }),
      );
      (prisma.refreshToken.updateMany as jest.Mock).mockResolvedValue({ count: 1 });
      (prisma.user.findUniqueOrThrow as jest.Mock).mockResolvedValue(buildUserWithRoles());
      (prisma.refreshToken.create as jest.Mock).mockResolvedValue({});

      const result = await service.refresh(req);

      expect(result.accessToken).toBe('signed-access-token');
      // The claim is a single conditional update — only succeeds while the
      // token is still unrevoked, which is what makes the race safe.
      expect(prisma.refreshToken.updateMany).toHaveBeenCalledTimes(1);
      expect(prisma.refreshToken.updateMany).toHaveBeenCalledWith({
        where: { id: 'rt-1', revokedAt: null },
        data: {
          revokedAt: expect.any(Date) as unknown as Date,
          replacedByToken: expect.any(String) as unknown as string,
        },
      });
      // The new token carries the id the spent one points to.
      const { replacedByToken } = (prisma.refreshToken.updateMany as jest.Mock).mock.calls[0][0]
        .data as { replacedByToken: string };
      expect(prisma.refreshToken.create).toHaveBeenCalledWith({
        data: expect.objectContaining({ id: replacedByToken }) as unknown,
      });
      expect(audit.log).not.toHaveBeenCalledWith(
        expect.objectContaining({ action: 'REFRESH_REUSE_DETECTED' }),
      );
    });

    it('detects reuse (already-revoked token) and revokes the whole session family instead of rotating', async () => {
      (prisma.refreshToken.findUnique as jest.Mock).mockResolvedValue(
        validRefreshToken({ revokedAt: null, expiresAt: futureExpiry }),
      );
      // The conditional claim fails — someone (attacker replay, or the
      // losing side of a concurrent /auth/refresh race) already revoked it.
      (prisma.refreshToken.updateMany as jest.Mock).mockResolvedValue({ count: 0 });

      await expect(service.refresh(req)).rejects.toThrow(TokenReuseDetectedException);

      expect(prisma.refreshToken.updateMany).toHaveBeenCalledTimes(2);
      expect(prisma.refreshToken.updateMany).toHaveBeenNthCalledWith(2, {
        where: { userId: 'user-1', revokedAt: null },
        data: { revokedAt: expect.any(Date) as unknown as Date },
      });
      expect(audit.log).toHaveBeenCalledWith(
        expect.objectContaining({ action: 'REFRESH_REUSE_DETECTED', actorUserId: 'user-1' }),
      );
      // Must not have proceeded to issue a fresh session.
      expect(prisma.user.findUniqueOrThrow).not.toHaveBeenCalled();
    });

    /** The token row as claimRefreshToken reads it, then the chain it was rotated into. */
    const rotationChain = (
      ...chain: Array<{ revokedAt: Date | null; replacedByToken: string | null } | null>
    ) => {
      const find = prisma.refreshToken.findUnique as jest.Mock;
      find.mockReset();
      find.mockResolvedValueOnce(validRefreshToken({ revokedAt: null, expiresAt: futureExpiry }));
      chain.forEach(row => find.mockResolvedValueOnce(row));
      (prisma.refreshToken.updateMany as jest.Mock).mockResolvedValue({ count: 0 });
      (prisma.user.findUniqueOrThrow as jest.Mock).mockResolvedValue(buildUserWithRoles());
      (prisma.refreshToken.create as jest.Mock).mockResolvedValue({});
    };
    const secondsAgo = (n: number) => new Date(Date.now() - n * 1000);

    it.each([
      ['two tabs loading together', [{ revokedAt: null, replacedByToken: null }]],
      ['the winner still creating the new token', [null]],
      [
        'several reloads in a row',
        [
          { revokedAt: secondsAgo(1), replacedByToken: 'rt-3' },
          { revokedAt: null, replacedByToken: null },
        ],
      ],
    ])('accepts a token rotated moments ago: %s', async (_name, successors) => {
      rotationChain({ revokedAt: secondsAgo(2), replacedByToken: 'rt-2' }, ...successors);

      const result = await service.refresh(req);

      expect(result.accessToken).toBe('signed-access-token');
      // Nobody is signed out, and nothing is reported as theft.
      expect(prisma.refreshToken.updateMany).toHaveBeenCalledTimes(1);
      expect(audit.log).not.toHaveBeenCalled();
    });

    it.each([
      [
        'rotated longer ago than the grace',
        [{ revokedAt: secondsAgo(31), replacedByToken: 'rt-2' }],
      ],
      ['ended by a sign-out', [{ revokedAt: secondsAgo(1), replacedByToken: null }]],
      [
        'rotated, then the new session was revoked (password change, admin)',
        [
          { revokedAt: secondsAgo(2), replacedByToken: 'rt-2' },
          { revokedAt: secondsAgo(1), replacedByToken: null },
        ],
      ],
    ])('still treats a spent token as reuse: %s', async (_name, chain) => {
      rotationChain(...chain);

      await expect(service.refresh(req)).rejects.toThrow(TokenReuseDetectedException);
      expect(prisma.refreshToken.updateMany).toHaveBeenNthCalledWith(2, {
        where: { userId: 'user-1', revokedAt: null },
        data: { revokedAt: expect.any(Date) as unknown as Date },
      });
      expect(prisma.refreshToken.create).not.toHaveBeenCalled();
    });

    it('never lets two concurrent refreshes on the same token both win (race simulation)', async () => {
      (prisma.refreshToken.findUnique as jest.Mock).mockResolvedValue(
        validRefreshToken({ revokedAt: null, expiresAt: futureExpiry }),
      );
      // First caller's claim wins (count 1); second caller's claim — reading
      // the same pre-race snapshot — loses (count 0), simulating Postgres
      // serializing the two conditional updates.
      (prisma.refreshToken.updateMany as jest.Mock)
        .mockResolvedValueOnce({ count: 1 })
        .mockResolvedValueOnce({ count: 0 })
        .mockResolvedValue({ count: 1 }); // family-revoke call inside the loser's path
      (prisma.user.findUniqueOrThrow as jest.Mock).mockResolvedValue(buildUserWithRoles());
      (prisma.refreshToken.create as jest.Mock).mockResolvedValue({});

      const [winner, loser] = await Promise.allSettled([
        service.refresh(req),
        service.refresh(req),
      ]);

      expect(winner.status).toBe('fulfilled');
      expect(loser.status).toBe('rejected');
      if (loser.status === 'rejected') {
        expect(loser.reason).toBeInstanceOf(TokenReuseDetectedException);
      }
    });

    it('throws InvalidTokenException for an expired token without touching revokedAt', async () => {
      (prisma.refreshToken.findUnique as jest.Mock).mockResolvedValue(
        validRefreshToken({ revokedAt: null, expiresAt: new Date(Date.now() - 1000) }),
      );

      await expect(service.refresh(req)).rejects.toThrow(InvalidTokenException);
      expect(prisma.refreshToken.updateMany).not.toHaveBeenCalled();
    });

    it('throws InvalidTokenException when the token is not found', async () => {
      (prisma.refreshToken.findUnique as jest.Mock).mockResolvedValue(null);

      await expect(service.refresh(req)).rejects.toThrow(InvalidTokenException);
    });

    it('throws InvalidTokenException when the request has no refresh token cookie', async () => {
      const noCookieReq = { cookies: {}, ip: '127.0.0.1', get: () => 'jest' } as unknown as Request;

      await expect(service.refresh(noCookieReq)).rejects.toThrow(InvalidTokenException);
      expect(prisma.refreshToken.findUnique).not.toHaveBeenCalled();
    });
  });

  describe('logout', () => {
    it('revokes the refresh token matching the request cookie', async () => {
      (prisma.refreshToken.updateMany as jest.Mock).mockResolvedValue({ count: 1 });
      const req = { cookies: { refreshToken: 'raw-cookie-token' } } as unknown as Request;

      await service.logout(req);

      expect(prisma.refreshToken.updateMany).toHaveBeenCalledWith({
        where: { tokenHash: expect.any(String) as string, revokedAt: null },
        data: expect.objectContaining({ revokedAt: expect.any(Date) as unknown as Date }),
      });
    });

    it('is a no-op when the request has no refresh token cookie', async () => {
      const req = { cookies: {} } as unknown as Request;

      await service.logout(req);

      expect(prisma.refreshToken.updateMany).not.toHaveBeenCalled();
    });
  });

  describe('getMe', () => {
    it('returns user profile with roles and permissions', async () => {
      (prisma.user.findUniqueOrThrow as jest.Mock).mockResolvedValue(buildUserWithRoles());
      const me = await service.getMe('user-1');
      expect(me.id).toBe('user-1');
      expect(me.permissions).toContain('patient.read');
    });
  });

  describe('changePassword', () => {
    it('updates password, revokes tokens, and writes audit log atomically', async () => {
      (prisma.user.findUnique as jest.Mock).mockResolvedValue(validUser());
      (prisma.$transaction as jest.Mock).mockImplementation(async (cb: any) => cb(prisma));

      await service.changePassword(
        'user-1',
        { currentPassword: 'OldPass123!', newPassword: 'NewPass123!' },
        '127.0.0.1',
        'jest',
      );

      expect(prisma.$transaction).toHaveBeenCalled();
      expect(prisma.user.update).toHaveBeenCalledWith(
        expect.objectContaining({
          where: { id: 'user-1' },
          data: expect.objectContaining({ passwordHash: 'hashed-password' }),
        }),
      );
      expect(prisma.refreshToken.updateMany).toHaveBeenCalledWith(
        expect.objectContaining({ where: { userId: 'user-1', revokedAt: null } }),
      );
      expect(prisma.auditLog.create).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({ action: ActionAudit.PASSWORD_CHANGED }),
        }),
      );
    });

    it('finishes account setup: a PENDING_SETUP account becomes ACTIVE', async () => {
      (prisma.user.findUnique as jest.Mock).mockResolvedValue(
        validUser({ status: UserStatus.PENDING_SETUP }),
      );
      (prisma.$transaction as jest.Mock).mockImplementation(async (cb: any) => cb(prisma));

      await service.changePassword(
        'user-1',
        { currentPassword: 'TempPass123', newPassword: 'NewPass123!' },
        null,
        null,
      );

      expect(prisma.user.update).toHaveBeenCalledWith(
        expect.objectContaining({
          data: { passwordHash: 'hashed-password', status: 'ACTIVE' },
        }),
      );
    });

    it('leaves the status of an ACTIVE account alone', async () => {
      (prisma.user.findUnique as jest.Mock).mockResolvedValue(
        validUser({ status: UserStatus.ACTIVE }),
      );
      (prisma.$transaction as jest.Mock).mockImplementation(async (cb: any) => cb(prisma));

      await service.changePassword(
        'user-1',
        { currentPassword: 'OldPass123!', newPassword: 'NewPass123!' },
        null,
        null,
      );

      expect(prisma.user.update).toHaveBeenCalledWith(
        expect.objectContaining({ data: { passwordHash: 'hashed-password' } }),
      );
    });

    it('throws InvalidCredentialsException when current password is wrong', async () => {
      (prisma.user.findUnique as jest.Mock).mockResolvedValue(validUser());
      (argon2.verify as jest.Mock).mockResolvedValue(false);

      await expect(
        service.changePassword(
          'user-1',
          { currentPassword: 'wrong', newPassword: 'NewPass123!' },
          null,
          null,
        ),
      ).rejects.toThrow(InvalidCredentialsException);
    });

    it('throws PasswordTooWeakException for weak new password', async () => {
      (prisma.user.findUnique as jest.Mock).mockResolvedValue(validUser());

      await expect(
        service.changePassword(
          'user-1',
          { currentPassword: 'OldPass123!', newPassword: 'password' },
          null,
          null,
        ),
      ).rejects.toThrow(PasswordTooWeakException);
    });

    it('throws when user not found', async () => {
      (prisma.user.findUnique as jest.Mock).mockResolvedValue(null);
      await expect(
        service.changePassword(
          'user-1',
          { currentPassword: 'OldPass123!', newPassword: 'NewPass123!' },
          null,
          null,
        ),
      ).rejects.toThrow(InvalidCredentialsException);
    });
  });

  describe('forgotPassword', () => {
    it('does nothing when email not found (no information leak)', async () => {
      (prisma.user.findFirst as jest.Mock).mockResolvedValue(null);
      await service.forgotPassword('nobody@example.com', null, null);
      expect(prisma.passwordResetToken.create).not.toHaveBeenCalled();
      expect(audit.log).not.toHaveBeenCalled();
    });

    it('creates reset token and logs audit when email exists', async () => {
      (prisma.user.findFirst as jest.Mock).mockResolvedValue(validUser());
      (prisma.passwordResetToken.create as jest.Mock).mockResolvedValue({});

      await service.forgotPassword('Test@Example.com', '127.0.0.1', 'jest');

      expect(prisma.passwordResetToken.create).toHaveBeenCalled();
      // Sent to the stored address, not to whatever casing was typed.
      expect(emailService.sendPasswordResetEmail).toHaveBeenCalledWith(
        validUser().email,
        expect.any(String),
        expect.any(Number),
      );
      expect(audit.log).toHaveBeenCalledWith(
        expect.objectContaining({ action: ActionAudit.PASSWORD_RESET_REQUESTED }),
      );
      expect(prisma.user.findFirst).toHaveBeenCalledWith(
        expect.objectContaining({
          where: expect.objectContaining({ deactivatedAt: null, deletedAt: null }),
        }),
      );
    });

    it('does nothing when the only matching user is deactivated (email reused by a new account)', async () => {
      // Same active-row scoping as login() — a deactivated user must not be
      // able to consume the reset-token flow meant for whoever now holds
      // their old email address.
      (prisma.user.findFirst as jest.Mock).mockResolvedValue(null);

      await service.forgotPassword('test@example.com', null, null);

      expect(prisma.passwordResetToken.create).not.toHaveBeenCalled();
      expect(audit.log).not.toHaveBeenCalled();
    });
  });

  describe('resetPassword', () => {
    it('throws InvalidTokenException when token not found', async () => {
      (prisma.passwordResetToken.findUnique as jest.Mock).mockResolvedValue(null);
      await expect(
        service.resetPassword({ token: 'bad', newPassword: 'NewPass123!' }, null, null),
      ).rejects.toThrow(InvalidTokenException);
    });

    it('throws when token already used', async () => {
      (prisma.passwordResetToken.findUnique as jest.Mock).mockResolvedValue({
        id: 'prt-1',
        usedAt: new Date(),
        expiresAt: new Date(Date.now() + 60_000),
        user: validUser(),
      });
      await expect(
        service.resetPassword({ token: 'x', newPassword: 'NewPass123!' }, null, null),
      ).rejects.toThrow(InvalidTokenException);
    });

    it('throws when token expired', async () => {
      (prisma.passwordResetToken.findUnique as jest.Mock).mockResolvedValue({
        id: 'prt-1',
        usedAt: null,
        expiresAt: new Date(Date.now() - 60_000),
        user: validUser(),
      });
      await expect(
        service.resetPassword({ token: 'x', newPassword: 'NewPass123!' }, null, null),
      ).rejects.toThrow(InvalidTokenException);
    });

    it('updates password, marks token used, revokes sessions atomically on success', async () => {
      const user = validUser({ status: UserStatus.ACTIVE });
      (prisma.passwordResetToken.findUnique as jest.Mock).mockResolvedValue({
        id: 'prt-1',
        usedAt: null,
        expiresAt: new Date(Date.now() + 60_000),
        user,
      });
      (prisma.$transaction as jest.Mock).mockImplementation(async (cb: any) => cb(prisma));

      await service.resetPassword(
        { token: 'good', newPassword: 'NewPass123!' },
        '127.0.0.1',
        'jest',
      );

      expect(prisma.user.update).toHaveBeenCalledWith(
        expect.objectContaining({
          where: { id: 'user-1' },
          data: expect.objectContaining({
            passwordHash: 'hashed-password',
            status: UserStatus.ACTIVE,
          }),
        }),
      );
      expect(prisma.passwordResetToken.update).toHaveBeenCalledWith(
        expect.objectContaining({
          where: { id: 'prt-1' },
          data: expect.objectContaining({ usedAt: expect.any(Date) }),
        }),
      );
      expect(prisma.auditLog.create).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({ action: ActionAudit.PASSWORD_RESET_DONE }),
        }),
      );
    });
  });

  describe('getLoginHistory', () => {
    it('queries only login-related actions and returns pagination cursor', async () => {
      const logs = [
        { occurredAt: new Date(), action: 'LOGIN_SUCCESS', ipAddress: '1.1.1.1', userAgent: 'a' },
        { occurredAt: new Date(), action: 'LOGIN_FAILED', ipAddress: '1.1.1.1', userAgent: 'a' },
      ];
      (prisma.auditLog.findMany as jest.Mock).mockResolvedValue(logs);

      const result = await service.getLoginHistory('user-1', 20);
      expect(result.data).toHaveLength(2);
      expect(result.pagination.pageSize).toBe(20);
      expect(prisma.auditLog.findMany).toHaveBeenCalledWith(
        expect.objectContaining({
          where: expect.objectContaining({
            actorUserId: 'user-1',
            action: { in: ['LOGIN_SUCCESS', 'LOGIN_FAILED', 'LOGOUT_ALL'] },
          }),
        }),
      );
    });

    it('applies cursor pagination', async () => {
      (prisma.auditLog.findMany as jest.Mock).mockResolvedValue([]);

      await service.getLoginHistory('user-1', 10, '2026-08-01T00:00:00.000Z');
      expect(prisma.auditLog.findMany).toHaveBeenCalledWith(
        expect.objectContaining({
          where: expect.objectContaining({
            actorUserId: 'user-1',
            occurredAt: { lt: new Date('2026-08-01T00:00:00.000Z') },
          }),
        }),
      );
    });
  });
});
