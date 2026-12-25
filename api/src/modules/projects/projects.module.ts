import {
  BadRequestException,
  Body,
  Controller,
  Delete,
  Get,
  Injectable,
  Module,
  Param,
  ParseIntPipe,
  Patch,
  Post,
  Query,
  Req,
  UseGuards,
} from '@nestjs/common';
import { Type } from 'class-transformer';
import { ClientType, ProjectService as ProjectServiceEnum } from '@prisma/client';
import { IsArray, IsDateString, IsEnum, IsInt, IsOptional, IsString, Max, Min } from 'class-validator';
import { PrismaService } from '../../prisma/prisma.service';
import { JwtAuthGuard } from '../../auth/jwt-auth.guard';
import { PermissionsGuard } from '../../rbac/permissions.guard';
import { RequirePermission } from '../../rbac/require-permission.decorator';
import { ScopeService } from '../../rbac/scope.service';

export function isAdminUser(user: any): boolean {
  const role = String(user?.roleName || '').toLowerCase();
  return role === 'ceo' || role === 'admin';
}

function getTodayDateString(): string {
  // Use IST (Asia/Kolkata) YYYY-MM-DD so server UTC midnight doesn't block valid local dates
  return new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Kolkata' });
}

export class CreateProjectDto {
  @IsString() name: string;
  @Type(() => Number) @IsInt() ownerId: number;
  @IsOptional() @IsEnum(ClientType) clientType?: ClientType;
  @IsOptional() @IsEnum(ProjectServiceEnum) service?: ProjectServiceEnum;
  @IsOptional() @IsString() status?: string;
  @IsDateString() startDate: string;
  @IsDateString() dueDate: string;
  @IsOptional() @Type(() => Number) @IsInt() @Min(0) budgetRupees?: number;
  @IsOptional() @IsArray() @Type(() => Number) @IsInt({ each: true }) memberIds?: number[];
}

export class UpdateProjectDto {
  @IsOptional() @IsString() name?: string;
  @IsOptional() @Type(() => Number) @IsInt() ownerId?: number;
  @IsOptional() @IsEnum(ClientType) clientType?: ClientType;
  @IsOptional() @IsEnum(ProjectServiceEnum) service?: ProjectServiceEnum;
  @IsOptional() @IsString() status?: string;
  @IsOptional() @IsDateString() startDate?: string;
  @IsOptional() @IsDateString() dueDate?: string;
  @IsOptional() @IsInt() @Min(0) @Max(100) progress?: number;
  @IsOptional() @Type(() => Number) @IsInt() @Min(0) budgetRupees?: number;
  @IsOptional() @IsArray() @Type(() => Number) @IsInt({ each: true }) memberIds?: number[];
}

export class AddProjectMemberDto {
  @Type(() => Number) @IsInt() userId: number;
  @IsOptional() @IsString() roleInProject?: string;
}

@Injectable()
export class ProjectsService {
  constructor(private prisma: PrismaService, private scope: ScopeService) {}

  private formatStatus(status: string): string {
    if (status === 'OnHold') return 'On Hold';
    if (status === 'AtRisk') return 'At Risk';
    return status;
  }

  private mapProject(p: any, showBudget: boolean) {
    const out: any = {
      id: p.id,
      name: p.name,
      ownerId: p.ownerId,
      ownerName: p.owner.name,
      clientType: p.clientType,
      service: p.service,
      status: this.formatStatus(p.status),
      progress: p.progress,
      startDate: p.startDate.toISOString().slice(0, 10),
      dueDate: p.dueDate.toISOString().slice(0, 10),
      members: (p.members || []).map((m: any) => ({
        userId: m.userId,
        name: m.user.name,
        email: m.user.email,
        jobTitle: m.user.jobTitle,
        roleInProject: m.roleInProject,
      })),
    };
    if (showBudget) {
      out.budgetRupees = Number(p.budgetPaise / BigInt(100));
    }
    return out;
  }

  private readonly defaultInclude = {
    owner: { select: { id: true, name: true } },
    members: {
      include: {
        user: { select: { id: true, name: true, email: true, jobTitle: true } },
      },
      orderBy: { userId: 'asc' as const },
    },
  };

  async list(req: any, query: any) {
    const scopeFilter = await this.scope.buildUserFilter(req.user, req.permissionScope, 'ownerId');
    const page = Math.max(1, parseInt(query.page || '1', 10));
    const limit = Math.min(100, Math.max(1, parseInt(query.limit || '50', 10)));
    const admin = isAdminUser(req.user);

    const statusQuery = query.status === 'On Hold' ? ['On Hold', 'OnHold'] : query.status === 'At Risk' ? ['At Risk', 'AtRisk'] : query.status ? [query.status] : null;

    const userScope = admin
      ? {}
      : req.permissionScope === 'all'
      ? {}
      : {
          OR: [
            scopeFilter,
            { members: { some: { userId: req.user.id } } },
          ],
        };

    const where: any = {
      ...userScope,
      ...(query.q ? { name: { contains: query.q, mode: 'insensitive' } } : {}),
      ...(statusQuery ? { status: { in: statusQuery } } : {}),
      ...(query.clientType ? { clientType: query.clientType } : {}),
      ...(query.service ? { service: query.service } : {}),
      ...(query.ownerId ? { ownerId: Number(query.ownerId) } : {}),
      ...(query.from ? { dueDate: { gte: new Date(query.from) } } : {}),
      ...(query.to ? { startDate: { lte: new Date(query.to) } } : {}),
    };

    const [items, total] = await Promise.all([
      this.prisma.project.findMany({
        where,
        include: this.defaultInclude,
        orderBy: { createdAt: 'desc' },
        skip: (page - 1) * limit,
        take: limit,
      }),
      this.prisma.project.count({ where }),
    ]);

    return {
      items: items.map((p) => this.mapProject(p, admin)),
      total,
      page,
      limit,
    };
  }

  async create(req: any, dto: CreateProjectDto) {
    const admin = isAdminUser(req.user);
    const today = getTodayDateString();
    const startStr = dto.startDate.slice(0, 10);
    const dueStr = dto.dueDate.slice(0, 10);

    if (startStr < today) {
      throw new BadRequestException(`Project start date must be today (${today}) or later.`);
    }
    if (dueStr < startStr) {
      throw new BadRequestException('Due date must be on or after the start date.');
    }

    const budgetPaise = admin && dto.budgetRupees ? BigInt(dto.budgetRupees) * BigInt(100) : BigInt(0);

    const project = await this.prisma.project.create({
      data: {
        name: dto.name.trim(),
        ownerId: dto.ownerId,
        clientType: dto.clientType ?? 'OneTime',
        service: dto.service ?? 'Website',
        status: dto.status?.trim() || 'Planning',
        startDate: new Date(startStr),
        dueDate: new Date(dueStr),
        budgetPaise,
        createdBy: req.user.id,
        ...(dto.memberIds?.length
          ? {
              members: {
                create: Array.from(new Set(dto.memberIds)).map((userId) => ({
                  userId,
                  roleInProject: 'Contributor',
                })),
              },
            }
          : {}),
      },
      include: this.defaultInclude,
    });

    await this.prisma.activityLog.create({
      data: {
        actorId: req.user.id,
        actorName: req.user.name,
        action: `created project ${project.name}`,
        entityType: 'Project',
        entityId: project.id,
      },
    });

    return this.mapProject(project, admin);
  }

  async update(req: any, id: number, dto: UpdateProjectDto) {
    const admin = isAdminUser(req.user);
    const data: any = { ...dto };
    if (dto.name !== undefined) data.name = dto.name.trim();
    if (dto.startDate) data.startDate = new Date(dto.startDate.slice(0, 10));
    if (dto.dueDate) data.dueDate = new Date(dto.dueDate.slice(0, 10));
    if (dto.startDate && dto.dueDate && dto.dueDate.slice(0, 10) < dto.startDate.slice(0, 10)) {
      throw new BadRequestException('Due date must be on or after the start date.');
    }

    // Only Admin can modify budget
    delete data.budgetRupees;
    delete data.memberIds;
    if (admin && dto.budgetRupees !== undefined) {
      data.budgetPaise = BigInt(dto.budgetRupees) * BigInt(100);
    }

    if (dto.memberIds !== undefined) {
      const nextIds = Array.from(new Set(dto.memberIds.map(Number).filter((n) => n > 0)));
      const existing = await this.prisma.projectMember.findMany({ where: { projectId: id } });
      const existingIds = new Set(existing.map((m) => m.userId));
      const toRemove = existing.filter((m) => !nextIds.includes(m.userId)).map((m) => m.userId);
      const toAdd = nextIds.filter((uid) => !existingIds.has(uid));

      if (toRemove.length) {
        await this.prisma.projectMember.deleteMany({
          where: { projectId: id, userId: { in: toRemove } },
        });
      }
      if (toAdd.length) {
        await this.prisma.projectMember.createMany({
          data: toAdd.map((userId) => ({ projectId: id, userId, roleInProject: 'Contributor' })),
          skipDuplicates: true,
        });
      }
    }

    const p = await this.prisma.project.update({
      where: { id },
      data,
      include: this.defaultInclude,
    });

    return this.mapProject(p, admin);
  }

  async remove(id: number) {
    await this.prisma.project.delete({ where: { id } });
    return { ok: true };
  }

  async listMembers(projectId: number) {
    const members = await this.prisma.projectMember.findMany({
      where: { projectId },
      include: { user: { select: { id: true, name: true, email: true, jobTitle: true } } },
      orderBy: { userId: 'asc' },
    });
    return members.map((m) => ({
      userId: m.userId,
      name: m.user.name,
      email: m.user.email,
      jobTitle: m.user.jobTitle,
      roleInProject: m.roleInProject,
    }));
  }

  async addMember(req: any, projectId: number, dto: AddProjectMemberDto) {
    const [project, user] = await Promise.all([
      this.prisma.project.findUniqueOrThrow({ where: { id: projectId } }),
      this.prisma.user.findUniqueOrThrow({ where: { id: dto.userId } }),
    ]);

    const roleInProject = dto.roleInProject?.trim() || 'Contributor';
    const member = await this.prisma.projectMember.upsert({
      where: { projectId_userId: { projectId, userId: dto.userId } },
      create: { projectId, userId: dto.userId, roleInProject },
      update: { roleInProject },
      include: { user: { select: { id: true, name: true, email: true, jobTitle: true } } },
    });

    await this.prisma.activityLog.create({
      data: {
        actorId: req.user.id,
        actorName: req.user.name,
        action: `added ${user.name} (${roleInProject}) to project ${project.name}`,
        entityType: 'Project',
        entityId: project.id,
      },
    });

    return {
      userId: member.userId,
      name: member.user.name,
      email: member.user.email,
      jobTitle: member.user.jobTitle,
      roleInProject: member.roleInProject,
    };
  }

  async removeMember(req: any, projectId: number, userId: number) {
    const [project, user] = await Promise.all([
      this.prisma.project.findUniqueOrThrow({ where: { id: projectId } }),
      this.prisma.user.findUnique({ where: { id: userId }, select: { name: true } }),
    ]);

    await this.prisma.projectMember.deleteMany({
      where: { projectId, userId },
    });

    await this.prisma.activityLog.create({
      data: {
        actorId: req.user.id,
        actorName: req.user.name,
        action: `removed ${user?.name || 'member'} from project ${project.name}`,
        entityType: 'Project',
        entityId: project.id,
      },
    });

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
  update(@Req() req: any, @Param('id', ParseIntPipe) id: number, @Body() dto: UpdateProjectDto) {
    return this.projects.update(req, id, dto);
  }

  @Delete(':id')
  @RequirePermission('projects.edit')
  remove(@Param('id', ParseIntPipe) id: number) {
    return this.projects.remove(id);
  }

  @Get(':id/members')
  @RequirePermission('projects.view')
  listMembers(@Param('id', ParseIntPipe) id: number) {
    return this.projects.listMembers(id);
  }

  @Post(':id/members')
  @RequirePermission('projects.edit')
  addMember(@Req() req: any, @Param('id', ParseIntPipe) id: number, @Body() dto: AddProjectMemberDto) {
    return this.projects.addMember(req, id, dto);
  }

  @Delete(':id/members/:userId')
  @RequirePermission('projects.edit')
  removeMember(
    @Req() req: any,
    @Param('id', ParseIntPipe) id: number,
    @Param('userId', ParseIntPipe) userId: number,
  ) {
    return this.projects.removeMember(req, id, userId);
  }
}

@Module({
  providers: [ProjectsService],
  controllers: [ProjectsController],
})
export class ProjectsModule {}
