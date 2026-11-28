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
    const user = await this.prisma.user.findUnique({
      where: { id: payload.sub },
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

    if (
      !user ||
      user.deactivatedAt !== null ||
      user.deletedAt !== null ||
      user.status === 'DEACTIVATED'
    ) {
      throw new UnauthorizedException('Tài khoản đã bị khóa hoặc không tồn tại');
    }

    // An administrator signed this account out of every device: refuse access
    // tokens issued before that moment (iat has one-second resolution, so a
    // token issued in that same second is let through).
    if (
      user.sessionsRevokedAt &&
      typeof payload.iat === 'number' &&
      payload.iat < Math.floor(user.sessionsRevokedAt.getTime() / 1000)
    ) {
      throw new UnauthorizedException('Phiên đăng nhập đã bị thu hồi, vui lòng đăng nhập lại');
    }

    const permissions = [
      ...new Set(
        user.userRoles.flatMap(ur => ur.role.rolePermissions.map(rp => rp.permission.code)),
      ),
    ];

    return {
      sub: user.id,
      email: user.email,
      permissions,
    };
  }
}
