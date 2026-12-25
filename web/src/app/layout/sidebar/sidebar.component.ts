import { Component, inject, EventEmitter, Input, Output } from '@angular/core';
import { CommonModule } from '@angular/common';
import { RouterModule } from '@angular/router';
import { HasPermissionDirective } from '../../core/directives/has-permission.directive';
import { AuthService } from '../../core/services/auth.service';
import { NotificationsService, UnreadCounts } from '../../core/services/notifications.service';

export interface NavItem {
  route: string;
  icon: string;
  label: string;
  permission: string;
}

export const NAV_ITEMS: NavItem[] = [
  { route: '/dashboard', icon: '▦', label: 'Dashboard', permission: 'dashboard.view' },
  { route: '/projects', icon: '📁', label: 'Projects', permission: 'projects.view' },
  { route: '/tasks', icon: '✔', label: 'Tasks', permission: 'tasks.view' },
  { route: '/board', icon: '▥', label: 'Board', permission: 'tasks.view' },
  { route: '/timeline', icon: '≣', label: 'Timeline', permission: 'projects.view' },
  { route: '/calendar', icon: '📅', label: 'Calendar', permission: 'milestones.view' },
  { route: '/team', icon: '👥', label: 'Team', permission: 'team.view' },
  { route: '/time', icon: '⏱', label: 'Time Tracking', permission: 'time.view' },
  { route: '/files', icon: '🗂', label: 'Files', permission: 'files.view' },
  { route: '/discussions', icon: '💬', label: 'Discussions', permission: 'discussions.view' },
  { route: '/issues', icon: '🐞', label: 'Issues', permission: 'issues.view' },
  { route: '/budget', icon: '₹', label: 'Budget', permission: 'budget.view' },
  { route: '/activity', icon: '🔔', label: 'Activity Log', permission: 'activity.view' },
  { route: '/org', icon: '🏢', label: 'Org Chart', permission: 'org.view' },
  { route: '/workflow-integrations', icon: '⚡', label: 'WorkFlow and Integrations', permission: 'settings.view' },
  { route: '/settings', icon: '⚙', label: 'Settings', permission: 'settings.view' },
];

@Component({
  selector: 'app-sidebar',
  standalone: true,
  imports: [CommonModule, RouterModule, HasPermissionDirective],
  templateUrl: './sidebar.component.html',
  styleUrl: './sidebar.component.css',
})
export class SidebarComponent {
  auth = inject(AuthService);
  notifications = inject(NotificationsService);
  @Input() expanded = false;
  @Input() mobileOpen = false;
  @Output() toggleSidebar = new EventEmitter<void>();
  @Output() navigate = new EventEmitter<void>();
  items = NAV_ITEMS;

  badgeFor(route: string, counts: UnreadCounts | null): number {
    if (!counts) return 0;
    return this.notifications.countForRoute(route, counts);
  }
}
