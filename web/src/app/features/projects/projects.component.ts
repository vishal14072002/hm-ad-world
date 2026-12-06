import { Component, OnInit, inject } from '@angular/core';
import { CommonModule } from '@angular/common';
import { ApiService } from '../../core/services/api.service';
import { Project, UserRow } from '../../core/models/types';
import { BadgeComponent } from '../../shared/components/badge/badge.component';
import { FilterBarComponent, FilterDef } from '../../shared/components/filter-bar/filter-bar.component';
import { FormModalComponent, ModalField } from '../../shared/components/form-modal/form-modal.component';
import { HasPermissionDirective } from '../../core/directives/has-permission.directive';

@Component({
  selector: 'app-projects',
  standalone: true,
  imports: [CommonModule, BadgeComponent, FilterBarComponent, FormModalComponent, HasPermissionDirective],
  templateUrl: './projects.component.html',
  styleUrl: './projects.component.css',
})
export class ProjectsComponent implements OnInit {
  private api = inject(ApiService);
  projects: Project[] = [];
  users: UserRow[] = [];
  filters: Record<string, string> = {};
  modalOpen = false;
  editingProject: Project | null = null;
  modalError = '';

  get filterDefs(): FilterDef[] {
    return [
      { key: 'q', label: 'Search projects', type: 'search' },
      { key: 'status', label: 'All statuses', type: 'select', options: ['Planning', 'Active', 'OnHold', 'AtRisk', 'Completed'].map((v) => ({ label: v === 'OnHold' ? 'On Hold' : v === 'AtRisk' ? 'At Risk' : v, value: v })) },
      { key: 'ownerId', label: 'All owners', type: 'select', options: this.users.map((u) => ({ label: u.name, value: u.id })) },
      { key: 'from', label: 'From', type: 'date' },
      { key: 'to', label: 'To', type: 'date' },
    ];
  }

  get modalFields(): ModalField[] {
    const p = this.editingProject;
    const statusVal = p ? (p.status === 'On Hold' ? 'OnHold' : p.status === 'At Risk' ? 'AtRisk' : p.status) : 'Planning';
    return [
      { key: 'name', label: 'Project name', placeholder: 'e.g. Website Revamp', defaultValue: p?.name || '', full: true, required: true },
      { key: 'ownerId', label: 'Owner', type: 'select', defaultValue: p?.ownerId ?? this.users[0]?.id, options: this.users.map((u) => ({ label: u.name, value: u.id })) },
      { key: 'status', label: 'Status', type: 'select', defaultValue: statusVal, options: ['Planning', 'Active', 'OnHold', 'AtRisk', 'Completed'].map((v) => ({ label: v === 'OnHold' ? 'On Hold' : v === 'AtRisk' ? 'At Risk' : v, value: v })) },
      { key: 'startDate', label: 'Start date', type: 'date', defaultValue: p?.startDate || '2026-12-06', required: true },
      { key: 'dueDate', label: 'Due date', type: 'date', defaultValue: p?.dueDate || '', required: true },
      { key: 'budgetRupees', label: 'Budget (₹)', type: 'number', min: 1, placeholder: 'e.g. 250000', defaultValue: p?.budgetRupees || '', full: true, required: true },
    ];
  }

  ngOnInit() {
    this.api.getUsers().subscribe((u) => (this.users = u));
    this.load();
  }

  load() {
    this.api.getProjects(this.filters).subscribe((res) => (this.projects = res.items));
  }

  onFilter(f: Record<string, string>) {
    this.filters = f;
    this.load();
  }

  openNew() { this.editingProject = null; this.modalError = ''; this.modalOpen = true; }
  openEdit(p: Project) { this.editingProject = p; this.modalError = ''; this.modalOpen = true; }

  saveProject(v: Record<string, any>) {
    if (!v['name']) { this.modalError = 'Enter a project name.'; return; }
    if (!v['startDate'] || !v['dueDate']) { this.modalError = 'Choose both dates.'; return; }
    if (v['dueDate'] < v['startDate']) { this.modalError = 'Due date must be on or after start date.'; return; }
    const bud = Number(v['budgetRupees']);
    if (!(bud > 0)) { this.modalError = 'Enter a budget greater than 0.'; return; }

    const req = this.editingProject
      ? this.api.updateProject(this.editingProject.id, { ...v, budgetRupees: bud })
      : this.api.createProject({ ...v, budgetRupees: bud });

    req.subscribe({
      next: () => { this.modalOpen = false; this.load(); },
      error: (e) => { this.modalError = e?.error?.message || 'Could not save project.'; },
    });
  }
}
