import { PrismaClient, PermissionScope } from '@prisma/client';
import * as bcrypt from 'bcryptjs';

const prisma = new PrismaClient();

async function main() {
  // 1. Seed CEO role & default Member role (signup default: dashboard.view only)
  const ceoRole = await prisma.role.upsert({
    where: { name: 'CEO' },
    update: { description: 'Full organization access & settings control' },
    create: { name: 'CEO', description: 'Full organization access & settings control' },
  });

  const memberRole = await prisma.role.upsert({
    where: { name: 'Member' },
    update: { description: 'Default signup role (Dashboard access only until updated by CEO)' },
    create: { name: 'Member', description: 'Default signup role (Dashboard access only until updated by CEO)' },
  });

  // 2. Seed all permission keys
  const permDefs = [
    { key: 'dashboard.view', label: 'View Dashboard', module: 'Dashboard' },
    { key: 'projects.view', label: 'View Projects', module: 'Projects' },
    { key: 'projects.edit', label: 'Create / Edit Projects', module: 'Projects' },
    { key: 'tasks.view', label: 'View Tasks & Board', module: 'Tasks' },
    { key: 'tasks.edit', label: 'Create / Edit Tasks', module: 'Tasks' },
    { key: 'milestones.view', label: 'View Milestones', module: 'Milestones' },
    { key: 'milestones.edit', label: 'Manage Milestones', module: 'Milestones' },
    { key: 'team.view', label: 'View Team & Org Chart', module: 'Team' },
    { key: 'time.view', label: 'View Time Tracking', module: 'Time' },
    { key: 'time.edit', label: 'Log Time Entries', module: 'Time' },
    { key: 'files.view', label: 'View Files', module: 'Files' },
    { key: 'files.upload', label: 'Upload Files', module: 'Files' },
    { key: 'discussions.view', label: 'View Discussions', module: 'Discussions' },
    { key: 'discussions.edit', label: 'Post Comments', module: 'Discussions' },
    { key: 'issues.view', label: 'View Issues', module: 'Issues' },
    { key: 'issues.edit', label: 'Report / Update Issues', module: 'Issues' },
    { key: 'reports.view', label: 'View Reports', module: 'Reports' },
    { key: 'budget.view', label: 'View Budget & Expenses', module: 'Budget' },
    { key: 'budget.edit', label: 'Manage Budget & Expenses', module: 'Budget' },
    { key: 'activity.view', label: 'View Activity Log', module: 'Activity' },
    { key: 'org.view', label: 'View Org Chart', module: 'Org' },
    { key: 'settings.view', label: 'View Settings & Permissions Matrix', module: 'Settings' },
    { key: 'settings.edit', label: 'Edit Role Permissions & Settings', module: 'Settings' },
    { key: 'users.manage', label: 'Manage Users & Roles (User Control)', module: 'Settings' },
  ];

  for (const p of permDefs) {
    const perm = await prisma.permission.upsert({
      where: { key: p.key },
      update: { label: p.label, module: p.module },
      create: p,
    });

    await prisma.rolePermission.upsert({
      where: { roleId_permissionId: { roleId: ceoRole.id, permissionId: perm.id } },
      update: { scope: 'all' as PermissionScope },
      create: { roleId: ceoRole.id, permissionId: perm.id, scope: 'all' as PermissionScope },
    });

    const memberScope: PermissionScope = p.key === 'dashboard.view' ? 'own' : 'none';
    await prisma.rolePermission.upsert({
      where: { roleId_permissionId: { roleId: memberRole.id, permissionId: perm.id } },
      update: {},
      create: { roleId: memberRole.id, permissionId: perm.id, scope: memberScope },
    });
  }

  // 3. Seed CEO account only
  const ceoHash = await bcrypt.hash('ChangeMe123!', 10);
  await prisma.user.upsert({
    where: { email: 'ceo@company.com' },
    update: {},
    create: {
      name: 'Ananya Rao',
      email: 'ceo@company.com',
      passwordHash: ceoHash,
      roleId: ceoRole.id,
      jobTitle: 'CEO',
      workloadPct: 80,
    },
  });

  // 4. Default preferences
  await prisma.appSetting.upsert({
    where: { key: 'preferences' },
    update: {},
    create: {
      key: 'preferences',
      valueJson: {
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
      },
    },
  });

  console.log('CEO-only seed completed successfully.');
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
