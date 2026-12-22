import { Controller, Get, Injectable, Module, Query, UseGuards } from '@nestjs/common';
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
}

@UseGuards(JwtAuthGuard, PermissionsGuard)
@Controller('activity')
export class ActivityController {
  constructor(private activity: ActivityService) {}

  @Get()
  @RequirePermission('activity.view')
  list(@Query('q') q?: string, @Query('actor') actor?: string, @Query('limit') limit?: string) {
    return this.activity.list(q, actor, limit ? Number(limit) : undefined);
  }
}

@Module({ providers: [ActivityService], controllers: [ActivityController] })
export class ActivityModule {}
