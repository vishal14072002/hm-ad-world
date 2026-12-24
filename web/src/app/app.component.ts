import { Component, OnInit, inject } from '@angular/core';
import { CommonModule } from '@angular/common';
import { NavigationEnd, Router, RouterOutlet } from '@angular/router';
import { filter } from 'rxjs';
import { AuthService } from './core/services/auth.service';
import { ApiService } from './core/services/api.service';
import { ThemeService } from './core/services/theme.service';
import { LoadingService } from './core/services/loading.service';
import { ToastContainerComponent } from './shared/components/toast/toast.component';
import { SidebarComponent } from './layout/sidebar/sidebar.component';
import { TopbarComponent } from './layout/topbar/topbar.component';
import { FormModalComponent, ModalField } from './shared/components/form-modal/form-modal.component';
import { UserRow } from './core/models/types';
import {
  CLIENT_TYPE_OPTIONS,
  PROJECT_SERVICE_OPTIONS,
  getStatusesForService,
  todayLocalDate,
} from './core/constants/project-options';

@Component({
  selector: 'app-root',
  standalone: true,
  imports: [CommonModule, RouterOutlet, SidebarComponent, TopbarComponent, FormModalComponent, ToastContainerComponent],
  templateUrl: './app.component.html',
  styleUrl: './app.component.css',
})
export class AppComponent implements OnInit {
  auth = inject(AuthService);
  theme = inject(ThemeService);
  loadingService = inject(LoadingService);
  private api = inject(ApiService);
  private router = inject(Router);

  sidebarOpen = localStorage.getItem('sbOpen') === '1';
  mobileOpen = false;
  isLoginRoute = false;
  isDashboard = true;
  period = 'month';

  projectModalOpen = false;
  projectModalError = '';
  selectedService = 'Website';
  selectedStartDate = todayLocalDate();
  users: UserRow[] = [];

  profileModalOpen = false;
  profileModalError = '';

  get projectFields(): ModalField[] {
    const today = todayLocalDate();
    const statusOptions = getStatusesForService(this.selectedService);
    const fields: ModalField[] = [
      { key: 'name', label: 'Project name', placeholder: 'e.g. Website Revamp', full: true, required: true },
      { key: 'ownerId', label: 'Owner', type: 'select', options: this.users.map((u) => ({ label: u.name, value: u.id })) },
      { key: 'clientType', label: 'Client type', type: 'select', defaultValue: 'OneTime', options: CLIENT_TYPE_OPTIONS },
      { key: 'service', label: 'Service', type: 'select', defaultValue: this.selectedService, options: PROJECT_SERVICE_OPTIONS },
      { key: 'status', label: 'Status', type: 'select', defaultValue: statusOptions[0]?.value || 'Planning', options: statusOptions },
      { key: 'startDate', label: 'Start date', type: 'date', defaultValue: today, min: today, required: true },
      { key: 'dueDate', label: 'Due date', type: 'date', min: this.selectedStartDate || today, required: true },
      {
        key: 'memberIds',
        label: 'Members (click to select)',
        type: 'multiselect',
        options: this.users.map((u) => ({ label: `${u.name} (${u.jobTitle})`, value: u.id })),
        defaultValue: [],
        full: true,
      },
    ];
    if (this.auth.isAdmin) {
      fields.push({ key: 'budgetRupees', label: 'Budget (₹) — Admin only', type: 'number', min: 1, placeholder: 'e.g. 250000', full: true, required: true });
    }
    return fields;
  }

  get profileFields(): ModalField[] {
    const u = this.auth.currentUser;
    return [
      { key: 'name', label: 'Full name', defaultValue: u?.name || '', full: true, required: true },
      { key: 'jobTitle', label: 'Job title', defaultValue: u?.jobTitle || '', full: true },
    ];
  }

  ngOnInit() {
    this.theme.init();
    this.router.events.pipe(filter((e) => e instanceof NavigationEnd)).subscribe((e: any) => {
      const url: string = e.urlAfterRedirects || e.url;
      this.isLoginRoute = url.startsWith('/login') || url.startsWith('/signup');
      this.isDashboard = url.startsWith('/dashboard');
    });
  }

  toggleSidebar() {
    this.sidebarOpen = !this.sidebarOpen;
    localStorage.setItem('sbOpen', this.sidebarOpen ? '1' : '0');
  }

  openNewProjectModal() {
    this.projectModalError = '';
    this.selectedService = 'Website';
    this.selectedStartDate = todayLocalDate();
    // Open instantly with zero waiting for API
    this.projectModalOpen = true;
    if (this.users.length) return;
    if (this.auth.hasPermission('team.view')) {
      this.api.getUsers().subscribe({
        next: (u) => { this.users = u; },
        error: () => {},
      });
    } else {
      const me = this.auth.currentUser;
      this.users = me ? [{ id: me.id, name: me.name, email: me.email, roleId: 0, roleName: me.role, managerId: null, managerName: null, jobTitle: me.jobTitle, workloadPct: 80, isActive: true }] : [];
    }
  }

  onProjectModalFieldChange(ev: { key: string; value: any }) {
    if (ev.key === 'service') {
      this.selectedService = ev.value;
    } else if (ev.key === 'startDate') {
      this.selectedStartDate = ev.value;
    }
  }

  saveNewProject(v: Record<string, any>) {
    const today = todayLocalDate();
    if (!v['name']?.trim()) { this.projectModalError = 'Enter a project name.'; return; }
    if (!v['startDate'] || !v['dueDate']) { this.projectModalError = 'Choose both dates.'; return; }
    if (v['startDate'] < today) { this.projectModalError = `Start date must be today (${today}) or later.`; return; }
    if (v['dueDate'] < v['startDate']) { this.projectModalError = 'Due date must be on or after start date.'; return; }

    const payload: any = {
      name: v['name'].trim(),
      ownerId: Number(v['ownerId']),
      clientType: v['clientType'] || 'OneTime',
      service: v['service'] || 'Website',
      status: v['status'],
      startDate: v['startDate'],
      dueDate: v['dueDate'],
      memberIds: Array.isArray(v['memberIds']) ? v['memberIds'].map(Number) : [],
    };

    if (this.auth.isAdmin) {
      const bud = Number(v['budgetRupees']);
      if (!(bud > 0)) { this.projectModalError = 'Enter a budget greater than 0.'; return; }
      payload.budgetRupees = bud;
    }

    this.api.createProject(payload).subscribe({
      next: () => {
        this.projectModalOpen = false;
        this.router.navigateByUrl('/', { skipLocationChange: true }).then(() => this.router.navigate(['/projects']));
      },
      error: (e) => { this.projectModalError = e?.error?.message || 'Could not create project.'; },
    });
  }

  goToProjectsFromModal() {
    this.projectModalOpen = false;
    this.router.navigate(['/projects']);
  }

  openEditProfile() {
    this.profileModalError = '';
    this.profileModalOpen = true;
  }

  saveProfile(v: Record<string, any>) {
    if (!v['name']?.trim()) { this.profileModalError = 'Name cannot be empty.'; return; }
    this.auth.updateProfile({ name: v['name'].trim(), jobTitle: v['jobTitle']?.trim() }).subscribe({
      next: () => { this.profileModalOpen = false; },
      error: (e) => { this.profileModalError = e?.error?.message || 'Could not update profile.'; },
    });
  }

  logout() {
    this.auth.logout();
    this.router.navigate(['/login']);
  }
}
