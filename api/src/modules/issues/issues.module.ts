import { Body, Controller, Get, Injectable, Module, Param, ParseIntPipe, Patch, Post, Query, Req, UseGuards } from '@nestjs/common';
import { Type } from 'class-transformer';
import { IssueSeverity, IssueStatus } from '@prisma/client';
import { IsEnum, IsInt, IsOptional, IsString } from 'class-validator';
import { PrismaService } from '../../prisma/prisma.service';
import { JwtAuthGuard } from '../../auth/jwt-auth.guard';
import { PermissionsGuard } from '../../rbac/permissions.guard';
import { RequirePermission } from '../../rbac/require-permission.decorator';

const toIssueStatus = (s?: string): IssueStatus | undefined => {
  if (!s) return undefined;
  if (s === 'In Progress' || s === 'InProgress') return 'InProgress';
  if (s === 'Open') return 'Open';
  if (s === 'Resolved') return 'Resolved';
  return undefined;
};
const fromIssueStatus = (s: IssueStatus) => (s === 'InProgress' ? 'In Progress' : s);

export class CreateIssueDto {
  @IsString() title: string;
  @Type(() => Number) @IsInt() projectId: number;
  @IsOptional() @IsEnum(IssueSeverity) severity?: IssueSeverity;
  @Type(() => Number) @IsInt() ownerId: number;
}

@Injectable()
export class IssuesService {
  constructor(private prisma: PrismaService) {}

  async list(query: any) {
    const statusEnum = toIssueStatus(query.status);
    const items = await this.prisma.issue.findMany({
      where: {
        ...(query.q ? { OR: [{ title: { contains: query.q, mode: 'insensitive' } }, { code: { contains: query.q, mode: 'insensitive' } }] } : {}),
        ...(query.projectId ? { projectId: Number(query.projectId) } : {}),
        ...(query.severity ? { severity: query.severity } : {}),
        ...(statusEnum ? { status: statusEnum } : {}),
        ...(query.ownerId ? { ownerId: Number(query.ownerId) } : {}),
      },
      include: { project: { select: { id: true, name: true } }, owner: { select: { id: true, name: true } } },
      orderBy: { reportedDate: 'desc' },
    });
    return items.map((i) => ({
      id: i.id,
      code: i.code,
      title: i.title,
      projectId: i.projectId,
      projectName: i.project.name,
      severity: i.severity,
      status: fromIssueStatus(i.status),
      ownerId: i.ownerId,
      ownerName: i.owner.name,
      reportedDate: i.reportedDate.toISOString().slice(0, 10),
    }));
  }

  async create(req: any, dto: CreateIssueDto) {
    const count = await this.prisma.issue.count();
    const code = `B-${32 + count}`;
    const issue = await this.prisma.issue.create({
      data: {
        code,
        title: dto.title,
        projectId: dto.projectId,
        severity: dto.severity ?? 'Medium',
        status: 'Open',
        ownerId: dto.ownerId,
        createdBy: req.user.id,
      },
    });
    await this.prisma.activityLog.create({
      data: { actorId: req.user.id, actorName: req.user.name, action: `reported issue ${code}`, entityType: 'Issue', entityId: issue.id },
    });
    return issue;
  }

  async updateStatus(req: any, id: number, statusStr: string) {
    const status = toIssueStatus(statusStr) ?? 'Open';
    const updated = await this.prisma.issue.update({ where: { id }, data: { status } });
    await this.prisma.activityLog.create({
      data: { actorId: req.user.id, actorName: req.user.name, action: `updated ${updated.code} to ${fromIssueStatus(status)}`, entityType: 'Issue', entityId: updated.id },
    });
    return { ...updated, status: fromIssueStatus(updated.status) };
  }
}

@UseGuards(JwtAuthGuard, PermissionsGuard)
@Controller('issues')
export class IssuesController {
  constructor(private issues: IssuesService) {}

  @Get()
  @RequirePermission('issues.view')
  list(@Query() query: any) {
    return this.issues.list(query);
  }

  @Post()
  @RequirePermission('issues.edit')
  create(@Req() req: any, @Body() dto: CreateIssueDto) {
    return this.issues.create(req, dto);
  }

  @Patch(':id')
  @RequirePermission('issues.edit')
  update(@Req() req: any, @Param('id', ParseIntPipe) id: number, @Body('status') status: string) {
    return this.issues.updateStatus(req, id, status);
  }
}

@Module({ providers: [IssuesService], controllers: [IssuesController] })
export class IssuesModule {}
