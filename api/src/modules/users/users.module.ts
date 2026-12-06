import { Body, Controller, Get, Injectable, Module, Param, ParseIntPipe, Patch, Post, Query, UseGuards } from '@nestjs/common';
import { Type } from 'class-transformer';
import { IsBoolean, IsEmail, IsInt, IsOptional, IsString, Max, Min } from 'class-validator';
import * as bcrypt from 'bcryptjs';
import { PrismaService } from '../../prisma/prisma.service';
import { JwtAuthGuard } from '../../auth/jwt-auth.guard';
import { PermissionsGuard } from '../../rbac/permissions.guard';
import { RequirePermission } from '../../rbac/require-permission.decorator';

export class CreateUserDto {
  @IsString() name: string;
  @IsEmail() email: string;
  @IsString() password: string;
  @Type(() => Number) @IsInt() roleId: number;
  @IsOptional() @Type(() => Number) @IsInt() managerId?: number;
  @IsString() jobTitle: string;
  @IsOptional() @Type(() => Number) @IsInt() @Min(0) @Max(200) workloadPct?: number;
}

export class UpdateUserDto {
  @IsOptional() @IsString() name?: string;
  @IsOptional() @IsEmail() email?: string;
  @IsOptional() @Type(() => Number) @IsInt() roleId?: number;
  @IsOptional() @Type(() => Number) @IsInt() managerId?: number | null;
  @IsOptional() @IsString() jobTitle?: string;
  @IsOptional() @Type(() => Number) @IsInt() @Min(0) @Max(200) workloadPct?: number;
  @IsOptional() @IsBoolean() isActive?: boolean;
}

export class CreateRoleDto {
  @IsString() name: string;
  @IsOptional() @IsString() description?: string;
}

export class UpdateRoleDto {
  @IsOptional() @IsString() name?: string;
  @IsOptional() @IsString() description?: string;
}

@Injectable()
export class UsersService {
  constructor(private prisma: PrismaService) {}

  async list(q?: string, jobTitle?: string, includeInactive = false) {
    const users = await this.prisma.user.findMany({
      where: {
        ...(includeInactive ? {} : { isActive: true }),
        ...(q ? { OR: [{ name: { contains: q, mode: 'insensitive' } }, { jobTitle: { contains: q, mode: 'insensitive' } }] } : {}),
        ...(jobTitle ? { jobTitle } : {}),
      },
      include: { role: true, manager: { select: { id: true, name: true } } },
      orderBy: { id: 'asc' },
    });
    return users.map((u) => ({
      id: u.id,
      name: u.name,
      email: u.email,
      roleId: u.roleId,
      roleName: u.role.name,
      managerId: u.managerId,
      managerName: u.manager?.name ?? null,
      jobTitle: u.jobTitle,
      workloadPct: u.workloadPct,
      isActive: u.isActive,
    }));
  }

  async create(dto: CreateUserDto) {
    const passwordHash = await bcrypt.hash(dto.password, 10);
    return this.prisma.user.create({
      data: {
        name: dto.name,
        email: dto.email.toLowerCase().trim(),
        passwordHash,
        roleId: dto.roleId,
        managerId: dto.managerId ?? null,
        jobTitle: dto.jobTitle,
        workloadPct: dto.workloadPct ?? 80,
      },
      select: { id: true, name: true, email: true, jobTitle: true, roleId: true },
    });
  }

  async update(id: number, dto: UpdateUserDto) {
    const data: any = { ...dto };
    if (dto.email) data.email = dto.email.toLowerCase().trim();
    return this.prisma.user.update({
      where: { id },
      data,
      select: { id: true, name: true, email: true, jobTitle: true, roleId: true, isActive: true, workloadPct: true },
    });
  }

  async listRoles() {
    return this.prisma.role.findMany({
      include: { _count: { select: { users: true } } },
      orderBy: { id: 'asc' },
    });
  }

  async createRole(dto: CreateRoleDto) {
    const role = await this.prisma.role.create({
      data: { name: dto.name.trim(), description: dto.description?.trim() || null },
    });
    const perms = await this.prisma.permission.findMany();
    if (perms.length) {
      await this.prisma.rolePermission.createMany({
        data: perms.map((p) => ({ roleId: role.id, permissionId: p.id, scope: 'none' })),
        skipDuplicates: true,
      });
    }
    return role;
  }

  async updateRole(id: number, dto: UpdateRoleDto) {
    return this.prisma.role.update({
      where: { id },
      data: {
        ...(dto.name ? { name: dto.name.trim() } : {}),
        ...(dto.description !== undefined ? { description: dto.description?.trim() || null } : {}),
      },
    });
  }

  async getOrgChart() {
    const users = await this.prisma.user.findMany({
      where: { isActive: true },
      select: { id: true, name: true, jobTitle: true, managerId: true },
      orderBy: { id: 'asc' },
    });
    const byId = new Map<number, any>();
    users.forEach((u) => byId.set(u.id, { id: u.id, name: u.name, role: u.jobTitle, children: [] }));
    const roots: any[] = [];
    users.forEach((u) => {
      const node = byId.get(u.id);
      if (u.managerId && byId.has(u.managerId)) {
        byId.get(u.managerId).children.push(node);
      } else {
        roots.push(node);
      }
    });
    return roots[0] ?? null;
  }
}

@UseGuards(JwtAuthGuard, PermissionsGuard)
@Controller('users')
export class UsersController {
  constructor(private users: UsersService) {}

  @Get()
  @RequirePermission('team.view')
  list(@Query('q') q?: string, @Query('role') role?: string, @Query('all') all?: string) {
    return this.users.list(q, role, all === 'true');
  }

  @Get('org-chart')
  @RequirePermission('org.view')
  orgChart() {
    return this.users.getOrgChart();
  }

  @Post()
  @RequirePermission('users.manage')
  create(@Body() dto: CreateUserDto) {
    return this.users.create(dto);
  }

  @Patch(':id')
  @RequirePermission('users.manage')
  update(@Param('id', ParseIntPipe) id: number, @Body() dto: UpdateUserDto) {
    return this.users.update(id, dto);
  }
}

@UseGuards(JwtAuthGuard, PermissionsGuard)
@Controller('roles')
export class RolesController {
  constructor(private users: UsersService) {}

  @Get()
  @RequirePermission('users.manage')
  list() {
    return this.users.listRoles();
  }

  @Post()
  @RequirePermission('users.manage')
  create(@Body() dto: CreateRoleDto) {
    return this.users.createRole(dto);
  }

  @Patch(':id')
  @RequirePermission('users.manage')
  update(@Param('id', ParseIntPipe) id: number, @Body() dto: UpdateRoleDto) {
    return this.users.updateRole(id, dto);
  }
}

@Module({
  providers: [UsersService],
  controllers: [UsersController, RolesController],
  exports: [UsersService],
})
export class UsersModule {}
