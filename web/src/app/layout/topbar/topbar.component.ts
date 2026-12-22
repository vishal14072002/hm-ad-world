import { Component, EventEmitter, HostListener, Input, OnChanges, OnInit, Output, SimpleChanges, inject } from '@angular/core';
import { CommonModule } from '@angular/common';
import { RouterModule } from '@angular/router';
import { ActivityLogItem, AuthUser } from '../../core/models/types';
import { ApiService } from '../../core/services/api.service';
import { HasPermissionDirective } from '../../core/directives/has-permission.directive';

const LAST_SEEN_KEY = 'hmad_last_seen_activity_id';

@Component({
  selector: 'app-topbar',
  standalone: true,
  imports: [CommonModule, RouterModule, HasPermissionDirective],
  templateUrl: './topbar.component.html',
  styleUrl: './topbar.component.css',
})
export class TopbarComponent implements OnInit, OnChanges {
  private api = inject(ApiService);

  @Input() user: AuthUser | null = null;
  @Input() showPeriodPills = false;
  @Input() period = 'month';
  @Output() periodChange = new EventEmitter<string>();
  @Output() toggleMobile = new EventEmitter<void>();
  @Output() toggleTheme = new EventEmitter<void>();
  @Output() newProject = new EventEmitter<void>();
  @Output() editProfile = new EventEmitter<void>();
  @Output() logout = new EventEmitter<void>();

  profileOpen = false;
  notifOpen = false;
  notifications: ActivityLogItem[] = [];
  unreadCount = 0;

  ngOnInit() {
    this.loadNotifications();
  }

  ngOnChanges(changes: SimpleChanges) {
    if (changes['user'] && this.user) {
      this.loadNotifications();
    }
  }

  loadNotifications() {
    if (!this.user) return;
    const perms = this.user.permissions || {};
    const canSee = this.user.role === 'CEO' || (perms['activity.view'] && perms['activity.view'] !== 'none');
    if (!canSee) {
      this.notifications = [];
      this.unreadCount = 0;
      return;
    }

    this.api.getActivity({ limit: '15' }).subscribe({
      next: (items) => {
        this.notifications = items || [];
        const lastSeenId = Number(localStorage.getItem(LAST_SEEN_KEY) || '0');
        this.unreadCount = this.notifications.filter((n) => n.id > lastSeenId).length;
      },
      error: () => {},
    });
  }

  toggleNotif(ev: MouseEvent) {
    ev.stopPropagation();
    this.profileOpen = false;
    this.notifOpen = !this.notifOpen;
    if (this.notifOpen) {
      this.loadNotifications();
    }
  }

  markAllRead() {
    const maxId = this.notifications.reduce((m, n) => Math.max(m, n.id), 0);
    if (maxId > 0) {
      localStorage.setItem(LAST_SEEN_KEY, String(maxId));
    }
    this.unreadCount = 0;
  }

  toggleProfile(ev: MouseEvent) {
    ev.stopPropagation();
    this.notifOpen = false;
    this.profileOpen = !this.profileOpen;
  }

  @HostListener('document:click')
  closeMenus() {
    this.profileOpen = false;
    this.notifOpen = false;
  }

  onEditProfile() {
    this.profileOpen = false;
    this.editProfile.emit();
  }

  onLogout() {
    this.profileOpen = false;
    this.logout.emit();
  }
}
