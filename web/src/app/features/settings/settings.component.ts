import { Component, OnInit, inject } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { ApiService } from '../../core/services/api.service';
import { AuthService } from '../../core/services/auth.service';
import { UserRow } from '../../core/models/types';
import { FormModalComponent, ModalField } from '../../shared/components/form-modal/form-modal.component';
import { HasPermissionDirective } from '../../core/directives/has-permission.directive';

@Component({
  selector: 'app-settings',
  standalone: true,
  imports: [CommonModule, FormsModule, FormModalComponent, HasPermissionDirective],
  templateUrl: './settings.component.html',
  styleUrl: './settings.component.css',
})
export class SettingsComponent implements OnInit {
  private api = inject(ApiService);
  auth = inject(AuthService);

  roles: any[] = [];
  permissions: any[] = [];
  scopeMap = new Map<string, string>();
  users: UserRow[] = [];
  prefs: any = null;
  savedMsg = '';

  modalMode: 'addRole' | 'editRole' | 'addUser' | 'editUser' | null = null;
  editingRole: any = null;
  editingUser: UserRow | null = null;
  modalError = '';

  get modalTitle() {
    if (this.modalMode === 'addRole') return 'Add role';
    if (this.modalMode === 'editRole') return 'Edit role';
    if (this.modalMode === 'addUser') return 'Add user';
    return 'Edit user';
  }

  get modalOkLabel() {
    if (this.modalMode === 'addRole') return 'Create role';
    if (this.modalMode === 'editRole') return 'Save role';
    if (this.modalMode === 'addUser') return 'Create user';
    return 'Save user';
  }

  get modalFields(): ModalField[] {
    if (this.modalMode === 'addRole' || this.modalMode === 'editRole') {
      return [
        { key: 'name', label: 'Role name', placeholder: 'e.g. Manager, Employee', defaultValue: this.editingRole?.name || '', full: true, required: true },
        { key: 'description', label: 'Description', placeholder: 'Short role summary', defaultValue: this.editingRole?.description || '', full: true },
      ];
    }
    const isEdit = this.modalMode === 'editUser';
    const fields: ModalField[] = [
      { key: 'name', label: 'Full name', placeholder: 'e.g. Aarav Mehta', defaultValue: this.editingUser?.name || '', required: true },
      { key: 'email', label: 'Email', type: 'email', placeholder: 'aarav@company.com', defaultValue: this.editingUser?.email || '', required: true },
    ];
    if (!isEdit) {
      fields.push({ key: 'password', label: 'Password', type: 'password', placeholder: 'Min 6 characters', required: true });
    }
    fields.push(
      { key: 'jobTitle', label: 'Job title', placeholder: 'e.g. Project Lead', defaultValue: this.editingUser?.jobTitle || '', required: true },
      { key: 'roleId', label: 'Role', type: 'select', defaultValue: this.editingUser?.roleId || this.roles[0]?.id, options: this.roles.map((r) => ({ label: r.name, value: r.id })), required: true },
      {
        key: 'managerId',
        label: 'Reports to (Manager)',
        type: 'select',
        defaultValue: this.editingUser?.managerId ?? '',
        options: [{ label: 'None (Top Level)', value: '' }, ...this.users.filter((u) => u.id !== this.editingUser?.id).map((u) => ({ label: `${u.name} (${u.jobTitle})`, value: u.id }))],
      },
      { key: 'workloadPct', label: 'Workload %', type: 'number', min: 0, defaultValue: this.editingUser?.workloadPct ?? 80, full: isEdit },
    );
    return fields;
  }

  ngOnInit() {
    this.loadAll();
  }

  loadAll() {
    this.api.getPermissionMatrix().subscribe((res) => {
      this.roles = res.roles;
      this.permissions = res.permissions;
      this.scopeMap.clear();
      for (const rp of res.rolePermissions) {
        this.scopeMap.set(`${rp.roleId}:${rp.permissionId}`, rp.scope);
      }
    });
    if (this.auth.hasPermission('users.manage')) {
      this.api.getUsers({ all: 'true' }).subscribe((u) => (this.users = u));
    }
    this.api.getPreferences().subscribe((p) => (this.prefs = p));
  }

  getScope(roleId: number, permId: number) {
    return this.scopeMap.get(`${roleId}:${permId}`) || 'none';
  }

  setScope(roleId: number, permId: number, scope: string) {
    this.scopeMap.set(`${roleId}:${permId}`, scope);
  }

  saveMatrix() {
    const entries: Array<{ roleId: number; permissionId: number; scope: string }> = [];
    for (const r of this.roles) {
      for (const p of this.permissions) {
        entries.push({ roleId: r.id, permissionId: p.id, scope: this.getScope(r.id, p.id) });
      }
    }
    this.api.updatePermissionMatrix(entries).subscribe(() => {
      this.savedMsg = 'Saved!';
      setTimeout(() => (this.savedMsg = ''), 2000);
    });
  }

  savePrefs() {
    this.api.updatePreferences(this.prefs).subscribe();
  }

  openAddRole() { this.editingRole = null; this.modalError = ''; this.modalMode = 'addRole'; }
  openEditRole(r: any) { this.editingRole = r; this.modalError = ''; this.modalMode = 'editRole'; }
  openAddUser() { this.editingUser = null; this.modalError = ''; this.modalMode = 'addUser'; }
  openEditUser(u: UserRow) { this.editingUser = u; this.modalError = ''; this.modalMode = 'editUser'; }

  submitModal(v: Record<string, any>) {
    if (this.modalMode === 'addRole' || this.modalMode === 'editRole') {
      if (!v['name']?.trim()) { this.modalError = 'Enter a role name.'; return; }
      const payload = { name: v['name'].trim(), description: v['description']?.trim() || '' };
      const req = this.modalMode === 'addRole'
        ? this.api.createRole(payload)
        : this.api.updateRole(this.editingRole.id, payload);
      req.subscribe({
        next: () => { this.modalMode = null; this.loadAll(); },
        error: (e) => { this.modalError = e?.error?.message || 'Could not save role.'; },
      });
      return;
    }

    if (!v['name']?.trim() || !v['email']?.trim() || !v['jobTitle']?.trim() || !v['roleId']) {
      this.modalError = 'Fill in all required user fields.';
      return;
    }
    if (this.modalMode === 'addUser' && !v['password']) {
      this.modalError = 'Enter a password for the new user.';
      return;
    }

    const payload: any = {
      name: v['name'].trim(),
      email: v['email'].trim(),
      jobTitle: v['jobTitle'].trim(),
      roleId: Number(v['roleId']),
      managerId: v['managerId'] ? Number(v['managerId']) : null,
      workloadPct: Number(v['workloadPct'] || 80),
    };
    if (this.modalMode === 'addUser') payload.password = v['password'];

    const req = this.modalMode === 'addUser'
      ? this.api.createUser(payload)
      : this.api.updateUser(this.editingUser!.id, payload);

    req.subscribe({
      next: () => { this.modalMode = null; this.loadAll(); },
      error: (e) => { this.modalError = e?.error?.message || 'Could not save user.'; },
    });
  }

  toggleActive(u: UserRow) {
    this.api.updateUser(u.id, { isActive: !u.isActive }).subscribe(() => this.loadAll());
  }
}
