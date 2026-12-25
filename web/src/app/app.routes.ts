import { Routes } from '@angular/router';
import { authGuard, permissionGuard } from './core/guards/auth.guard';
import { LoginComponent } from './features/login/login.component';
import { InviteComponent } from './features/invite/invite.component';
import { DashboardComponent } from './features/dashboard/dashboard.component';
import { ProjectsComponent } from './features/projects/projects.component';
import { TasksComponent } from './features/tasks/tasks.component';
import { BoardComponent } from './features/board/board.component';
import { TimelineComponent } from './features/timeline/timeline.component';
import { CalendarComponent } from './features/calendar/calendar.component';
import { TeamComponent } from './features/team/team.component';
import { TimeTrackingComponent } from './features/time-tracking/time-tracking.component';
import { FilesComponent } from './features/files/files.component';
import { DiscussionsComponent } from './features/discussions/discussions.component';
import { IssuesComponent } from './features/issues/issues.component';
import { BudgetComponent } from './features/budget/budget.component';
import { ActivityComponent } from './features/activity/activity.component';
import { OrgChartComponent } from './features/org-chart/org-chart.component';
import { SettingsComponent } from './features/settings/settings.component';
import { WorkflowIntegrationsComponent } from './features/workflow-integrations/workflow-integrations.component';

export const routes: Routes = [
  { path: 'login', component: LoginComponent },
  { path: 'signup', component: LoginComponent },
  { path: 'invite', component: InviteComponent },
  { path: 'dashboard', component: DashboardComponent, canActivate: [authGuard, permissionGuard('dashboard.view')] },
  { path: 'projects', component: ProjectsComponent, canActivate: [authGuard, permissionGuard('projects.view')] },
  { path: 'tasks', component: TasksComponent, canActivate: [authGuard, permissionGuard('tasks.view')] },
  { path: 'board', component: BoardComponent, canActivate: [authGuard, permissionGuard('tasks.view')] },
  { path: 'timeline', component: TimelineComponent, canActivate: [authGuard, permissionGuard('projects.view')] },
  { path: 'calendar', component: CalendarComponent, canActivate: [authGuard, permissionGuard('milestones.view')] },
  { path: 'team', component: TeamComponent, canActivate: [authGuard, permissionGuard('team.view')] },
  { path: 'time', component: TimeTrackingComponent, canActivate: [authGuard, permissionGuard('time.view')] },
  { path: 'files', component: FilesComponent, canActivate: [authGuard, permissionGuard('files.view')] },
  { path: 'discussions', component: DiscussionsComponent, canActivate: [authGuard, permissionGuard('discussions.view')] },
  { path: 'issues', component: IssuesComponent, canActivate: [authGuard, permissionGuard('issues.view')] },
  { path: 'budget', component: BudgetComponent, canActivate: [authGuard, permissionGuard('budget.view')] },
  { path: 'activity', component: ActivityComponent, canActivate: [authGuard, permissionGuard('activity.view')] },
  { path: 'org', component: OrgChartComponent, canActivate: [authGuard, permissionGuard('org.view')] },
  { path: 'workflow-integrations', component: WorkflowIntegrationsComponent, canActivate: [authGuard, permissionGuard('settings.view')] },
  { path: 'settings', component: SettingsComponent, canActivate: [authGuard, permissionGuard('settings.view')] },
  { path: '', redirectTo: 'dashboard', pathMatch: 'full' },
  { path: '**', redirectTo: 'dashboard' },
];
