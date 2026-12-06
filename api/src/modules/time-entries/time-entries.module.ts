import { Body, Controller, Get, Injectable, Module, Post, Query, Req, UseGuards } from '@nestjs/common';
import { IsDateString, IsInt, IsNumber, IsOptional, IsString, Max, Min } from 'class-validator';
import { Type } from 'class-transformer';
import { PrismaService } from '../../prisma/prisma.service';
import { JwtAuthGuard } from '../../auth/jwt-auth.guard';
import { PermissionsGuard } from '../../rbac/permissions.guard';
import { RequirePermission } from '../../rbac/require-permission.decorator';
import { ScopeService } from '../../rbac/scope.service';

export class CreateTimeEntryDto {
  @Type(() => Number) @IsInt() projectId: number;
  @IsOptional() @Type(() => Number) @IsInt() taskId?: number;
  @IsDateString() workDate: string;
  @IsNumber() @Min(0.25) @Max(24) hours: number;
  @IsOptional() @IsString() notes?: string;
}

@Injectable()
export class TimeEntriesService {
  constructor(private prisma: PrismaService, private scope: ScopeService) {}

  async getTimesheet(req: any, userIdFilter?: number) {
    const scopeFilter = await this.scope.buildUserFilter(req.user, req.permissionScope, 'userId');
    const entries = await this.prisma.timeEntry.findMany({
      where: {
        ...scopeFilter,
        ...(userIdFilter ? { userId: userIdFilter } : {}),
      },
      include: { user: { select: { id: true, name: true } } },
      orderBy: { workDate: 'asc' },
    });

    const byUser = new Map<number, { userId: number; userName: string; days: number[]; total: number }>();
    for (const e of entries) {
      if (!byUser.has(e.userId)) {
        byUser.set(e.userId, { userId: e.userId, userName: e.user.name, days: [0, 0, 0, 0, 0], total: 0 });
      }
      const row = byUser.get(e.userId)!;
      const dow = e.workDate.getUTCDay(); // 1=Mon..5=Fri
      const idx = dow >= 1 && dow <= 5 ? dow - 1 : 0;
      const hrs = Number(e.hours);
      row.days[idx] += hrs;
      row.total += hrs;
    }
    return Array.from(byUser.values());
  }

  async logTime(req: any, dto: CreateTimeEntryDto) {
    return this.prisma.timeEntry.create({
      data: {
        userId: req.user.id,
        projectId: dto.projectId,
        taskId: dto.taskId,
        workDate: new Date(dto.workDate),
        hours: dto.hours,
        notes: dto.notes,
        createdBy: req.user.id,
      },
    });
  }
}

@UseGuards(JwtAuthGuard, PermissionsGuard)
@Controller('time-entries')
export class TimeEntriesController {
  constructor(private service: TimeEntriesService) {}

  @Get()
  @RequirePermission('time.view')
  list(@Req() req: any, @Query('userId') userId?: string) {
    return this.service.getTimesheet(req, userId ? Number(userId) : undefined);
  }

  @Post()
  @RequirePermission('time.edit')
  create(@Req() req: any, @Body() dto: CreateTimeEntryDto) {
    return this.service.logTime(req, dto);
  }
}

@Module({ providers: [TimeEntriesService], controllers: [TimeEntriesController] })
export class TimeEntriesModule {}
