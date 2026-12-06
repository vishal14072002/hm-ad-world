import { Controller, Get, Injectable, Module, UseGuards } from '@nestjs/common';
import { PrismaService } from '../../prisma/prisma.service';
import { JwtAuthGuard } from '../../auth/jwt-auth.guard';
import { PermissionsGuard } from '../../rbac/permissions.guard';
import { RequirePermission } from '../../rbac/require-permission.decorator';

@Injectable()
export class CalendarService {
  constructor(private prisma: PrismaService) {}

  async getEvents() {
    const [milestones, projects] = await Promise.all([
      this.prisma.milestone.findMany({ select: { id: true, title: true, dueDate: true } }),
      this.prisma.project.findMany({ select: { id: true, name: true, dueDate: true } }),
    ]);
    return [
      ...milestones.map((m) => ({ id: m.id, title: m.title, date: m.dueDate.toISOString().slice(0, 10), type: 'milestone' })),
      ...projects.map((p) => ({ id: p.id, title: `${p.name} launch`, date: p.dueDate.toISOString().slice(0, 10), type: 'project' })),
    ];
  }
}

@UseGuards(JwtAuthGuard, PermissionsGuard)
@Controller('calendar')
export class CalendarController {
  constructor(private calendar: CalendarService) {}

  @Get()
  @RequirePermission('milestones.view')
  events() {
    return this.calendar.getEvents();
  }
}

@Module({ providers: [CalendarService], controllers: [CalendarController] })
export class CalendarModule {}
