import { Body, Controller, Get, Injectable, Module, Param, ParseIntPipe, Patch, Post, Query, Req, UseGuards } from '@nestjs/common';
import { Type } from 'class-transformer';
import { MilestoneStatus } from '@prisma/client';
import { IsDateString, IsEnum, IsInt, IsOptional, IsString } from 'class-validator';
import { PrismaService } from '../../prisma/prisma.service';
import { JwtAuthGuard } from '../../auth/jwt-auth.guard';
import { PermissionsGuard } from '../../rbac/permissions.guard';
import { RequirePermission } from '../../rbac/require-permission.decorator';

export class CreateMilestoneDto {
  @IsString() title: string;
  @Type(() => Number) @IsInt() projectId: number;
  @IsDateString() dueDate: string;
  @IsOptional() @IsEnum(MilestoneStatus) status?: MilestoneStatus;
}

@Injectable()
export class MilestonesService {
  constructor(private prisma: PrismaService) {}

  async list(query: any) {
    const items = await this.prisma.milestone.findMany({
      where: {
        ...(query.q ? { title: { contains: query.q, mode: 'insensitive' } } : {}),
        ...(query.projectId ? { projectId: Number(query.projectId) } : {}),
        ...(query.status ? { status: query.status === 'At Risk' ? 'AtRisk' : query.status } : {}),
      },
      include: { project: { select: { id: true, name: true } } },
      orderBy: { dueDate: 'asc' },
    });
    return items.map((m) => ({
      id: m.id,
      title: m.title,
      projectId: m.projectId,
      projectName: m.project.name,
      dueDate: m.dueDate.toISOString().slice(0, 10),
      status: m.status === 'AtRisk' ? 'At Risk' : m.status,
    }));
  }

  async create(req: any, dto: CreateMilestoneDto) {
    return this.prisma.milestone.create({
      data: {
        title: dto.title,
        projectId: dto.projectId,
        dueDate: new Date(dto.dueDate),
        status: dto.status ?? 'Upcoming',
        createdBy: req.user.id,
      },
    });
  }

  async updateStatus(id: number, status: MilestoneStatus) {
    return this.prisma.milestone.update({ where: { id }, data: { status } });
  }
}

@UseGuards(JwtAuthGuard, PermissionsGuard)
@Controller('milestones')
export class MilestonesController {
  constructor(private milestones: MilestonesService) {}

  @Get()
  @RequirePermission('milestones.view')
  list(@Query() query: any) {
    return this.milestones.list(query);
  }

  @Post()
  @RequirePermission('milestones.edit')
  create(@Req() req: any, @Body() dto: CreateMilestoneDto) {
    return this.milestones.create(req, dto);
  }

  @Patch(':id')
  @RequirePermission('milestones.edit')
  update(@Param('id', ParseIntPipe) id: number, @Body('status') status: MilestoneStatus) {
    return this.milestones.updateStatus(id, status);
  }
}

@Module({ providers: [MilestonesService], controllers: [MilestonesController] })
export class MilestonesModule {}
