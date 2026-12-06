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
    const taskScope = await this.scope.getEffectiveScope(req.user, 'tasks.view');
    const taskFilter = await this.scope.buildUserFilter(req.user, taskScope, 'assigneeId');

    const [projects, tasks, milestones, issues] = await Promise.all([
      this.prisma.project.findMany({ include: { tasks: { select: { status: true } } } }),
      this.prisma.task.findMany({
        where: taskFilter,
        include: { project: { select: { name: true } }, assignee: { select: { name: true } } },
        orderBy: { dueDate: 'asc' },
      }),
      this.prisma.milestone.findMany({
        where: { status: { not: 'Reached' } },
        include: { project: { select: { name: true } } },
        orderBy: { dueDate: 'asc' },
      }),
      this.prisma.issue.findMany({
        where: { status: { not: 'Resolved' } },
        include: { project: { select: { name: true } }, owner: { select: { name: true } } },
        orderBy: { reportedDate: 'desc' },
        take: 4,
      }),
    ]);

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
      milestones: milestones.map((m) => ({
        id: m.id,
        title: m.title,
        projectName: m.project.name,
        dueDate: m.dueDate.toISOString().slice(0, 10),
        status: m.status === 'AtRisk' ? 'At Risk' : m.status,
      })),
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
