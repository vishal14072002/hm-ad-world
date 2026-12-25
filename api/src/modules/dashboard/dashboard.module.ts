import { Controller, Get, Injectable, Module, Query, Req, UseGuards } from '@nestjs/common';
import { PrismaService } from '../../prisma/prisma.service';
import { JwtAuthGuard } from '../../auth/jwt-auth.guard';
import { PermissionsGuard } from '../../rbac/permissions.guard';
import { RequirePermission } from '../../rbac/require-permission.decorator';
import { ScopeService } from '../../rbac/scope.service';

@Injectable()
export class DashboardService {
  constructor(private prisma: PrismaService, private scope: ScopeService) {}

  async getDashboard(req: any, period = 'month') {
    const isAdmin = req.user?.role === 'CEO' || req.user?.role === 'Admin';
    const taskScope = await this.scope.getEffectiveScope(req.user, 'tasks.view');
    const issueScope = await this.scope.getEffectiveScope(req.user, 'issues.view');

    const projectWhere = isAdmin
      ? {}
      : {
          OR: [
            { ownerId: req.user.id },
            { members: { some: { userId: req.user.id } } },
          ],
        };

    const projects = await this.prisma.project.findMany({
      where: projectWhere,
      include: { tasks: { select: { status: true } } },
      orderBy: { dueDate: 'asc' },
    });

    const projectIds = projects.map((p) => p.id);

    const taskFilter =
      taskScope === 'none'
        ? null
        : await this.scope.buildUserFilter(req.user, taskScope, 'assigneeId');

    const tasks =
      taskFilter === null
        ? []
        : await this.prisma.task.findMany({
            where: {
              ...taskFilter,
              ...(isAdmin ? {} : { projectId: { in: projectIds } }),
            },
            include: { project: { select: { name: true } }, assignee: { select: { name: true } } },
            orderBy: { dueDate: 'asc' },
          });

    const issues =
      issueScope === 'none' && !isAdmin
        ? []
        : await this.prisma.issue.findMany({
            where: {
              status: { not: 'Resolved' },
              ...(isAdmin ? {} : { projectId: { in: projectIds } }),
            },
            include: { project: { select: { name: true } }, owner: { select: { name: true } } },
            orderBy: { reportedDate: 'desc' },
            take: 4,
          });

    const upcomingDeadlines = projects
      .filter((p) => p.status !== 'Completed')
      .slice(0, 5)
      .map((p) => {
        const done = p.tasks.filter((t) => t.status === 'Done').length;
        const progress = p.tasks.length ? Math.round((done / p.tasks.length) * 100) : 0;
        return {
          id: p.id,
          name: p.name,
          service: p.service,
          status: p.status,
          dueDate: p.dueDate.toISOString().slice(0, 10),
          progress,
        };
      });

    return {
      period,
      projectsOverview: {
        total: projects.length,
        inProgress: projects.filter((p) => p.status !== 'Planning' && p.status !== 'Completed').length,
        completed: projects.filter((p) => p.status === 'Completed').length,
        planning: projects.filter((p) => p.status === 'Planning').length,
      },
      doneVsOpenByProject: projects
        .map((p) => {
          const done = p.tasks.filter((t) => t.status === 'Done').length;
          return { projectName: p.name, done, open: p.tasks.length - done };
        })
        .filter((x) => x.done + x.open > 0),
      tasks: tasks.map((t) => ({
        id: t.id,
        title: t.title,
        projectName: t.project.name,
        assigneeName: t.assignee.name,
        status: t.status === 'ToDo' ? 'To Do' : t.status === 'InProgress' ? 'In Progress' : t.status,
        dueDate: t.dueDate.toISOString().slice(0, 10),
      })),
      upcomingDeadlines,
      openIssues: issues.map((i) => ({
        id: i.id,
        title: i.title,
        projectName: i.project.name,
        severity: i.severity,
        ownerName: i.owner.name,
      })),
    };
  }
}

@UseGuards(JwtAuthGuard, PermissionsGuard)
@Controller('dashboard')
export class DashboardController {
  constructor(private dashboard: DashboardService) {}

  @Get()
  @RequirePermission('dashboard.view')
  get(@Req() req: any, @Query('period') period?: string) {
    return this.dashboard.getDashboard(req, period);
  }
}

@Module({ providers: [DashboardService], controllers: [DashboardController] })
export class DashboardModule {}
