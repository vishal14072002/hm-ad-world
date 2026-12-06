import { BadRequestException, ConflictException, Injectable, UnauthorizedException } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import * as bcrypt from 'bcryptjs';
import { PrismaService } from '../prisma/prisma.service';
import { ScopeService } from '../rbac/scope.service';
import { SignupDto, UpdateProfileDto } from './auth.dto';

@Injectable()
export class AuthService {
  constructor(
    private prisma: PrismaService,
    private jwt: JwtService,
    private scopeService: ScopeService,
  ) {}

  async login(email: string, password: string) {
    const user = await this.prisma.user.findUnique({
      where: { email: email.toLowerCase().trim() },
      include: { role: true },
    });
    if (!user || !user.isActive) {
      throw new UnauthorizedException('Invalid email or password');
    }
    const valid = await bcrypt.compare(password, user.passwordHash);
    if (!valid) {
      throw new UnauthorizedException('Invalid email or password');
    }

    const tokens = await this.issueTokens(user.id, user.email);
    const permissions = await this.scopeService.getEffectivePermissions(user.id, user.roleId);

    return {
      ...tokens,
      user: this.serializeUser(user, permissions),
    };
  }

  async signup(dto: SignupDto) {
    if (dto.password !== dto.confirmPassword) {
      throw new BadRequestException('Passwords do not match');
    }
    const email = dto.email.toLowerCase().trim();
    const exists = await this.prisma.user.findUnique({ where: { email } });
    if (exists) {
      throw new ConflictException('An account with this email already exists');
    }

    // Ensure default Member role exists with ONLY dashboard.view = 'own'
    let memberRole = await this.prisma.role.findUnique({ where: { name: 'Member' } });
    if (!memberRole) {
      memberRole = await this.prisma.role.create({
        data: { name: 'Member', description: 'Default signup role (Dashboard access only)' },
      });
      const perms = await this.prisma.permission.findMany();
      if (perms.length) {
        await this.prisma.rolePermission.createMany({
          data: perms.map((p) => ({
            roleId: memberRole!.id,
            permissionId: p.id,
            scope: p.key === 'dashboard.view' ? 'own' : 'none',
          })),
          skipDuplicates: true,
        });
      }
    }

    const passwordHash = await bcrypt.hash(dto.password, 10);
    const user = await this.prisma.user.create({
      data: {
        name: dto.name.trim(),
        email,
        passwordHash,
        roleId: memberRole.id,
        jobTitle: dto.jobTitle?.trim() || 'Member',
        workloadPct: 80,
      },
      include: { role: true },
    });

    const tokens = await this.issueTokens(user.id, user.email);
    const permissions = await this.scopeService.getEffectivePermissions(user.id, user.roleId);
    return {
      ...tokens,
      user: this.serializeUser(user, permissions),
    };
  }

  async updateProfile(userId: number, dto: UpdateProfileDto) {
    const user = await this.prisma.user.update({
      where: { id: userId },
      data: {
        name: dto.name.trim(),
        ...(dto.jobTitle ? { jobTitle: dto.jobTitle.trim() } : {}),
      },
      include: { role: true },
    });
    const permissions = await this.scopeService.getEffectivePermissions(user.id, user.roleId);
    return this.serializeUser(user, permissions);
  }

  async forgotPassword(email: string) {
    const user = await this.prisma.user.findUnique({
      where: { email: email.toLowerCase().trim() },
    });
    if (!user || !user.isActive) {
      return { ok: true, message: 'If that email exists, a reset code has been generated.' };
    }
    const code = String(Math.floor(100000 + Math.random() * 900000));
    const resetCodeExp = new Date(Date.now() + 15 * 60 * 1000);
    await this.prisma.user.update({
      where: { id: user.id },
      data: { resetCode: code, resetCodeExp },
    });
    console.log(`[Password Reset] Code for ${user.email}: ${code}`);
    return {
      ok: true,
      message: 'Reset code generated (valid for 15 minutes).',
      devResetCode: code,
    };
  }

  async resetPassword(email: string, code: string, newPassword: string) {
    const user = await this.prisma.user.findUnique({
      where: { email: email.toLowerCase().trim() },
    });
    if (!user || !user.resetCode || !user.resetCodeExp || user.resetCode !== code.trim()) {
      throw new UnauthorizedException('Invalid or expired reset code');
    }
    if (user.resetCodeExp < new Date()) {
      throw new UnauthorizedException('Reset code has expired');
    }
    const passwordHash = await bcrypt.hash(newPassword, 10);
    await this.prisma.user.update({
      where: { id: user.id },
      data: { passwordHash, resetCode: null, resetCodeExp: null, refreshTokenHash: null },
    });
    return { ok: true, message: 'Password updated. You can now sign in.' };
  }

  async refresh(refreshToken: string) {
    try {
      const payload = this.jwt.verify(refreshToken, {
        secret: process.env.JWT_REFRESH_SECRET || 'dev_refresh_secret',
      });
      const user = await this.prisma.user.findUnique({
        where: { id: payload.sub },
        include: { role: true },
      });
      if (!user || !user.isActive || !user.refreshTokenHash) {
        throw new UnauthorizedException('Invalid refresh token');
      }
      const match = await bcrypt.compare(refreshToken, user.refreshTokenHash);
      if (!match) throw new UnauthorizedException('Invalid refresh token');

      return this.issueTokens(user.id, user.email);
    } catch {
      throw new UnauthorizedException('Invalid or expired refresh token');
    }
  }

  async logout(userId: number) {
    await this.prisma.user.update({
      where: { id: userId },
      data: { refreshTokenHash: null },
    });
    return { ok: true };
  }

  async getMe(userId: number) {
    const user = await this.prisma.user.findUnique({
      where: { id: userId },
      include: { role: true },
    });
    if (!user) throw new UnauthorizedException();
    const permissions = await this.scopeService.getEffectivePermissions(user.id, user.roleId);
    return this.serializeUser(user, permissions);
  }

  private serializeUser(user: any, permissions: Record<string, any>) {
    return {
      id: user.id,
      name: user.name,
      email: user.email,
      role: user.role.name,
      jobTitle: user.jobTitle,
      initials: user.name
        .split(' ')
        .map((w: string) => w[0])
        .join('')
        .slice(0, 2)
        .toUpperCase(),
      permissions,
    };
  }

  private async issueTokens(userId: number, email: string) {
    const payload = { sub: userId, email };
    const accessToken = this.jwt.sign(payload, {
      secret: process.env.JWT_ACCESS_SECRET || 'dev_access_secret',
      expiresIn: process.env.JWT_ACCESS_EXPIRES_IN || '15m',
    });
    const refreshToken = this.jwt.sign(payload, {
      secret: process.env.JWT_REFRESH_SECRET || 'dev_refresh_secret',
      expiresIn: process.env.JWT_REFRESH_EXPIRES_IN || '7d',
    });
    const refreshTokenHash = await bcrypt.hash(refreshToken, 10);
    await this.prisma.user.update({
      where: { id: userId },
      data: { refreshTokenHash },
    });
    return { accessToken, refreshToken };
  }
}
