import { Component, OnInit, inject } from '@angular/core';
import { CommonModule } from '@angular/common';
import { ApiService } from '../../core/services/api.service';
import { Project, TaskItem, UserRow } from '../../core/models/types';
import { BadgeComponent } from '../../shared/components/badge/badge.component';
import { FilterBarComponent, FilterDef } from '../../shared/components/filter-bar/filter-bar.component';

@Component({
  selector: 'app-board',
  standalone: true,
  imports: [CommonModule, BadgeComponent, FilterBarComponent],
  templateUrl: './board.component.html',
  styleUrl: './board.component.css',
})
export class BoardComponent implements OnInit {
  private api = inject(ApiService);
  statuses = ['To Do', 'In Progress', 'Review', 'Done'];
  tasks: TaskItem[] = [];
  projects: Project[] = [];
  users: UserRow[] = [];
  filters: Record<string, string> = {};
  draggedId: number | null = null;
  overCol = '';

  get filterDefs(): FilterDef[] {
    return [
      { key: 'q', label: 'Search tasks', type: 'search' },
      { key: 'projectId', label: 'All projects', type: 'select', options: this.projects.map((p) => ({ label: p.name, value: p.id })) },
      { key: 'assigneeId', label: 'All assignees', type: 'select', options: this.users.map((u) => ({ label: u.name, value: u.id })) },
      { key: 'priority', label: 'All priorities', type: 'select', options: ['High', 'Medium', 'Low'].map((v) => ({ label: v, value: v })) },
    ];
  }

  ngOnInit() {
    this.api.getProjects().subscribe((r) => (this.projects = r.items));
    this.api.getUsers().subscribe((u) => (this.users = u));
    this.load();
  }

  load() { this.api.getTasks(this.filters).subscribe((r) => (this.tasks = r.items)); }
  onFilter(f: Record<string, string>) { this.filters = f; this.load(); }
  tasksFor(s: string) { return this.tasks.filter((t) => t.status === s); }

  onDragOver(e: DragEvent, col: string) { e.preventDefault(); this.overCol = col; }
  onDrop(e: DragEvent, status: string) {
    e.preventDefault();
    this.overCol = '';
    if (!this.draggedId) return;
    this.api.updateTask(this.draggedId, { status }).subscribe(() => this.load());
    this.draggedId = null;
  }
}
