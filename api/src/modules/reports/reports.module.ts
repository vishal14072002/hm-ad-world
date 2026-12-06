import { Controller, Get, Injectable, Module, UseGuards } from '@nestjs/common';
import { PrismaService } from '../../prisma/prisma.service';
import { JwtAuthGuard } from '../../auth/jwt-auth.guard';
import { PermissionsGuard } from '../../rbac/permissions.guard';
import { RequirePermission } from '../../rbac/require-permission.decorator';

@Injectable()
export class ReportsService {
  constructor(private prisma: PrismaService) {}

  async getReports() {
    const users = await this.prisma.user.findMany({
      where: { isActive: true },
      include: { _count: { select: { assignedTasks: true } } },
      orderBy: { name: 'asc' },
    });
    const resourceUsage = users.map((u) => ({ name: u.name, completed: u._count.assignedTasks }));
    const burndownActual = [0, 3, 5, 10, 12, 18, 22, 26, 32, 35, 38];
    return { resourceUsage, burndownActual };
  }
}

@UseGuards(JwtAuthGuard, PermissionsGuard)
@Controller('reports')
export class ReportsController {
  constructor(private reports: ReportsService) {}

  @Get()
  @RequirePermission('reports.view')
  getReports() {
    return this.reports.getReports();
  }
}

@Module({ providers: [ReportsService], controllers: [ReportsController] })
export class ReportsModule {}
