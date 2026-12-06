import { Component, OnInit, inject } from '@angular/core';
import { CommonModule } from '@angular/common';
import { ApiService } from '../../core/services/api.service';
import { UserRow } from '../../core/models/types';
import { FilterBarComponent, FilterDef } from '../../shared/components/filter-bar/filter-bar.component';

@Component({
  selector: 'app-team',
  standalone: true,
  imports: [CommonModule, FilterBarComponent],
  templateUrl: './team.component.html',
  styleUrl: './team.component.css',
})
export class TeamComponent implements OnInit {
  private api = inject(ApiService);
  members: UserRow[] = [];
  filters: Record<string, string> = {};
  filterDefs: FilterDef[] = [
    { key: 'q', label: 'Search team', type: 'search' },
    { key: 'role', label: 'All roles', type: 'select', options: ['CEO', 'Director, Delivery', 'Director, Marketing', 'Project Lead', 'Designer', 'Developer', 'Marketing'].map((v) => ({ label: v, value: v })) },
  ];

  ngOnInit() { this.load(); }
  load() { this.api.getUsers(this.filters).subscribe((u) => (this.members = u)); }
  onFilter(f: Record<string, string>) { this.filters = f; this.load(); }
}
