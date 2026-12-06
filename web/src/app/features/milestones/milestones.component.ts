import { Component, OnInit, inject } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { ApiService } from '../../core/services/api.service';
import { AuthService } from '../../core/services/auth.service';
import { MilestoneItem, Project } from '../../core/models/types';
import { FilterBarComponent, FilterDef } from '../../shared/components/filter-bar/filter-bar.component';
import { FormModalComponent, ModalField } from '../../shared/components/form-modal/form-modal.component';
import { HasPermissionDirective } from '../../core/directives/has-permission.directive';

@Component({
  selector: 'app-milestones',
  standalone: true,
  imports: [CommonModule, FormsModule, FilterBarComponent, FormModalComponent, HasPermissionDirective],
  templateUrl: './milestones.component.html',
  styleUrl: './milestones.component.css',
})
export class MilestonesComponent implements OnInit {
  private api = inject(ApiService);
  auth = inject(AuthService);
  milestones: MilestoneItem[] = [];
  projects: Project[] = [];
  filters: Record<string, string> = {};
  modalOpen = false;
  modalError = '';

  get filterDefs(): FilterDef[] {
    return [
      { key: 'q', label: 'Search milestones', type: 'search' },
      { key: 'projectId', label: 'All projects', type: 'select', options: this.projects.map((p) => ({ label: p.name, value: p.id })) },
      { key: 'status', label: 'All statuses', type: 'select', options: ['Upcoming', 'At Risk', 'Reached'].map((v) => ({ label: v, value: v })) },
    ];
  }

  get modalFields(): ModalField[] {
    return [
      { key: 'title', label: 'Milestone title', placeholder: 'e.g. Design sign-off', full: true, required: true },
      { key: 'projectId', label: 'Project', type: 'select', options: this.projects.map((p) => ({ label: p.name, value: p.id })) },
      { key: 'status', label: 'Status', type: 'select', defaultValue: 'Upcoming', options: ['Upcoming', 'At Risk', 'Reached'].map((v) => ({ label: v, value: v })) },
      { key: 'dueDate', label: 'Due date', type: 'date', full: true, required: true },
    ];
  }

  ngOnInit() {
    this.api.getProjects().subscribe((r) => (this.projects = r.items));
    this.load();
  }
  load() { this.api.getMilestones(this.filters).subscribe((m) => (this.milestones = m)); }
  onFilter(f: Record<string, string>) { this.filters = f; this.load(); }
  openNew() { this.modalError = ''; this.modalOpen = true; }

  createMilestone(v: Record<string, any>) {
    if (!v['title']) { this.modalError = 'Enter a milestone title.'; return; }
    if (!v['dueDate']) { this.modalError = 'Choose a due date.'; return; }
    const status = v['status'] === 'At Risk' ? 'AtRisk' : v['status'];
    this.api.createMilestone({ ...v, status }).subscribe({
      next: () => { this.modalOpen = false; this.load(); },
      error: (e) => { this.modalError = e?.error?.message || 'Failed to add milestone.'; },
    });
  }

  changeStatus(id: number, statusLabel: string) {
    const status = statusLabel === 'At Risk' ? 'AtRisk' : statusLabel;
    this.api.updateMilestoneStatus(id, status).subscribe(() => this.load());
  }
}
