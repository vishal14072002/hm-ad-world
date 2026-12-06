import { Injectable } from '@nestjs/common';
import { PermissionScope } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';

export interface AuthUser {
  id: number;
  email: string;
  name: string;
  roleId: number;
  roleName: string;
}

@Injectable()
export class ScopeService {
  constructor(private prisma: PrismaService) {}

  async getEffectivePermissions(userId: number, roleId: number): Promise<Record<string, PermissionScope>> {
    const rolePerms = await this.prisma.rolePermission.findMany({
      where: { roleId },
      include: { permission: true },
    });
    const userPerms = await this.prisma.userPermission.findMany({
      where: { userId },
      include: { permission: true },
    });

    const map: Record<string, PermissionScope> = {};
    for (const rp of rolePerms) {
      map[rp.permission.key] = rp.scope;
    }
    for (const up of userPerms) {
      map[up.permission.key] = up.granted ? up.scope : 'none';
    }
    return map;
  }

  async getEffectiveScope(user: AuthUser, permissionKey: string): Promise<PermissionScope> {
    if (user.roleName === 'CEO') return 'all';
    const perm = await this.prisma.permission.findUnique({ where: { key: permissionKey } });
    if (!perm) return 'none';

    const override = await this.prisma.userPermission.findUnique({
      where: { userId_permissionId: { userId: user.id, permissionId: perm.id } },
    });
    if (override) return override.granted ? override.scope : 'none';

    const rp = await this.prisma.rolePermission.findUnique({
      where: { roleId_permissionId: { roleId: user.roleId, permissionId: perm.id } },
    });
    return rp?.scope ?? 'none';
  }

  async getTeamUserIds(managerId: number): Promise<number[]> {
    const allUsers = await this.prisma.user.findMany({
      where: { isActive: true },
      select: { id: true, managerId: true },
    });
    const ids = new Set<number>([managerId]);
    let added = true;
    while (added) {
      added = false;
      for (const u of allUsers) {
        if (u.managerId && ids.has(u.managerId) && !ids.has(u.id)) {
          ids.add(u.id);
          added = true;
        }
      }
    }
    return Array.from(ids);
  }

  async buildUserFilter(user: AuthUser, scope: PermissionScope, fieldName = 'assigneeId'): Promise<Record<string, any>> {
    if (scope === 'all') return {};
    if (scope === 'team') {
      const teamIds = await this.getTeamUserIds(user.id);
      return { [fieldName]: { in: teamIds } };
    }
    if (scope === 'own') {
      return { [fieldName]: user.id };
    }
    return { [fieldName]: -1 };
  }
}
