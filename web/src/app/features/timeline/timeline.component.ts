import { Component, OnInit, inject } from '@angular/core';
import { CommonModule } from '@angular/common';
import { ALL_PROJECT_STATUSES } from '../../core/constants/project-options';
import { ApiService } from '../../core/services/api.service';
import { Project, UserRow } from '../../core/models/types';
import { FilterBarComponent, FilterDef } from '../../shared/components/filter-bar/filter-bar.component';

@Component({
  selector: 'app-timeline',
  standalone: true,
  imports: [CommonModule, FilterBarComponent],
  templateUrl: './timeline.component.html',
  styleUrl: './timeline.component.css',
})
export class TimelineComponent implements OnInit {
  private api = inject(ApiService);
  projects: Project[] = [];
  users: UserRow[] = [];
  filters: Record<string, string> = {};
  private s0 = new Date('2026-09-01').getTime();
  private tot = (new Date('2027-02-01').getTime() - this.s0) / 864e5;

  get filterDefs(): FilterDef[] {
    return [
      { key: 'q', label: 'Search projects', type: 'search' },
      { key: 'status', label: 'All statuses', type: 'select', options: ALL_PROJECT_STATUSES.map((v) => ({ label: v, value: v })) },
      { key: 'ownerId', label: 'All owners', type: 'select', options: this.users.map((u) => ({ label: u.name, value: u.id })) },
    ];
  }

  ngOnInit() {
    this.api.getUsers().subscribe((u) => (this.users = u));
    this.load();
  }
  load() { this.api.getProjects(this.filters).subscribe((r) => (this.projects = r.items)); }
  onFilter(f: Record<string, string>) { this.filters = f; this.load(); }

  leftPct(start: string) { return Math.max(0, ((new Date(start).getTime() - this.s0) / 864e5 / this.tot) * 100); }
  widthPct(start: string, due: string) { return Math.max(2, ((new Date(due).getTime() - new Date(start).getTime()) / 864e5 / this.tot) * 100); }
}
