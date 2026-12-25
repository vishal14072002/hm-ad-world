import { Component, OnInit, inject } from '@angular/core';
import { forkJoin, of } from 'rxjs';
import { catchError } from 'rxjs/operators';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { ApiService } from '../../core/services/api.service';
import { AuthService } from '../../core/services/auth.service';
import { ToastService } from '../../core/services/toast.service';
import { Project, ProjectInviteRow, ProjectMemberRow, UserRow } from '../../core/models/types';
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
  private toast = inject(ToastService);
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
  selectedMemberIds: number[] = [];
  memberDropdownOpen = false;
  addMemberRole = 'Contributor';
  addingMember = false;
  removingUserId: number | null = null;
  memberError = '';

  // Invite by email state
  projectInvites: ProjectInviteRow[] = [];
  invitesLoading = false;
  inviteEmail = '';
  inviteName = '';
  inviteType: 'Employee' | 'Client' = 'Employee';
  inviteRole = 'Contributor';
  sendingInvite = false;
  inviteError = '';
  lastCreatedInviteUrl = '';
  lastInviteEmailSent: boolean | null = null;
  busyInviteId: number | null = null;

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
      {
        key: 'memberIds',
        label: 'Members',
        type: 'multiselect',
        options: this.users.map((u) => ({ label: `${u.name} (${u.jobTitle})`, value: u.id })),
        defaultValue: p ? (p.members || []).map((m) => m.userId) : [],
        full: true,
      },
    ];

    if (!p) {
      fields.push(
        {
          key: 'inviteEmails',
          label: 'Invite by email (optional)',
          type: 'text',
          placeholder: 'e.g. client@company.com (comma-separated for multiple)',
          defaultValue: '',
        },
        {
          key: 'inviteType',
          label: 'Invite role',
          type: 'select',
          defaultValue: 'Client',
          options: [
            { label: 'Client (View + Discuss)', value: 'Client' },
            { label: 'Employee (Member)', value: 'Employee' },
          ],
        },
      );
    }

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

    const rawEmails: string = (v['inviteEmails'] || '').toString();
    const inviteEmails = !this.editingProject
      ? rawEmails
          .split(/[,;\s]+/)
          .map((e) => e.trim())
          .filter((e) => e.includes('@'))
      : [];
    const inviteType: 'Client' | 'Employee' = v['inviteType'] === 'Employee' ? 'Employee' : 'Client';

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
      if (!(bud > 0)) { this.modalError = 'Enter a budget greater than 0.'; return; }
      payload.budgetRupees = bud;
    }

    const req = this.editingProject
      ? this.api.updateProject(this.editingProject.id, payload)
      : this.api.createProject(payload);

    req.subscribe({
      next: (created: any) => {
        if (inviteEmails.length && created?.id) {
          forkJoin(
            inviteEmails.map((email) =>
              this.api
                .createProjectInvite(created.id, {
                  email,
                  inviteType,
                  roleInProject: inviteType === 'Client' ? 'Client' : 'Contributor',
                })
                .pipe(catchError(() => of(null))),
            ),
          ).subscribe((results) => {
            const sent = results.filter((r) => r?.emailSent).length;
            if (sent) this.toast.success(`${sent} invite email${sent > 1 ? 's' : ''} sent!`);
            this.modalOpen = false;
            this.load();
          });
        } else {
          this.modalOpen = false;
          this.load();
        }
      },
      error: (e) => { this.modalError = e?.error?.message || 'Could not save project.'; },
    });
  }

  get selectedMemberSummary(): string {
    if (!this.availableUsersToAdd.length) return 'All users added';
    if (!this.selectedMemberIds.length) return 'Select members…';
    if (this.selectedMemberIds.length === 1) {
      const u = this.availableUsersToAdd.find((x) => x.id === this.selectedMemberIds[0]);
      return u ? `${u.name} (${u.jobTitle})` : '1 member selected';
    }
    return `${this.selectedMemberIds.length} members selected`;
  }

  toggleMemberDropdown(ev: MouseEvent) {
    ev.stopPropagation();
    if (!this.availableUsersToAdd.length) return;
    this.memberDropdownOpen = !this.memberDropdownOpen;
  }

  isMemberSelected(userId: number): boolean {
    return this.selectedMemberIds.includes(userId);
  }

  toggleMemberSelection(userId: number) {
    if (this.selectedMemberIds.includes(userId)) {
      this.selectedMemberIds = this.selectedMemberIds.filter((id) => id !== userId);
    } else {
      this.selectedMemberIds = [...this.selectedMemberIds, userId];
    }
  }

  openMembersModal(p: Project) {
    this.membersModalProject = p;
    this.projectMembers = [...(p.members || [])];
    this.memberError = '';
    this.addMemberRole = 'Contributor';
    this.selectedMemberIds = [];
    this.memberDropdownOpen = false;

    this.projectInvites = [];
    this.inviteEmail = '';
    this.inviteName = '';
    this.inviteType = 'Employee';
    this.inviteRole = 'Contributor';
    this.inviteError = '';
    this.lastCreatedInviteUrl = '';
    this.lastInviteEmailSent = null;
    this.loadInvites(p.id);

    if (!this.users.length) {
      this.api.getUsers().subscribe((u) => { this.users = u; });
    }
  }

  closeMembersModal() {
    this.membersModalProject = null;
    this.projectMembers = [];
    this.selectedMemberIds = [];
    this.memberDropdownOpen = false;
    this.memberError = '';
    this.projectInvites = [];
    this.inviteError = '';
    this.lastCreatedInviteUrl = '';
    this.lastInviteEmailSent = null;
  }

  onInviteTypeChange() {
    if (this.inviteType === 'Client') {
      this.inviteRole = 'Client';
    } else if (this.inviteRole === 'Client') {
      this.inviteRole = 'Contributor';
    }
  }

  loadInvites(projectId: number) {
    this.invitesLoading = true;
    this.api.getProjectInvites(projectId).subscribe({
      next: (items) => {
        this.projectInvites = items;
        this.invitesLoading = false;
      },
      error: () => {
        this.invitesLoading = false;
      },
    });
  }

  sendInvite() {
    if (!this.membersModalProject) return;
    const email = this.inviteEmail.trim();
    if (!email || !email.includes('@')) {
      this.inviteError = 'Enter a valid email address.';
      return;
    }

    this.inviteError = '';
    this.sendingInvite = true;
    const targetProject = this.membersModalProject;

    this.api
      .createProjectInvite(targetProject.id, {
        email,
        name: this.inviteName.trim() || undefined,
        inviteType: this.inviteType,
        roleInProject: this.inviteType === 'Client' ? 'Client' : this.inviteRole,
      })
      .subscribe({
        next: (res) => {
          this.sendingInvite = false;
          this.projectInvites = [res.invite, ...this.projectInvites];
          this.lastCreatedInviteUrl = res.inviteUrl;
          this.lastInviteEmailSent = res.emailSent;
          this.inviteEmail = '';
          this.inviteName = '';
        },
        error: (e) => {
          this.sendingInvite = false;
          this.inviteError = e?.error?.message || 'Could not create invite.';
        },
      });
  }

  copyInviteLink(url: string) {
    if (!url) return;
    navigator.clipboard?.writeText(url).then(
      () => this.toast.success('Invite link copied to clipboard'),
      () => this.toast.error('Could not copy link. Please copy it manually.'),
    );
  }

  resendInvite(inv: ProjectInviteRow) {
    if (!this.membersModalProject) return;
    this.busyInviteId = inv.id;
    this.api.resendProjectInvite(this.membersModalProject.id, inv.id).subscribe({
      next: (res) => {
        this.busyInviteId = null;
        this.projectInvites = this.projectInvites.map((x) => (x.id === inv.id ? res.invite : x));
        this.lastCreatedInviteUrl = res.inviteUrl;
        this.lastInviteEmailSent = res.emailSent;
      },
      error: (e) => {
        this.busyInviteId = null;
        this.inviteError = e?.error?.message || 'Could not resend invite.';
      },
    });
  }

  revokeInvite(inv: ProjectInviteRow) {
    if (!this.membersModalProject) return;
    this.busyInviteId = inv.id;
    this.api.revokeProjectInvite(this.membersModalProject.id, inv.id).subscribe({
      next: () => {
        this.busyInviteId = null;
        this.projectInvites = this.projectInvites.map((x) => (x.id === inv.id ? { ...x, status: 'Revoked' } : x));
      },
      error: (e) => {
        this.busyInviteId = null;
        this.inviteError = e?.error?.message || 'Could not revoke invite.';
      },
    });
  }

  addMember() {
    if (!this.membersModalProject || !this.selectedMemberIds.length) {
      this.memberError = 'Select at least one member to add.';
      return;
    }
    this.memberError = '';
    this.memberDropdownOpen = false;
    this.addingMember = true;
    const targetProject = this.membersModalProject;
    const idsToAdd = [...this.selectedMemberIds];

    forkJoin(
      idsToAdd.map((uid) => this.api.addProjectMember(targetProject.id, uid, this.addMemberRole))
    ).subscribe({
      next: (addedList) => {
        this.addingMember = false;
        const merged = [...this.projectMembers];
        for (const added of addedList) {
          const idx = merged.findIndex((m) => m.userId === added.userId);
          if (idx >= 0) merged[idx] = added;
          else merged.push(added);
        }
        this.projectMembers = merged;
        targetProject.members = [...merged];
        this.selectedMemberIds = [];
      },
      error: (e) => {
        this.addingMember = false;
        this.memberError = e?.error?.message || 'Could not add selected members.';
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
      },
      error: (e) => {
        this.removingUserId = null;
        this.memberError = e?.error?.message || 'Could not remove member.';
      },
    });
  }
}
