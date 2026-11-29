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

  it('loads permissions only from roles that are not soft-deleted (A6-22)', async () => {
    const prisma = createPrismaMock();
    (prisma.user.findUnique as jest.Mock).mockResolvedValue({
      id: 'u-1',
      email: 'a@clinic.local',
      deactivatedAt: null,
      deletedAt: null,
      status: 'ACTIVE',
      userRoles: [{ role: { rolePermissions: [{ permission: { code: 'patient.read' } }] } }],
    });
    const strategy = new JwtStrategy(prisma as never);

    const result = await strategy.validate({} as never, { sub: 'u-1' } as never);

    expect(result.permissions).toEqual(['patient.read']);
    expect(prisma.user.findUnique).toHaveBeenCalledWith(
      expect.objectContaining({
        include: {
          userRoles: expect.objectContaining({ where: { role: { deletedAt: null } } }),
        },
      }),
    );
  });

  describe('sessions revoked by an administrator', () => {
    const revokedAt = new Date('2026-11-28T10:00:00Z');
    const strategyFor = () => {
      const prisma = createPrismaMock();
      (prisma.user.findUnique as jest.Mock).mockResolvedValue({
        id: 'u-1',
        email: 'a@clinic.local',
        deactivatedAt: null,
        deletedAt: null,
        status: 'ACTIVE',
        sessionsRevokedAt: revokedAt,
        userRoles: [],
      });
      return new JwtStrategy(prisma as never);
    };
    const sec = revokedAt.getTime() / 1000;

    it('refuses an access token issued before the revocation, though not expired', async () => {
      await expect(
        strategyFor().validate({} as never, { sub: 'u-1', iat: sec - 60 } as never),
      ).rejects.toThrow('Phiên đăng nhập đã bị thu hồi');
    });

    it('refuses a token issued in the same second, just before the revocation', async () => {
      const prisma = createPrismaMock();
      const at = new Date('2026-11-28T10:00:00.700Z');
      (prisma.user.findUnique as jest.Mock).mockResolvedValue({
        id: 'u-1',
        email: 'a@clinic.local',
        deactivatedAt: null,
        deletedAt: null,
        status: 'ACTIVE',
        sessionsRevokedAt: at,
        userRoles: [],
      });
      const strategy = new JwtStrategy(prisma as never);
      const second = Math.floor(at.getTime() / 1000);
      await expect(
        strategy.validate(
          {} as never,
          { sub: 'u-1', iat: second, issuedAtMs: at.getTime() - 300 } as never,
        ),
      ).rejects.toThrow('Phiên đăng nhập đã bị thu hồi');
      // An older token without the millisecond claim, same second: refused too.
      await expect(
        strategy.validate({} as never, { sub: 'u-1', iat: second } as never),
      ).rejects.toThrow('Phiên đăng nhập đã bị thu hồi');
      // Signed in again a moment later, still in that second: accepted.
      const ok = await strategy.validate(
        {} as never,
        { sub: 'u-1', iat: second, issuedAtMs: at.getTime() + 5 } as never,
      );
      expect(ok.sub).toBe('u-1');
    });

    it('accepts a token issued after signing in again', async () => {
      const result = await strategyFor().validate(
        {} as never,
        { sub: 'u-1', iat: sec + 5 } as never,
      );
      expect(result.sub).toBe('u-1');
    });
  });
});
