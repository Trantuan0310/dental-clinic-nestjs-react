import { JwtStrategy } from './jwt.strategy';
import { createPrismaMock } from '../../../test/helpers/prisma-mock';

describe('JwtStrategy.validate', () => {
  const prev = process.env.JWT_SECRET;
  beforeAll(() => {
    process.env.JWT_SECRET = 'x'.repeat(40);
  });
  afterAll(() => {
    process.env.JWT_SECRET = prev;
  });

  /** The account row the single auth query returns. */
  const account = (over: Record<string, unknown> = {}) => ({
    id: '0190a1b2-c3d4-7e5f-8a9b-0c1d2e3f4a5b',
    email: 'a@clinic.local',
    status: 'ACTIVE',
    deactivatedAt: null,
    deletedAt: null,
    sessionsRevokedAt: null,
    permissions: [],
    ...over,
  });
  const UID = account().id;
  const strategyWith = (row: Record<string, unknown> | null) => {
    const prisma = createPrismaMock();
    (prisma.$queryRaw as jest.Mock).mockResolvedValue(row ? [row] : []);
    return { prisma, strategy: new JwtStrategy(prisma as never) };
  };
  const sqlOf = (prisma: ReturnType<typeof createPrismaMock>) =>
    ((prisma.$queryRaw as jest.Mock).mock.calls[0][0] as string[]).join('?');

  it('loads permissions only from roles that are not soft-deleted (A6-22)', async () => {
    const { prisma, strategy } = strategyWith(account({ permissions: ['patient.read'] }));

    const result = await strategy.validate({} as never, { sub: UID } as never);

    expect(result).toEqual({ sub: UID, email: 'a@clinic.local', permissions: ['patient.read'] });
    expect(sqlOf(prisma)).toMatch(
      /LEFT JOIN roles r ON r\.id = ur\.role_id AND r\.deleted_at IS NULL/,
    );
    // One round trip per request, the user id passed as a parameter.
    expect(prisma.$queryRaw).toHaveBeenCalledTimes(1);
    expect((prisma.$queryRaw as jest.Mock).mock.calls[0].slice(1)).toEqual([UID]);
  });

  it('refuses a missing, deactivated or deleted account', async () => {
    for (const row of [
      null,
      account({ status: 'DEACTIVATED' }),
      account({ deactivatedAt: new Date() }),
      account({ deletedAt: new Date() }),
    ]) {
      await expect(
        strategyWith(row).strategy.validate({} as never, { sub: UID } as never),
      ).rejects.toThrow('Tài khoản đã bị khóa hoặc không tồn tại');
    }
  });

  it('refuses a subject that is not a user id without querying', async () => {
    const { prisma, strategy } = strategyWith(account());
    await expect(strategy.validate({} as never, { sub: 'not-a-uuid' } as never)).rejects.toThrow(
      'Tài khoản đã bị khóa hoặc không tồn tại',
    );
    expect(prisma.$queryRaw).not.toHaveBeenCalled();
  });

  describe('sessions revoked by an administrator', () => {
    const revokedAt = new Date('2026-11-28T10:00:00Z');
    const strategyFor = () => strategyWith(account({ sessionsRevokedAt: revokedAt })).strategy;
    const sec = revokedAt.getTime() / 1000;

    it('refuses an access token issued before the revocation, though not expired', async () => {
      await expect(
        strategyFor().validate({} as never, { sub: UID, iat: sec - 60 } as never),
      ).rejects.toThrow('Phiên đăng nhập đã bị thu hồi');
    });

    it('refuses a token issued in the same second, just before the revocation', async () => {
      const at = new Date('2026-11-28T10:00:00.700Z');
      const { strategy } = strategyWith(account({ sessionsRevokedAt: at }));
      const second = Math.floor(at.getTime() / 1000);
      await expect(
        strategy.validate(
          {} as never,
          { sub: UID, iat: second, issuedAtMs: at.getTime() - 300 } as never,
        ),
      ).rejects.toThrow('Phiên đăng nhập đã bị thu hồi');
      // An older token without the millisecond claim, same second: refused too.
      await expect(
        strategy.validate({} as never, { sub: UID, iat: second } as never),
      ).rejects.toThrow('Phiên đăng nhập đã bị thu hồi');
      // Signed in again a moment later, still in that second: accepted.
      const ok = await strategy.validate(
        {} as never,
        { sub: UID, iat: second, issuedAtMs: at.getTime() + 5 } as never,
      );
      expect(ok.sub).toBe(UID);
    });

    it('accepts a token issued after signing in again', async () => {
      const result = await strategyFor().validate({} as never, { sub: UID, iat: sec + 5 } as never);
      expect(result.sub).toBe(UID);
    });
  });
});
