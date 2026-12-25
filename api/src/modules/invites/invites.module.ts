import {
  BadRequestException,
  Body,
  Controller,
  Delete,
  Get,
  Injectable,
  Module,
  NotFoundException,
  Param,
  ParseIntPipe,
  Post,
  Query,
  Req,
  UseGuards,
} from '@nestjs/common';
import { InviteType } from '@prisma/client';
import { IsEmail, IsEnum, IsOptional, IsString, MinLength } from 'class-validator';
import * as crypto from 'crypto';
import * as bcrypt from 'bcryptjs';
import { PrismaService } from '../../prisma/prisma.service';
import { JwtAuthGuard } from '../../auth/jwt-auth.guard';
import { PermissionsGuard } from '../../rbac/permissions.guard';
import { RequirePermission } from '../../rbac/require-permission.decorator';

export class CreateInviteDto {
  @IsEmail() email: string;
  @IsOptional() @IsString() name?: string;
  @IsEnum(InviteType) inviteType: InviteType;
  @IsOptional() @IsString() roleInProject?: string;
}

export class AcceptInviteDto {
  @IsString() token: string;
  @IsOptional() @IsString() name?: string;
  @IsOptional() @IsString() @MinLength(6) password?: string;
}

@Injectable()
export class InvitesService {
  constructor(private prisma: PrismaService) {}

  private buildInviteUrl(token: string): string {
    const base = (process.env.APP_URL || 'https://hm-ad-world.vercel.app').replace(/\/+$/, '');
    return `${base}/invite?token=${token}`;
  }

  private async ensureClientRole(): Promise<number> {
    let clientRole = await this.prisma.role.findUnique({ where: { name: 'Client' } });
    if (!clientRole) {
      clientRole = await this.prisma.role.create({
        data: {
          name: 'Client',
          description: 'External client — views only invited projects, Drive links, and project discussions',
        },
      });
      const perms = await this.prisma.permission.findMany();
      const allowed = new Set(['dashboard.view', 'projects.view', 'files.view', 'discussions.view', 'discussions.edit']);
      await this.prisma.rolePermission.createMany({
        data: perms.map((p) => ({
          roleId: clientRole!.id,
          permissionId: p.id,
          scope: allowed.has(p.key) ? 'own' : 'none',
        })),
        skipDuplicates: true,
      });
    }
    return clientRole.id;
  }

  private async ensureMemberRole(): Promise<number> {
    let memberRole = await this.prisma.role.findUnique({ where: { name: 'Member' } });
    if (!memberRole) {
      memberRole = await this.prisma.role.create({
        data: { name: 'Member', description: 'Default team member role' },
      });
      const perms = await this.prisma.permission.findMany();
      const allowed = new Set(['dashboard.view', 'projects.view', 'tasks.view', 'files.view', 'discussions.view', 'discussions.edit']);
      await this.prisma.rolePermission.createMany({
        data: perms.map((p) => ({
          roleId: memberRole!.id,
          permissionId: p.id,
          scope: allowed.has(p.key) ? 'own' : 'none',
        })),
        skipDuplicates: true,
      });
    }
    return memberRole.id;
  }

  private async sendInviteEmail(opts: {
    to: string;
    recipientName?: string | null;
    projectName: string;
    inviterName: string;
    inviteType: string;
    roleInProject: string;
    inviteUrl: string;
  }): Promise<boolean> {
    const apiKey = process.env.RESEND_API_KEY;
    const from = process.env.EMAIL_FROM || 'hm ad World <onboarding@resend.dev>';
    if (!apiKey) return false;

    const greeting = opts.recipientName ? `Hi ${opts.recipientName},` : 'Hi there,';
    const html = `
      <div style="font-family:Inter,Arial,sans-serif;max-width:520px;margin:0 auto;padding:24px;border:1px solid #e5e7eb;border-radius:16px">
        <h2 style="margin:0 0 12px;color:#8b1348">hm ad World</h2>
        <p>${greeting}</p>
        <p><b>${opts.inviterName}</b> invited you to join the project <b>${opts.projectName}</b> as <b>${opts.inviteType}</b> (${opts.roleInProject}).</p>
        <p style="margin:24px 0">
          <a href="${opts.inviteUrl}" style="display:inline-block;background:#8b1348;color:#ffffff;text-decoration:none;padding:12px 20px;border-radius:999px;font-weight:600">
            Join Project
          </a>
        </p>
        <p style="font-size:12px;color:#6b7280">Or copy this link: ${opts.inviteUrl}</p>
        <p style="font-size:12px;color:#6b7280">This invite link expires in 7 days.</p>
      </div>
    `;

    try {
      const resp = await fetch('https://api.resend.com/emails', {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${apiKey}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          from,
          to: [opts.to],
          subject: `You're invited to join "${opts.projectName}" on hm ad World`,
          html,
        }),
      });
      return resp.ok;
    } catch {
      return false;
    }
  }

  private mapInvite(inv: any) {
    return {
      id: inv.id,
      projectId: inv.projectId,
      email: inv.email,
      name: inv.name,
      inviteType: inv.inviteType,
      roleInProject: inv.roleInProject,
      status: inv.status,
      expiresAt: inv.expiresAt.toISOString(),
      inviteUrl: this.buildInviteUrl(inv.token),
      createdAt: inv.createdAt.toISOString(),
    };
  }

  async listForProject(projectId: number) {
    const items = await this.prisma.projectInvite.findMany({
      where: { projectId },
      orderBy: { createdAt: 'desc' },
    });
    return items.map((i) => this.mapInvite(i));
  }

  async create(req: any, projectId: number, dto: CreateInviteDto) {
    const project = await this.prisma.project.findUnique({ where: { id: projectId } });
    if (!project) throw new NotFoundException('Project not found.');

    const email = dto.email.toLowerCase().trim();
    const token = crypto.randomBytes(24).toString('hex');
    const expiresAt = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000);
    const roleInProject = dto.roleInProject?.trim() || (dto.inviteType === 'Client' ? 'Client' : 'Contributor');

    const invite = await this.prisma.projectInvite.create({
      data: {
        projectId,
        email,
        name: dto.name?.trim() || null,
        inviteType: dto.inviteType,
        roleInProject,
        token,
        expiresAt,
        invitedById: req.user.id,
      },
    });

    const inviteUrl = this.buildInviteUrl(token);
    const emailSent = await this.sendInviteEmail({
      to: email,
      recipientName: invite.name,
      projectName: project.name,
      inviterName: req.user.name,
      inviteType: invite.inviteType,
      roleInProject,
      inviteUrl,
    });

    await this.prisma.activityLog.create({
      data: {
        actorId: req.user.id,
        actorName: req.user.name,
        action: `invited ${email} (${invite.inviteType}) to project ${project.name}`,
        entityType: 'Invite',
        entityId: invite.id,
      },
    });

    return {
      invite: this.mapInvite(invite),
      inviteUrl,
      emailSent,
    };
  }

  async resend(req: any, projectId: number, inviteId: number) {
    const invite = await this.prisma.projectInvite.findFirst({
      where: { id: inviteId, projectId },
      include: { project: true },
    });
    if (!invite) throw new NotFoundException('Invite not found.');
    if (invite.status !== 'Pending') {
      throw new BadRequestException('Only pending invites can be resent.');
    }

    const updated = await this.prisma.projectInvite.update({
      where: { id: inviteId },
      data: { expiresAt: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000) },
    });

    const inviteUrl = this.buildInviteUrl(updated.token);
    const emailSent = await this.sendInviteEmail({
      to: updated.email,
      recipientName: updated.name,
      projectName: invite.project.name,
      inviterName: req.user.name,
      inviteType: updated.inviteType,
      roleInProject: updated.roleInProject,
      inviteUrl,
    });

    return {
      invite: this.mapInvite(updated),
      inviteUrl,
      emailSent,
    };
  }

  async revoke(req: any, projectId: number, inviteId: number) {
    const invite = await this.prisma.projectInvite.findFirst({
      where: { id: inviteId, projectId },
    });
    if (!invite) throw new NotFoundException('Invite not found.');
    await this.prisma.projectInvite.update({
      where: { id: inviteId },
      data: { status: 'Revoked' },
    });
    return { ok: true };
  }

  async verifyToken(token: string) {
    if (!token) throw new BadRequestException('Invite token is missing.');
    const invite = await this.prisma.projectInvite.findUnique({
      where: { token },
      include: { project: { select: { id: true, name: true } } },
    });
    if (!invite) throw new NotFoundException('Invalid invite link.');
    if (invite.status === 'Revoked') throw new BadRequestException('This invite has been revoked.');
    if (invite.status === 'Accepted') throw new BadRequestException('This invite has already been accepted.');
    if (invite.expiresAt < new Date()) throw new BadRequestException('This invite link has expired.');

    const existingUser = await this.prisma.user.findUnique({
      where: { email: invite.email },
      select: { id: true, name: true },
    });

    return {
      projectId: invite.project.id,
      projectName: invite.project.name,
      email: invite.email,
      name: invite.name || existingUser?.name || '',
      inviteType: invite.inviteType,
      roleInProject: invite.roleInProject,
      existingUser: !!existingUser,
      expiresAt: invite.expiresAt.toISOString(),
    };
  }

  async acceptInvite(dto: AcceptInviteDto) {
    const invite = await this.prisma.projectInvite.findUnique({
      where: { token: dto.token },
      include: { project: { select: { id: true, name: true } } },
    });
    if (!invite) throw new NotFoundException('Invalid invite link.');
    if (invite.status === 'Revoked') throw new BadRequestException('This invite has been revoked.');
    if (invite.status === 'Accepted') throw new BadRequestException('This invite has already been accepted.');
    if (invite.expiresAt < new Date()) throw new BadRequestException('This invite link has expired.');

    let user = await this.prisma.user.findUnique({ where: { email: invite.email } });
    const needsLogin = !!user;

    if (!user) {
      const name = (dto.name || invite.name || '').trim();
      if (!name) throw new BadRequestException('Please enter your full name.');
      if (!dto.password || dto.password.length < 6) {
        throw new BadRequestException('Please choose a password of at least 6 characters.');
      }

      const roleId = invite.inviteType === 'Client'
        ? await this.ensureClientRole()
        : await this.ensureMemberRole();

      const passwordHash = await bcrypt.hash(dto.password, 10);
      user = await this.prisma.user.create({
        data: {
          name,
          email: invite.email,
          passwordHash,
          roleId,
          jobTitle: invite.inviteType === 'Client' ? 'Client' : invite.roleInProject,
          isActive: true,
        },
      });
    }

    await this.prisma.projectMember.upsert({
      where: { projectId_userId: { projectId: invite.projectId, userId: user.id } },
      create: { projectId: invite.projectId, userId: user.id, roleInProject: invite.roleInProject },
      update: { roleInProject: invite.roleInProject },
    });

    await this.prisma.projectInvite.update({
      where: { id: invite.id },
      data: { status: 'Accepted' },
    });

    await this.prisma.activityLog.create({
      data: {
        actorId: user.id,
        actorName: user.name,
        action: `accepted invite and joined project ${invite.project.name} (${invite.inviteType})`,
        entityType: 'Project',
        entityId: invite.projectId,
      },
    });

    return {
      ok: true,
      needsLogin,
      email: invite.email,
      projectName: invite.project.name,
    };
  }
}

@UseGuards(JwtAuthGuard, PermissionsGuard)
@Controller('projects/:id/invites')
export class ProjectInvitesController {
  constructor(private invites: InvitesService) {}

  @Get()
  @RequirePermission('projects.view')
  list(@Param('id', ParseIntPipe) id: number) {
    return this.invites.listForProject(id);
  }

  @Post()
  @RequirePermission('projects.edit')
  create(@Req() req: any, @Param('id', ParseIntPipe) id: number, @Body() dto: CreateInviteDto) {
    return this.invites.create(req, id, dto);
  }

  @Post(':inviteId/resend')
  @RequirePermission('projects.edit')
  resend(
    @Req() req: any,
    @Param('id', ParseIntPipe) id: number,
    @Param('inviteId', ParseIntPipe) inviteId: number,
  ) {
    return this.invites.resend(req, id, inviteId);
  }

  @Delete(':inviteId')
  @RequirePermission('projects.edit')
  revoke(
    @Req() req: any,
    @Param('id', ParseIntPipe) id: number,
    @Param('inviteId', ParseIntPipe) inviteId: number,
  ) {
    return this.invites.revoke(req, id, inviteId);
  }
}

@Controller('invites')
export class PublicInvitesController {
  constructor(private invites: InvitesService) {}

  @Get('verify')
  verify(@Query('token') token: string) {
    return this.invites.verifyToken(token);
  }

  @Post('accept')
  accept(@Body() dto: AcceptInviteDto) {
    return this.invites.acceptInvite(dto);
  }
}

@Module({
  providers: [InvitesService],
  controllers: [ProjectInvitesController, PublicInvitesController],
})
export class InvitesModule {}
