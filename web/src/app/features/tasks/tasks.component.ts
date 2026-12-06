import { Component, OnInit, inject } from '@angular/core';
import { CommonModule } from '@angular/common';
import { ApiService } from '../../core/services/api.service';
import { Project, TaskItem, UserRow } from '../../core/models/types';
import { BadgeComponent } from '../../shared/components/badge/badge.component';
import { FilterBarComponent, FilterDef } from '../../shared/components/filter-bar/filter-bar.component';
import { FormModalComponent, ModalField } from '../../shared/components/form-modal/form-modal.component';
import { HasPermissionDirective } from '../../core/directives/has-permission.directive';

@Component({
  selector: 'app-tasks',
  standalone: true,
  imports: [CommonModule, BadgeComponent, FilterBarComponent, FormModalComponent, HasPermissionDirective],
  templateUrl: './tasks.component.html',
  styleUrl: './tasks.component.css',
})
export class TasksComponent implements OnInit {
  private api = inject(ApiService);
  tasks: TaskItem[] = [];
  projects: Project[] = [];
  users: UserRow[] = [];
  filters: Record<string, string> = {};
  modalOpen = false;
  editingTask: TaskItem | null = null;
  modalError = '';

  get filterDefs(): FilterDef[] {
    return [
      { key: 'q', label: 'Search tasks', type: 'search' },
      { key: 'projectId', label: 'All projects', type: 'select', options: this.projects.map((p) => ({ label: p.name, value: p.id })) },
      { key: 'assigneeId', label: 'All assignees', type: 'select', options: this.users.map((u) => ({ label: u.name, value: u.id })) },
      { key: 'priority', label: 'All priorities', type: 'select', options: ['High', 'Medium', 'Low'].map((v) => ({ label: v, value: v })) },
      { key: 'status', label: 'All statuses', type: 'select', options: ['To Do', 'In Progress', 'Review', 'Done'].map((v) => ({ label: v, value: v })) },
      { key: 'from', label: 'Due from', type: 'date' },
      { key: 'to', label: 'Due to', type: 'date' },
    ];
  }

  get modalFields(): ModalField[] {
    const t = this.editingTask;
    return [
      { key: 'title', label: 'Task title', placeholder: 'What needs to be done?', defaultValue: t?.title || '', full: true, required: true },
      { key: 'projectId', label: 'Project', type: 'select', defaultValue: t?.projectId ?? this.projects[0]?.id, options: this.projects.map((p) => ({ label: p.name, value: p.id })) },
      { key: 'assigneeId', label: 'Assignee', type: 'select', defaultValue: t?.assigneeId ?? this.users[0]?.id, options: this.users.map((u) => ({ label: u.name, value: u.id })) },
      { key: 'priority', label: 'Priority', type: 'select', defaultValue: t?.priority || 'Medium', options: ['High', 'Medium', 'Low'].map((v) => ({ label: v, value: v })) },
      { key: 'status', label: 'Status', type: 'select', defaultValue: t?.status || 'To Do', options: ['To Do', 'In Progress', 'Review', 'Done'].map((v) => ({ label: v, value: v })) },
      { key: 'dueDate', label: 'Due date', type: 'date', defaultValue: t?.dueDate || '', full: true, required: true },
    ];
  }

  ngOnInit() {
    this.api.getProjects().subscribe((r) => (this.projects = r.items));
    this.api.getUsers().subscribe((u) => (this.users = u));
    this.load();
  }

  load() { this.api.getTasks(this.filters).subscribe((r) => (this.tasks = r.items)); }
  onFilter(f: Record<string, string>) { this.filters = f; this.load(); }
  openNew() { this.editingTask = null; this.modalError = ''; this.modalOpen = true; }
  openEdit(t: TaskItem) { this.editingTask = t; this.modalError = ''; this.modalOpen = true; }

  saveTask(v: Record<string, any>) {
    if (!v['title']) { this.modalError = 'Enter a task title.'; return; }
    if (!v['dueDate']) { this.modalError = 'Choose a due date.'; return; }

    const req = this.editingTask
      ? this.api.updateTask(this.editingTask.id, v)
      : this.api.createTask(v);

    req.subscribe({
      next: () => { this.modalOpen = false; this.load(); },
      error: (e) => { this.modalError = e?.error?.message || 'Failed to save task.'; },
    });
  }
}
