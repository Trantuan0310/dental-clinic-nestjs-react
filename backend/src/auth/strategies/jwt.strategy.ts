import { Injectable, UnauthorizedException } from '@nestjs/common';
import { PassportStrategy } from '@nestjs/passport';
import { ExtractJwt, Strategy } from 'passport-jwt';
import { Request } from 'express';
import { PrismaService } from '../../prisma/prisma.service';
import { JwtPayload } from '../../common/guards/permissions.guard';

@Injectable()
export class JwtStrategy extends PassportStrategy(Strategy) {
  constructor(private readonly prisma: PrismaService) {
    const secret = process.env.JWT_SECRET;
    if (!secret || secret.length < 32) {
      throw new Error(
        'JWT_SECRET is missing or too short (min 32 chars). Refusing to start with insecure default.',
      );
    }
    super({
      jwtFromRequest: ExtractJwt.fromAuthHeaderAsBearerToken(),
      ignoreExpiration: false,
      secretOrKey: secret,
      passReqToCallback: true,
    });
  }

  async validate(request: Request, payload: JwtPayload): Promise<JwtPayload> {
    // Runs on every authenticated request, so one round trip: the account's
    // state and the permission codes of its roles that are not soft-deleted
    // (A6-22). The nested include it replaces issued five queries per request.
    const user = UUID.test(String(payload.sub)) ? await this.loadAccount(payload.sub) : null;

    if (
      !user ||
      user.deactivatedAt !== null ||
      user.deletedAt !== null ||
      user.status === 'DEACTIVATED'
    ) {
      throw new UnauthorizedException('Tài khoản đã bị khóa hoặc không tồn tại');
    }

    // An administrator signed this account out of every device: refuse access
    // tokens issued up to that moment. `issuedAtMs` is exact; a token without
    // it falls back to `iat` (whole seconds, rounded down), which refuses one
    // issued in the same second rather than letting it through.
    const issuedAt =
      typeof payload.issuedAtMs === 'number'
        ? payload.issuedAtMs
        : typeof payload.iat === 'number'
          ? payload.iat * 1000
          : 0;
    if (user.sessionsRevokedAt && issuedAt <= user.sessionsRevokedAt.getTime()) {
      throw new UnauthorizedException('Phiên đăng nhập đã bị thu hồi, vui lòng đăng nhập lại');
    }

    return {
      sub: user.id,
      email: user.email,
      permissions: user.permissions,
    };
  }

  private async loadAccount(userId: string): Promise<AccountRow | null> {
    const rows = await this.prisma.$queryRaw<AccountRow[]>`
      SELECT u.id,
             u.email,
             u.status::text AS status,
             u.deactivated_at AS "deactivatedAt",
             u.deleted_at AS "deletedAt",
             u.sessions_revoked_at AS "sessionsRevokedAt",
             COALESCE(array_agg(DISTINCT p.code) FILTER (WHERE p.code IS NOT NULL), '{}')
               AS permissions
        FROM users u
        LEFT JOIN user_roles ur ON ur.user_id = u.id
        LEFT JOIN roles r ON r.id = ur.role_id AND r.deleted_at IS NULL
        LEFT JOIN role_permissions rp ON rp.role_id = r.id
        LEFT JOIN permissions p ON p.id = rp.permission_id
       WHERE u.id = ${userId}::uuid
       GROUP BY u.id`;
    return rows[0] ?? null;
  }
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

interface AccountRow {
  id: string;
  email: string;
  status: string;
  deactivatedAt: Date | null;
  deletedAt: Date | null;
  sessionsRevokedAt: Date | null;
  permissions: string[];
}
