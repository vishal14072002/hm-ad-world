import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { PrismaModule } from './prisma/prisma.module';
import { RbacModule } from './rbac/rbac.module';
import { AuthModule } from './auth/auth.module';
import { UsersModule } from './modules/users/users.module';
import { ProjectsModule } from './modules/projects/projects.module';
import { TasksModule } from './modules/tasks/tasks.module';
import { MilestonesModule } from './modules/milestones/milestones.module';
import { IssuesModule } from './modules/issues/issues.module';
import { TimeEntriesModule } from './modules/time-entries/time-entries.module';
import { BudgetModule } from './modules/budget/budget.module';
import { FilesModule } from './modules/files/files.module';
import { DiscussionsModule } from './modules/discussions/discussions.module';
import { ReportsModule } from './modules/reports/reports.module';
import { ActivityModule } from './modules/activity/activity.module';
import { CalendarModule } from './modules/calendar/calendar.module';
import { DashboardModule } from './modules/dashboard/dashboard.module';
import { SettingsModule } from './modules/settings/settings.module';
import { InvitesModule } from './modules/invites/invites.module';

@Module({
  imports: [
    ConfigModule.forRoot({ isGlobal: true }),
    PrismaModule,
    RbacModule,
    AuthModule,
    UsersModule,
    ProjectsModule,
    TasksModule,
    MilestonesModule,
    IssuesModule,
    TimeEntriesModule,
    BudgetModule,
    FilesModule,
    DiscussionsModule,
    ReportsModule,
    ActivityModule,
    CalendarModule,
    DashboardModule,
    SettingsModule,
    InvitesModule,
  ],
})
export class AppModule {}
