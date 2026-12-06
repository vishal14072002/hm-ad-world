import { Body, Controller, Delete, Get, Injectable, Module, Param, ParseIntPipe, Patch, Post, Query, Req, UseGuards } from '@nestjs/common';
import { Type } from 'class-transformer';
import { TaskPriority, TaskStatus } from '@prisma/client';
import { IsDateString, IsEnum, IsInt, IsOptional, IsString } from 'class-validator';
import { PrismaService } from '../../prisma/prisma.service';
import { JwtAuthGuard } from '../../auth/jwt-auth.guard';
import { PermissionsGuard } from '../../rbac/permissions.guard';
import { RequirePermission } from '../../rbac/require-permission.decorator';
import { ScopeService } from '../../rbac/scope.service';

const statusToLabel = (s: TaskStatus) => (s === 'ToDo' ? 'To Do' : s === 'InProgress' ? 'In Progress' : s);
const labelToStatus = (s?: string): TaskStatus | undefined => {
  if (!s) return undefined;
  if (s === 'To Do' || s === 'ToDo') return 'ToDo';
  if (s === 'In Progress' || s === 'InProgress') return 'InProgress';
  if (s === 'Review') return 'Review';
  if (s === 'Done') return 'Done';
  return undefined;
};

export class CreateTaskDto {
  @IsString() title: string;
  @Type(() => Number) @IsInt() projectId: number;
  @Type(() => Number) @IsInt() assigneeId: number;
  @IsOptional() @IsEnum(TaskPriority) priority?: TaskPriority;
  @IsOptional() @IsString() status?: string;
  @IsDateString() dueDate: string;
}

export class UpdateTaskDto {
  @IsOptional() @IsString() title?: string;
  @IsOptional() @Type(() => Number) @IsInt() projectId?: number;
  @IsOptional() @Type(() => Number) @IsInt() assigneeId?: number;
  @IsOptional() @IsEnum(TaskPriority) priority?: TaskPriority;
  @IsOptional() @IsString() status?: string;
  @IsOptional() @IsDateString() dueDate?: string;
}

@Injectable()
export class TasksService {
  constructor(private prisma: PrismaService, private scope: ScopeService) {}

  async list(req: any, query: any) {
    const scopeFilter = await this.scope.buildUserFilter(req.user, req.permissionScope, 'assigneeId');
    const statusEnum = labelToStatus(query.status);
    const page = Math.max(1, parseInt(query.page || '1', 10));
    const limit = Math.min(100, Math.max(1, parseInt(query.limit || '100', 10)));

    const where: any = {
      ...scopeFilter,
      ...(query.q ? { title: { contains: query.q, mode: 'insensitive' } } : {}),
      ...(query.projectId ? { projectId: Number(query.projectId) } : {}),
      ...(query.assigneeId ? { assigneeId: Number(query.assigneeId) } : {}),
      ...(query.priority ? { priority: query.priority } : {}),
      ...(statusEnum ? { status: statusEnum } : {}),
      ...(query.from ? { dueDate: { gte: new Date(query.from) } } : {}),
      ...(query.to ? { dueDate: { lte: new Date(query.to) } } : {}),
    };

    const [items, total] = await Promise.all([
      this.prisma.task.findMany({
        where,
        include: {
          project: { select: { id: true, name: true } },
          assignee: { select: { id: true, name: true } },
        },
        orderBy: [{ dueDate: 'asc' }, { createdAt: 'desc' }],
        skip: (page - 1) * limit,
        take: limit,
      }),
      this.prisma.task.count({ where }),
    ]);

    return {
      items: items.map((t) => ({
        id: t.id,
        title: t.title,
        projectId: t.projectId,
        projectName: t.project.name,
        assigneeId: t.assigneeId,
        assigneeName: t.assignee.name,
        priority: t.priority,
        status: statusToLabel(t.status),
        dueDate: t.dueDate.toISOString().slice(0, 10),
      })),
      total,
      page,
      limit,
    };
  }

  private async recalculateProjectProgress(projectId: number) {
    const [total, done] = await Promise.all([
      this.prisma.task.count({ where: { projectId } }),
      this.prisma.task.count({ where: { projectId, status: 'Done' } }),
    ]);
    const progress = total > 0 ? Math.round((done / total) * 100) : 0;
    await this.prisma.project.update({ where: { id: projectId }, data: { progress } });
  }

  async create(req: any, dto: CreateTaskDto) {
    const task = await this.prisma.task.create({
      data: {
        title: dto.title,
        projectId: dto.projectId,
        assigneeId: dto.assigneeId,
        priority: dto.priority ?? 'Medium',
        status: labelToStatus(dto.status) ?? 'ToDo',
        dueDate: new Date(dto.dueDate),
        createdBy: req.user.id,
      },
      include: { project: true, assignee: true },
    });
    await this.recalculateProjectProgress(task.projectId);
    await this.prisma.activityLog.create({
      data: { actorId: req.user.id, actorName: req.user.name, action: `created task “${task.title}”`, entityType: 'Task', entityId: task.id },
    });
    return {
      id: task.id,
      title: task.title,
      projectId: task.projectId,
      projectName: task.project.name,
      assigneeId: task.assigneeId,
      assigneeName: task.assignee.name,
      priority: task.priority,
      status: statusToLabel(task.status),
      dueDate: task.dueDate.toISOString().slice(0, 10),
    };
  }

  async update(req: any, id: number, dto: UpdateTaskDto) {
    const data: any = { ...dto };
    if (dto.status) data.status = labelToStatus(dto.status);
    if (dto.dueDate) data.dueDate = new Date(dto.dueDate);
    const existing = await this.prisma.task.findUnique({ where: { id }, select: { projectId: true } });
    const updated = await this.prisma.task.update({
      where: { id },
      data,
      include: { project: true, assignee: true },
    });
    await this.recalculateProjectProgress(updated.projectId);
    if (existing && existing.projectId !== updated.projectId) {
      await this.recalculateProjectProgress(existing.projectId);
    }
    if (dto.status) {
      await this.prisma.activityLog.create({
        data: {
          actorId: req.user.id,
          actorName: req.user.name,
          action: `moved “${updated.title}” to ${statusToLabel(updated.status)}`,
          entityType: 'Task',
          entityId: updated.id,
        },
      });
    }
    return {
      id: updated.id,
      title: updated.title,
      projectId: updated.projectId,
      projectName: updated.project.name,
      assigneeId: updated.assigneeId,
      assigneeName: updated.assignee.name,
      priority: updated.priority,
      status: statusToLabel(updated.status),
      dueDate: updated.dueDate.toISOString().slice(0, 10),
    };
  }

  async remove(id: number) {
    const deleted = await this.prisma.task.delete({ where: { id } });
    await this.recalculateProjectProgress(deleted.projectId);
    return { ok: true };
  }
}

@UseGuards(JwtAuthGuard, PermissionsGuard)
@Controller('tasks')
export class TasksController {
  constructor(private tasks: TasksService) {}

  @Get()
  @RequirePermission('tasks.view')
  list(@Req() req: any, @Query() query: any) {
    return this.tasks.list(req, query);
  }

  @Post()
  @RequirePermission('tasks.edit')
  create(@Req() req: any, @Body() dto: CreateTaskDto) {
    return this.tasks.create(req, dto);
  }

  @Patch(':id')
  @RequirePermission('tasks.edit')
  update(@Req() req: any, @Param('id', ParseIntPipe) id: number, @Body() dto: UpdateTaskDto) {
    return this.tasks.update(req, id, dto);
  }

  @Delete(':id')
  @RequirePermission('tasks.edit')
  remove(@Param('id', ParseIntPipe) id: number) {
    return this.tasks.remove(id);
  }
}

@Module({
  providers: [TasksService],
  controllers: [TasksController],
})
export class TasksModule {}
