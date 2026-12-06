import { Body, Controller, Get, Injectable, Module, Post, Query, Req, UseGuards } from '@nestjs/common';
import { IsInt, IsOptional, IsString } from 'class-validator';
import { Type } from 'class-transformer';
import { PrismaService } from '../../prisma/prisma.service';
import { JwtAuthGuard } from '../../auth/jwt-auth.guard';
import { PermissionsGuard } from '../../rbac/permissions.guard';
import { RequirePermission } from '../../rbac/require-permission.decorator';

class CreateCommentDto {
  @IsString() body: string;
  @IsOptional() @Type(() => Number) @IsInt() projectId?: number;
}

@Injectable()
export class DiscussionsService {
  constructor(private prisma: PrismaService) {}

  async list(q?: string) {
    const rows = await this.prisma.discussionComment.findMany({
      where: q ? { body: { contains: q, mode: 'insensitive' } } : {},
      include: { author: { select: { id: true, name: true } } },
      orderBy: { createdAt: 'asc' },
    });
    return rows.map((r) => ({ id: r.id, authorName: r.author.name, body: r.body, createdAt: r.createdAt.toISOString() }));
  }

  async create(req: any, dto: CreateCommentDto) {
    const c = await this.prisma.discussionComment.create({
      data: { authorId: req.user.id, projectId: dto.projectId, body: dto.body },
      include: { author: { select: { id: true, name: true } } },
    });
    await this.prisma.activityLog.create({
      data: { actorId: req.user.id, actorName: req.user.name, action: 'posted a comment in Discussions', entityType: 'Comment', entityId: c.id },
    });
    return { id: c.id, authorName: c.author.name, body: c.body, createdAt: c.createdAt.toISOString() };
  }
}

@UseGuards(JwtAuthGuard, PermissionsGuard)
@Controller('discussions')
export class DiscussionsController {
  constructor(private discussions: DiscussionsService) {}

  @Get()
  @RequirePermission('discussions.view')
  list(@Query('q') q?: string) {
    return this.discussions.list(q);
  }

  @Post()
  @RequirePermission('discussions.edit')
  create(@Req() req: any, @Body() dto: CreateCommentDto) {
    return this.discussions.create(req, dto);
  }
}

@Module({ providers: [DiscussionsService], controllers: [DiscussionsController] })
export class DiscussionsModule {}
