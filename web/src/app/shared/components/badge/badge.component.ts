import { Component, Input } from '@angular/core';

const TONE: Record<string, string> = {
  Active: 'ok', Done: 'ok', Completed: 'ok', Resolved: 'ok', Reached: 'ok', Launched: 'ok', Approval: 'ok',
  Low: 'mut', 'To Do': 'mut', Discovery: 'mut',
  Medium: 'warn', 'On Hold': 'warn', Review: 'warn', Revision: 'warn', 'QA Testing': 'warn', Retainer: 'warn',
  'In Progress': 'info', Planning: 'info', Upcoming: 'info', Scripting: 'info', Shoot: 'info', Editing: 'info',
  Concept: 'info', Design: 'info', Wireframe: 'info', Development: 'info', 'One-time': 'info',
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
