import { Body, Controller, ForbiddenException, Get, Injectable, Module, Post, Query, Req, UseGuards } from '@nestjs/common';
import { IsInt, IsOptional, IsString } from 'class-validator';
import { Type } from 'class-transformer';
import { PrismaService } from '../../prisma/prisma.service';
import { JwtAuthGuard } from '../../auth/jwt-auth.guard';
import { PermissionsGuard } from '../../rbac/permissions.guard';
import { RequirePermission } from '../../rbac/require-permission.decorator';

function isAdminUser(user: any): boolean {
  const role = String(user?.roleName || '').toLowerCase();
  return role === 'ceo' || role === 'admin';
}

class CreateCommentDto {
  @IsString() body: string;
  @IsOptional() @Type(() => Number) @IsInt() projectId?: number;
}

@Injectable()
export class DiscussionsService {
  constructor(private prisma: PrismaService) {}

  private async getAssignedProjectIds(userId: number): Promise<number[]> {
    const projects = await this.prisma.project.findMany({
      where: {
        OR: [
          { ownerId: userId },
          { members: { some: { userId } } },
        ],
      },
      select: { id: true },
    });
    return projects.map((p) => p.id);
  }

  async list(req: any, q?: string, projectId?: number) {
    const admin = isAdminUser(req.user);
    const where: any = {};

    if (q) {
      where.body = { contains: q, mode: 'insensitive' };
    }

    if (admin) {
      if (projectId) where.projectId = projectId;
    } else {
      const assignedIds = await this.getAssignedProjectIds(req.user.id);
      if (projectId) {
        if (!assignedIds.includes(projectId)) {
          return [];
        }
        where.projectId = projectId;
      } else {
        if (!assignedIds.length) return [];
        where.projectId = { in: assignedIds };
      }
    }

    const rows = await this.prisma.discussionComment.findMany({
      where,
      include: {
        author: { select: { id: true, name: true } },
        project: { select: { id: true, name: true } },
      },
      orderBy: { createdAt: 'desc' },
    });

    return rows.map((r) => ({
      id: r.id,
      projectId: r.projectId,
      projectName: r.project?.name || 'General',
      authorName: r.author.name,
      body: r.body,
      createdAt: r.createdAt.toISOString(),
    }));
  }

  async create(req: any, dto: CreateCommentDto) {
    const admin = isAdminUser(req.user);
    if (!admin) {
      if (!dto.projectId) {
        throw new ForbiddenException('Please select an assigned project for your comment.');
      }
      const assignedIds = await this.getAssignedProjectIds(req.user.id);
      if (!assignedIds.includes(dto.projectId)) {
        throw new ForbiddenException('You can only post discussions on projects assigned to you.');
      }
    }

    const c = await this.prisma.discussionComment.create({
      data: {
        authorId: req.user.id,
        projectId: dto.projectId ?? null,
        body: dto.body.trim(),
      },
      include: {
        author: { select: { id: true, name: true } },
        project: { select: { id: true, name: true } },
      },
    });

    await this.prisma.activityLog.create({
      data: {
        actorId: req.user.id,
        actorName: req.user.name,
        action: c.project
          ? `posted a comment in ${c.project.name} discussion`
          : 'posted a comment in Discussions',
        entityType: 'Comment',
        entityId: c.id,
      },
    });

    return {
      id: c.id,
      projectId: c.projectId,
      projectName: c.project?.name || 'General',
      authorName: c.author.name,
      body: c.body,
      createdAt: c.createdAt.toISOString(),
    };
  }
}

@UseGuards(JwtAuthGuard, PermissionsGuard)
@Controller('discussions')
export class DiscussionsController {
  constructor(private discussions: DiscussionsService) {}

  @Get()
  @RequirePermission('discussions.view')
  list(@Req() req: any, @Query('q') q?: string, @Query('projectId') projectId?: string) {
    return this.discussions.list(req, q, projectId ? Number(projectId) : undefined);
  }

  @Post()
  @RequirePermission('discussions.edit')
  create(@Req() req: any, @Body() dto: CreateCommentDto) {
    return this.discussions.create(req, dto);
  }
}

@Module({ providers: [DiscussionsService], controllers: [DiscussionsController] })
export class DiscussionsModule {}
