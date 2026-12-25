import { Controller, Get, Injectable, Module, Query, Req, UseGuards } from '@nestjs/common';
import { PrismaService } from '../../prisma/prisma.service';
import { JwtAuthGuard } from '../../auth/jwt-auth.guard';
import { PermissionsGuard } from '../../rbac/permissions.guard';
import { RequirePermission } from '../../rbac/require-permission.decorator';

@Injectable()
export class ActivityService {
  constructor(private prisma: PrismaService) {}

  async list(q?: string, actorName?: string, limit?: number) {
    return this.prisma.activityLog.findMany({
      where: {
        ...(q ? { OR: [{ action: { contains: q, mode: 'insensitive' } }, { actorName: { contains: q, mode: 'insensitive' } }] } : {}),
        ...(actorName ? { actorName } : {}),
      },
      orderBy: { createdAt: 'desc' },
      take: Math.min(100, Math.max(1, limit || 100)),
    });
  }

  private parseSince(raw?: string): Date {
    if (raw) {
      const d = new Date(raw);
      if (!Number.isNaN(d.getTime())) return d;
    }
    // Default lookback: last 7 days for first-time viewers
    return new Date(Date.now() - 7 * 24 * 60 * 60 * 1000);
  }

  async unreadSummary(
    req: any,
    since: {
      projects?: string;
      files?: string;
      discussions?: string;
      tasks?: string;
      issues?: string;
    },
  ) {
    const userId: number = req.user.id;
    const isAdmin = req.user.role === 'CEO' || req.user.role === 'Admin';

    const projectWhere = isAdmin
      ? {}
      : {
          OR: [{ ownerId: userId }, { members: { some: { userId } } }],
        };

    const userProjects = await this.prisma.project.findMany({
      where: projectWhere,
      select: { id: true },
    });
    const projectIds = userProjects.map((p) => p.id);

    const projectScopeFilter = isAdmin ? {} : { projectId: { in: projectIds } };
    const discussionScopeFilter = isAdmin
      ? {}
      : {
          OR: [{ projectId: { in: projectIds } }, { projectId: null }],
        };

    const [projects, files, discussions, tasks, issues] = await Promise.all([
      this.prisma.project.count({
        where: {
          ...projectWhere,
          createdAt: { gt: this.parseSince(since.projects) },
          NOT: { createdBy: userId },
        },
      }),
      projectIds.length || isAdmin
        ? this.prisma.fileAsset.count({
            where: {
              ...projectScopeFilter,
              createdAt: { gt: this.parseSince(since.files) },
              uploadedBy: { not: userId },
            },
          })
        : Promise.resolve(0),
      this.prisma.discussionComment.count({
        where: {
          ...discussionScopeFilter,
          createdAt: { gt: this.parseSince(since.discussions) },
          authorId: { not: userId },
        },
      }),
      projectIds.length || isAdmin
        ? this.prisma.task.count({
            where: {
              ...projectScopeFilter,
              createdAt: { gt: this.parseSince(since.tasks) },
              NOT: { createdBy: userId },
            },
          })
        : Promise.resolve(0),
      projectIds.length || isAdmin
        ? this.prisma.issue.count({
            where: {
              ...projectScopeFilter,
              createdAt: { gt: this.parseSince(since.issues) },
              NOT: { createdBy: userId },
            },
          })
        : Promise.resolve(0),
    ]);

    return { projects, files, discussions, tasks, issues };
  }
}

@UseGuards(JwtAuthGuard, PermissionsGuard)
@Controller('activity')
export class ActivityController {
  constructor(private activity: ActivityService) {}

  @Get('summary')
  summary(
    @Req() req: any,
    @Query('projectsSince') projectsSince?: string,
    @Query('filesSince') filesSince?: string,
    @Query('discussionsSince') discussionsSince?: string,
    @Query('tasksSince') tasksSince?: string,
    @Query('issuesSince') issuesSince?: string,
  ) {
    return this.activity.unreadSummary(req, {
      projects: projectsSince,
      files: filesSince,
      discussions: discussionsSince,
      tasks: tasksSince,
      issues: issuesSince,
    });
  }

  @Get()
  @RequirePermission('activity.view')
  list(@Query('q') q?: string, @Query('actor') actor?: string, @Query('limit') limit?: string) {
    return this.activity.list(q, actor, limit ? Number(limit) : undefined);
  }
}

@Module({ providers: [ActivityService], controllers: [ActivityController] })
export class ActivityModule {}
