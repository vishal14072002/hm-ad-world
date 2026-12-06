import { Body, Controller, Get, Injectable, Module, Put, UseGuards } from '@nestjs/common';
import { PermissionScope } from '@prisma/client';
import { IsArray, IsEnum, IsInt, IsObject, ValidateNested } from 'class-validator';
import { Type } from 'class-transformer';
import { PrismaService } from '../../prisma/prisma.service';
import { JwtAuthGuard } from '../../auth/jwt-auth.guard';
import { PermissionsGuard } from '../../rbac/permissions.guard';
import { RequirePermission } from '../../rbac/require-permission.decorator';

class RolePermEntryDto {
  @Type(() => Number) @IsInt() roleId: number;
  @Type(() => Number) @IsInt() permissionId: number;
  @IsEnum(PermissionScope) scope: PermissionScope;
}

class UpdateMatrixDto {
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => RolePermEntryDto)
  entries: RolePermEntryDto[];
}

class UpdatePreferencesDto {
  @IsObject() workflow: Record<string, boolean>;
  @IsObject() integrations: Record<string, boolean>;
}

@Injectable()
export class SettingsService {
  constructor(private prisma: PrismaService) {}

  async getPermissionMatrix() {
    const [roles, permissions, rolePermissions] = await Promise.all([
      this.prisma.role.findMany({ orderBy: { name: 'asc' } }),
      this.prisma.permission.findMany({ orderBy: [{ module: 'asc' }, { key: 'asc' }] }),
      this.prisma.rolePermission.findMany(),
    ]);
    return { roles, permissions, rolePermissions };
  }

  async updatePermissionMatrix(dto: UpdateMatrixDto) {
    await this.prisma.$transaction(
      dto.entries.map((e) =>
        this.prisma.rolePermission.upsert({
          where: { roleId_permissionId: { roleId: e.roleId, permissionId: e.permissionId } },
          update: { scope: e.scope },
          create: { roleId: e.roleId, permissionId: e.permissionId, scope: e.scope },
        }),
      ),
    );
    return { ok: true };
  }

  async getPreferences() {
    const setting = await this.prisma.appSetting.findUnique({ where: { key: 'preferences' } });
    return (
      setting?.valueJson ?? {
        workflow: {
          emailOnAssign: true,
          notifyMilestone: false,
          requireReviewBeforeDone: true,
          weeklyProgressReport: true,
        },
        integrations: {
          whatsapp: true,
          slack: true,
          googleDrive: false,
          github: false,
        },
      }
    );
  }

  async updatePreferences(dto: UpdatePreferencesDto) {
    return this.prisma.appSetting.upsert({
      where: { key: 'preferences' },
      update: { valueJson: dto as any },
      create: { key: 'preferences', valueJson: dto as any },
    });
  }
}

@UseGuards(JwtAuthGuard, PermissionsGuard)
@Controller('settings')
export class SettingsController {
  constructor(private settings: SettingsService) {}

  @Get('permissions')
  @RequirePermission('settings.view')
  getMatrix() {
    return this.settings.getPermissionMatrix();
  }

  @Put('permissions')
  @RequirePermission('settings.edit')
  updateMatrix(@Body() dto: UpdateMatrixDto) {
    return this.settings.updatePermissionMatrix(dto);
  }

  @Get('preferences')
  @RequirePermission('settings.view')
  getPreferences() {
    return this.settings.getPreferences();
  }

  @Put('preferences')
  @RequirePermission('settings.edit')
  updatePreferences(@Body() dto: UpdatePreferencesDto) {
    return this.settings.updatePreferences(dto);
  }
}

@Module({
  providers: [SettingsService],
  controllers: [SettingsController],
})
export class SettingsModule {}
