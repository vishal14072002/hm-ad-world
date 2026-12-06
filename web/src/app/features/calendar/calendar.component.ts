import { Component, OnInit, inject } from '@angular/core';
import { CommonModule } from '@angular/common';
import { ApiService } from '../../core/services/api.service';
import { FilterBarComponent, FilterDef } from '../../shared/components/filter-bar/filter-bar.component';

@Component({
  selector: 'app-calendar',
  standalone: true,
  imports: [CommonModule, FilterBarComponent],
  templateUrl: './calendar.component.html',
  styleUrl: './calendar.component.css',
})
export class CalendarComponent implements OnInit {
  private api = inject(ApiService);
  weekdays = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
  blanks = Array.from({ length: new Date(2026, 11, 1).getDay() }, (_, i) => i);
  days = Array.from({ length: 31 }, (_, i) => i + 1);
  events: Array<{ id: string; title: string; date: string }> = [];
  filters: Record<string, string> = {};
  filterDefs: FilterDef[] = [
    { key: 'q', label: 'Search events', type: 'search' },
    { key: 'from', label: 'From', type: 'date' },
    { key: 'to', label: 'To', type: 'date' },
  ];

  ngOnInit() { this.api.getCalendarEvents().subscribe((e) => (this.events = e)); }

  eventsForDay(day: number) {
    const iso = `2026-12-${String(day).padStart(2, '0')}`;
    const q = (this.filters['q'] || '').toLowerCase();
    return this.events.filter((e) => e.date === iso && (!q || e.title.toLowerCase().includes(q)));
  }
}
