import { Component, OnInit, inject } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { ApiService } from '../../core/services/api.service';
import { IssueItem, Project, UserRow } from '../../core/models/types';
import { BadgeComponent } from '../../shared/components/badge/badge.component';
import { FilterBarComponent, FilterDef } from '../../shared/components/filter-bar/filter-bar.component';
import { FormModalComponent, ModalField } from '../../shared/components/form-modal/form-modal.component';
import { HasPermissionDirective } from '../../core/directives/has-permission.directive';

@Component({
  selector: 'app-issues',
  standalone: true,
  imports: [CommonModule, FormsModule, BadgeComponent, FilterBarComponent, FormModalComponent, HasPermissionDirective],
  templateUrl: './issues.component.html',
  styleUrl: './issues.component.css',
})
export class IssuesComponent implements OnInit {
  private api = inject(ApiService);
  issues: IssueItem[] = [];
  projects: Project[] = [];
  users: UserRow[] = [];
  filters: Record<string, string> = {};
  modalOpen = false;
  modalError = '';

  get filterDefs(): FilterDef[] {
    return [
      { key: 'q', label: 'Search issues', type: 'search' },
      { key: 'projectId', label: 'All projects', type: 'select', options: this.projects.map((p) => ({ label: p.name, value: p.id })) },
      { key: 'severity', label: 'All severities', type: 'select', options: ['Critical', 'High', 'Medium', 'Low'].map((v) => ({ label: v, value: v })) },
      { key: 'status', label: 'All statuses', type: 'select', options: ['Open', 'In Progress', 'Resolved'].map((v) => ({ label: v, value: v })) },
      { key: 'ownerId', label: 'All owners', type: 'select', options: this.users.map((u) => ({ label: u.name, value: u.id })) },
    ];
  }

  get modalFields(): ModalField[] {
    return [
      { key: 'title', label: 'Issue title', placeholder: 'What went wrong?', full: true, required: true },
      { key: 'projectId', label: 'Project', type: 'select', options: this.projects.map((p) => ({ label: p.name, value: p.id })) },
      { key: 'severity', label: 'Severity', type: 'select', options: ['Critical', 'High', 'Medium', 'Low'].map((v) => ({ label: v, value: v })), defaultValue: 'Medium' },
      { key: 'ownerId', label: 'Assign to', type: 'select', options: this.users.map((u) => ({ label: u.name, value: u.id })), full: true },
    ];
  }

  ngOnInit() {
    this.api.getProjects().subscribe((r) => (this.projects = r.items));
    this.api.getUsers().subscribe((u) => (this.users = u));
    this.load();
  }
  load() { this.api.getIssues(this.filters).subscribe((i) => (this.issues = i)); }
  onFilter(f: Record<string, string>) { this.filters = f; this.load(); }
  changeStatus(id: number, status: string) { this.api.updateIssueStatus(id, status).subscribe(() => this.load()); }
  openNew() { this.modalError = ''; this.modalOpen = true; }

  createIssue(v: Record<string, any>) {
    if (!v['title']) { this.modalError = 'Enter an issue title.'; return; }
    this.api.createIssue(v).subscribe({
      next: () => { this.modalOpen = false; this.load(); },
      error: (e) => { this.modalError = e?.error?.message || 'Failed to report issue.'; },
    });
  }
}
