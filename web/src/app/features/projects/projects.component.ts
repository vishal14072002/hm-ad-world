import { Component, OnInit, inject } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { ApiService } from '../../core/services/api.service';
import { AuthService } from '../../core/services/auth.service';
import { Project, ProjectMemberRow, UserRow } from '../../core/models/types';
import { BadgeComponent } from '../../shared/components/badge/badge.component';
import { FilterBarComponent, FilterDef } from '../../shared/components/filter-bar/filter-bar.component';
import { FormModalComponent, ModalField } from '../../shared/components/form-modal/form-modal.component';
import { HasPermissionDirective } from '../../core/directives/has-permission.directive';
import {
  ALL_PROJECT_STATUSES,
  CLIENT_TYPE_OPTIONS,
  PROJECT_MEMBER_ROLES,
  PROJECT_SERVICE_OPTIONS,
  formatClientType,
  getStatusesForService,
  todayLocalDate,
} from '../../core/constants/project-options';

@Component({
  selector: 'app-projects',
  standalone: true,
  imports: [CommonModule, FormsModule, BadgeComponent, FilterBarComponent, FormModalComponent, HasPermissionDirective],
  templateUrl: './projects.component.html',
  styleUrl: './projects.component.css',
})
export class ProjectsComponent implements OnInit {
  private api = inject(ApiService);
  auth = inject(AuthService);

  projects: Project[] = [];
  users: UserRow[] = [];
  filters: Record<string, string> = {};
  loading = true;
  skeletonRows = [1, 2, 3, 4];

  modalOpen = false;
  editingProject: Project | null = null;
  selectedService = 'Website';
  selectedStartDate = todayLocalDate();
  modalError = '';

  // Project members modal state (opens instantly from cached p.members)
  membersModalProject: Project | null = null;
  projectMembers: ProjectMemberRow[] = [];
  memberRoles = PROJECT_MEMBER_ROLES;
  addMemberUserId: number | '' = '';
  addMemberRole = 'Contributor';
  addingMember = false;
  removingUserId: number | null = null;
  memberError = '';

  readonly clientTypeLabel = formatClientType;

  get availableUsersToAdd(): UserRow[] {
    const existingIds = new Set(this.projectMembers.map((m) => m.userId));
    return this.users.filter((u) => !existingIds.has(u.id));
  }

  get filterDefs(): FilterDef[] {
    return [
      { key: 'q', label: 'Search projects', type: 'search' },
      { key: 'clientType', label: 'All client types', type: 'select', options: CLIENT_TYPE_OPTIONS },
      { key: 'service', label: 'All services', type: 'select', options: PROJECT_SERVICE_OPTIONS },
      { key: 'status', label: 'All statuses', type: 'select', options: ALL_PROJECT_STATUSES.map((v) => ({ label: v, value: v })) },
      { key: 'ownerId', label: 'All owners', type: 'select', options: this.users.map((u) => ({ label: u.name, value: u.id })) },
      { key: 'from', label: 'From', type: 'date' },
      { key: 'to', label: 'To', type: 'date' },
    ];
  }

  get modalFields(): ModalField[] {
    const p = this.editingProject;
    const today = todayLocalDate();
    const statusOptions = getStatusesForService(this.selectedService);
    const defaultStatus = p && statusOptions.some((o) => o.value === p.status)
      ? p.status
      : statusOptions[0]?.value || 'Planning';

    const fields: ModalField[] = [
      { key: 'name', label: 'Project name', placeholder: 'e.g. Website Revamp', defaultValue: p?.name || '', full: true, required: true },
      { key: 'ownerId', label: 'Owner', type: 'select', defaultValue: p?.ownerId ?? this.users[0]?.id, options: this.users.map((u) => ({ label: u.name, value: u.id })) },
      { key: 'clientType', label: 'Client type', type: 'select', defaultValue: p?.clientType || 'OneTime', options: CLIENT_TYPE_OPTIONS },
      { key: 'service', label: 'Service', type: 'select', defaultValue: this.selectedService, options: PROJECT_SERVICE_OPTIONS },
      { key: 'status', label: 'Status', type: 'select', defaultValue: defaultStatus, options: statusOptions },
      {
        key: 'startDate',
        label: 'Start date',
        type: 'date',
        defaultValue: p?.startDate || today,
        min: p ? undefined : today,
        required: true,
      },
      {
        key: 'dueDate',
        label: 'Due date',
        type: 'date',
        defaultValue: p?.dueDate || '',
        min: this.selectedStartDate || today,
        required: true,
      },
    ];

    if (this.auth.isAdmin) {
      fields.push({
        key: 'budgetRupees',
        label: 'Budget (₹) — Admin only',
        type: 'number',
        min: 0,
        placeholder: 'e.g. 250000',
        defaultValue: p?.budgetRupees ?? '',
        full: true,
        required: true,
      });
    }

    return fields;
  }

  ngOnInit() {
    this.api.getUsers().subscribe((u) => (this.users = u));
    this.load();
  }

  load() {
    this.loading = true;
    this.api.getProjects(this.filters).subscribe({
      next: (res) => {
        this.projects = res.items;
        this.loading = false;
      },
      error: () => {
        this.loading = false;
      },
    });
  }

  onFilter(f: Record<string, string>) {
    this.filters = f;
    this.load();
  }

  openNew() {
    this.editingProject = null;
    this.selectedService = 'Website';
    this.selectedStartDate = todayLocalDate();
    this.modalError = '';
    this.modalOpen = true;
  }

  openEdit(p: Project) {
    this.editingProject = p;
    this.selectedService = p.service || 'Website';
    this.selectedStartDate = p.startDate || todayLocalDate();
    this.modalError = '';
    this.modalOpen = true;
  }

  onModalFieldChange(ev: { key: string; value: any }) {
    if (ev.key === 'service') {
      this.selectedService = ev.value;
    } else if (ev.key === 'startDate') {
      this.selectedStartDate = ev.value;
    }
  }

  saveProject(v: Record<string, any>) {
    const today = todayLocalDate();
    if (!v['name']?.trim()) { this.modalError = 'Enter a project name.'; return; }
    if (!v['startDate'] || !v['dueDate']) { this.modalError = 'Choose both dates.'; return; }
    if (!this.editingProject && v['startDate'] < today) {
      this.modalError = `Start date must be today (${today}) or later.`;
      return;
    }
    if (v['dueDate'] < v['startDate']) { this.modalError = 'Due date must be on or after start date.'; return; }

    const payload: any = {
      name: v['name'].trim(),
      ownerId: Number(v['ownerId']),
      clientType: v['clientType'] || 'OneTime',
      service: v['service'] || 'Website',
      status: v['status'],
      startDate: v['startDate'],
      dueDate: v['dueDate'],
    };

    if (this.auth.isAdmin) {
      const bud = Number(v['budgetRupees']);
      if (!(bud > 0)) { this.modalError = 'Enter a budget greater than 0.'; return; }
      payload.budgetRupees = bud;
    }

    const req = this.editingProject
      ? this.api.updateProject(this.editingProject.id, payload)
      : this.api.createProject(payload);

    req.subscribe({
      next: () => { this.modalOpen = false; this.load(); },
      error: (e) => { this.modalError = e?.error?.message || 'Could not save project.'; },
    });
  }

  openMembersModal(p: Project) {
    this.membersModalProject = p;
    this.projectMembers = [...(p.members || [])];
    this.memberError = '';
    this.addMemberRole = 'Contributor';
    this.addMemberUserId = '';
    if (!this.users.length) {
      this.api.getUsers().subscribe((u) => {
        this.users = u;
        this.resetNextAvailableMember();
      });
    } else {
      this.resetNextAvailableMember();
    }
  }

  private resetNextAvailableMember() {
    const next = this.availableUsersToAdd[0];
    this.addMemberUserId = next ? next.id : '';
  }

  closeMembersModal() {
    this.membersModalProject = null;
    this.projectMembers = [];
    this.memberError = '';
  }

  addMember() {
    if (!this.membersModalProject || !this.addMemberUserId) {
      this.memberError = 'Select a user to add.';
      return;
    }
    this.memberError = '';
    this.addingMember = true;
    const targetProject = this.membersModalProject;

    this.api.addProjectMember(targetProject.id, Number(this.addMemberUserId), this.addMemberRole).subscribe({
      next: (added) => {
        this.addingMember = false;
        const exists = this.projectMembers.findIndex((m) => m.userId === added.userId);
        if (exists >= 0) {
          this.projectMembers[exists] = added;
        } else {
          this.projectMembers = [...this.projectMembers, added];
        }
        targetProject.members = [...this.projectMembers];
        this.resetNextAvailableMember();
      },
      error: (e) => {
        this.addingMember = false;
        this.memberError = e?.error?.message || 'Could not add member.';
      },
    });
  }

  removeMember(userId: number) {
    if (!this.membersModalProject) return;
    this.removingUserId = userId;
    const targetProject = this.membersModalProject;

    this.api.removeProjectMember(targetProject.id, userId).subscribe({
      next: () => {
        this.removingUserId = null;
        this.projectMembers = this.projectMembers.filter((m) => m.userId !== userId);
        targetProject.members = [...this.projectMembers];
        this.resetNextAvailableMember();
      },
      error: (e) => {
        this.removingUserId = null;
        this.memberError = e?.error?.message || 'Could not remove member.';
      },
    });
  }
}
