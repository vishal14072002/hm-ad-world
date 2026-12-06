import { Body, Controller, Delete, Get, Injectable, Module, Param, ParseIntPipe, Patch, Post, Query, Req, UseGuards } from '@nestjs/common';
import { Type } from 'class-transformer';
import { ProjectStatus } from '@prisma/client';
import { IsDateString, IsEnum, IsInt, IsOptional, IsString, Max, Min } from 'class-validator';
import { PrismaService } from '../../prisma/prisma.service';
import { JwtAuthGuard } from '../../auth/jwt-auth.guard';
import { PermissionsGuard } from '../../rbac/permissions.guard';
import { RequirePermission } from '../../rbac/require-permission.decorator';
import { ScopeService } from '../../rbac/scope.service';

export class CreateProjectDto {
  @IsString() name: string;
  @Type(() => Number) @IsInt() ownerId: number;
  @IsOptional() @IsEnum(ProjectStatus) status?: ProjectStatus;
  @IsDateString() startDate: string;
  @IsDateString() dueDate: string;
  @IsInt() @Min(1) budgetRupees: number;
}

export class UpdateProjectDto {
  @IsOptional() @IsString() name?: string;
  @IsOptional() @Type(() => Number) @IsInt() ownerId?: number;
  @IsOptional() @IsEnum(ProjectStatus) status?: ProjectStatus;
  @IsOptional() @IsDateString() startDate?: string;
  @IsOptional() @IsDateString() dueDate?: string;
  @IsOptional() @IsInt() @Min(0) @Max(100) progress?: number;
  @IsOptional() @IsInt() @Min(1) budgetRupees?: number;
}

@Injectable()
export class ProjectsService {
  constructor(private prisma: PrismaService, private scope: ScopeService) {}

  async list(req: any, query: any) {
    const scopeFilter = await this.scope.buildUserFilter(req.user, req.permissionScope, 'ownerId');
    const page = Math.max(1, parseInt(query.page || '1', 10));
    const limit = Math.min(100, Math.max(1, parseInt(query.limit || '50', 10)));

    const where: any = {
      ...scopeFilter,
      ...(query.q ? { name: { contains: query.q, mode: 'insensitive' } } : {}),
      ...(query.status ? { status: query.status } : {}),
      ...(query.ownerId ? { ownerId: Number(query.ownerId) } : {}),
      ...(query.from ? { dueDate: { gte: new Date(query.from) } } : {}),
      ...(query.to ? { startDate: { lte: new Date(query.to) } } : {}),
    };

    const [items, total] = await Promise.all([
      this.prisma.project.findMany({
        where,
        include: { owner: { select: { id: true, name: true } } },
        orderBy: { createdAt: 'desc' },
        skip: (page - 1) * limit,
        take: limit,
      }),
      this.prisma.project.count({ where }),
    ]);

    return {
      items: items.map((p) => ({
        id: p.id,
        name: p.name,
        ownerId: p.ownerId,
        ownerName: p.owner.name,
        status: p.status === 'OnHold' ? 'On Hold' : p.status === 'AtRisk' ? 'At Risk' : p.status,
        progress: p.progress,
        startDate: p.startDate.toISOString().slice(0, 10),
        dueDate: p.dueDate.toISOString().slice(0, 10),
        budgetRupees: Number(p.budgetPaise / BigInt(100)),
      })),
      total,
      page,
      limit,
    };
  }

  async create(req: any, dto: CreateProjectDto) {
    const project = await this.prisma.project.create({
      data: {
        name: dto.name,
        ownerId: dto.ownerId,
        status: dto.status ?? 'Planning',
        startDate: new Date(dto.startDate),
        dueDate: new Date(dto.dueDate),
        budgetPaise: BigInt(dto.budgetRupees) * BigInt(100),
        createdBy: req.user.id,
      },
      include: { owner: { select: { id: true, name: true } } },
    });
    await this.prisma.activityLog.create({
      data: { actorId: req.user.id, actorName: req.user.name, action: `created project ${project.name}`, entityType: 'Project', entityId: project.id },
    });
    return {
      id: project.id,
      name: project.name,
      ownerId: project.ownerId,
      ownerName: project.owner.name,
      status: project.status,
      progress: project.progress,
      startDate: project.startDate.toISOString().slice(0, 10),
      dueDate: project.dueDate.toISOString().slice(0, 10),
      budgetRupees: Number(project.budgetPaise / BigInt(100)),
    };
  }

  async update(id: number, dto: UpdateProjectDto) {
    const data: any = { ...dto };
    if (dto.startDate) data.startDate = new Date(dto.startDate);
    if (dto.dueDate) data.dueDate = new Date(dto.dueDate);
    if (dto.budgetRupees !== undefined) {
      data.budgetPaise = BigInt(dto.budgetRupees) * BigInt(100);
      delete data.budgetRupees;
    }
    const p = await this.prisma.project.update({
      where: { id },
      data,
      include: { owner: { select: { id: true, name: true } } },
    });
    return {
      id: p.id,
      name: p.name,
      ownerId: p.ownerId,
      ownerName: p.owner.name,
      status: p.status === 'OnHold' ? 'On Hold' : p.status === 'AtRisk' ? 'At Risk' : p.status,
      progress: p.progress,
      startDate: p.startDate.toISOString().slice(0, 10),
      dueDate: p.dueDate.toISOString().slice(0, 10),
      budgetRupees: Number(p.budgetPaise / BigInt(100)),
    };
  }

  async remove(id: number) {
    await this.prisma.project.delete({ where: { id } });
    return { ok: true };
  }
}

@UseGuards(JwtAuthGuard, PermissionsGuard)
@Controller('projects')
export class ProjectsController {
  constructor(private projects: ProjectsService) {}

  @Get()
  @RequirePermission('projects.view')
  list(@Req() req: any, @Query() query: any) {
    return this.projects.list(req, query);
  }

  @Post()
  @RequirePermission('projects.edit')
  create(@Req() req: any, @Body() dto: CreateProjectDto) {
    return this.projects.create(req, dto);
  }

  @Patch(':id')
  @RequirePermission('projects.edit')
  update(@Param('id', ParseIntPipe) id: number, @Body() dto: UpdateProjectDto) {
    return this.projects.update(id, dto);
  }

  @Delete(':id')
  @RequirePermission('projects.edit')
  remove(@Param('id', ParseIntPipe) id: number) {
    return this.projects.remove(id);
  }
}

@Module({
  providers: [ProjectsService],
  controllers: [ProjectsController],
})
export class ProjectsModule {}
