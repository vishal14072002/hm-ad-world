import { Component, OnInit, inject } from '@angular/core';
import { CommonModule } from '@angular/common';
import { ApiService } from '../../core/services/api.service';
import { ActivityLogItem, UserRow } from '../../core/models/types';
import { FilterBarComponent, FilterDef } from '../../shared/components/filter-bar/filter-bar.component';

@Component({
  selector: 'app-activity',
  standalone: true,
  imports: [CommonModule, FilterBarComponent],
  templateUrl: './activity.component.html',
  styleUrl: './activity.component.css',
})
export class ActivityComponent implements OnInit {
  private api = inject(ApiService);
  items: ActivityLogItem[] = [];
  users: UserRow[] = [];
  filters: Record<string, string> = {};

  get filterDefs(): FilterDef[] {
    return [
      { key: 'q', label: 'Search activity', type: 'search' },
      { key: 'actor', label: 'All people', type: 'select', options: [...this.users.map((u) => ({ label: u.name, value: u.name })), { label: 'System', value: 'System' }] },
    ];
  }

  ngOnInit() {
    this.api.getUsers().subscribe((u) => (this.users = u));
    this.load();
  }
  load() { this.api.getActivity(this.filters).subscribe((a) => (this.items = a)); }
  onFilter(f: Record<string, string>) { this.filters = f; this.load(); }
}
