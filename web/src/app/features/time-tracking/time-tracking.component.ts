import { Component, OnInit, inject } from '@angular/core';
import { CommonModule } from '@angular/common';
import { ApiService } from '../../core/services/api.service';
import { Project, TimesheetRow, UserRow } from '../../core/models/types';
import { FilterBarComponent, FilterDef } from '../../shared/components/filter-bar/filter-bar.component';
import { FormModalComponent, ModalField } from '../../shared/components/form-modal/form-modal.component';
import { HasPermissionDirective } from '../../core/directives/has-permission.directive';

@Component({
  selector: 'app-time-tracking',
  standalone: true,
  imports: [CommonModule, FilterBarComponent, FormModalComponent, HasPermissionDirective],
  templateUrl: './time-tracking.component.html',
  styleUrl: './time-tracking.component.css',
})
export class TimeTrackingComponent implements OnInit {
  private api = inject(ApiService);
  rows: TimesheetRow[] = [];
  users: UserRow[] = [];
  projects: Project[] = [];
  filters: Record<string, string> = {};
  modalOpen = false;
  modalError = '';

  get filterDefs(): FilterDef[] {
    return [{ key: 'userId', label: 'All people', type: 'select', options: this.users.map((u) => ({ label: u.name, value: u.id })) }];
  }

  get modalFields(): ModalField[] {
    return [
      { key: 'projectId', label: 'Project', type: 'select', options: this.projects.map((p) => ({ label: p.name, value: p.id })), full: true },
      { key: 'workDate', label: 'Date', type: 'date', defaultValue: '2026-12-05', required: true },
      { key: 'hours', label: 'Hours', type: 'number', min: 1, defaultValue: 2, required: true },
      { key: 'notes', label: 'Notes', placeholder: 'What did you work on?', full: true },
    ];
  }

  ngOnInit() {
    this.api.getUsers().subscribe((u) => (this.users = u));
    this.api.getProjects().subscribe((r) => (this.projects = r.items));
    this.load();
  }
  load() { this.api.getTimesheet(this.filters['userId']).subscribe((r) => (this.rows = r)); }
  onFilter(f: Record<string, string>) { this.filters = f; this.load(); }
  openLog() { this.modalError = ''; this.modalOpen = true; }

  submitLog(v: Record<string, any>) {
    const h = Number(v['hours']);
    if (!(h > 0 && h <= 24)) { this.modalError = 'Enter hours between 0.25 and 24.'; return; }
    this.api.logTime({ ...v, hours: h }).subscribe({
      next: () => { this.modalOpen = false; this.load(); },
      error: (e) => { this.modalError = e?.error?.message || 'Failed to log time.'; },
    });
  }
}
