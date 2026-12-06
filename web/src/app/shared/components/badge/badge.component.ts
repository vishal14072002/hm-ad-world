import { Component, Input } from '@angular/core';

const TONE: Record<string, string> = {
  Active: 'ok', Done: 'ok', Completed: 'ok', Resolved: 'ok', Reached: 'ok',
  Low: 'mut', 'To Do': 'mut',
  Medium: 'warn', 'On Hold': 'warn', Review: 'warn',
  'In Progress': 'info', Planning: 'info', Upcoming: 'info',
  High: 'bad', Critical: 'bad', Open: 'bad', 'At Risk': 'bad',
};

@Component({
  selector: 'app-badge',
  standalone: true,
  templateUrl: './badge.component.html',
  styleUrl: './badge.component.css',
})
export class BadgeComponent {
  @Input({ required: true }) text = '';
  get tone() { return TONE[this.text] || 'mut'; }
}
