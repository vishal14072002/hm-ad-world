import { Component, Input, OnChanges, OnInit, inject } from '@angular/core';
import { CommonModule } from '@angular/common';
import { RouterModule } from '@angular/router';
import { FormsModule } from '@angular/forms';
import { ApiService } from '../../core/services/api.service';
import { BadgeComponent } from '../../shared/components/badge/badge.component';

@Component({
  selector: 'app-dashboard',
  standalone: true,
  imports: [CommonModule, RouterModule, FormsModule, BadgeComponent],
  templateUrl: './dashboard.component.html',
  styleUrl: './dashboard.component.css',
})
export class DashboardComponent implements OnInit, OnChanges {
  @Input() period = 'month';
  private api = inject(ApiService);
  data: any = null;
  dt: 'today' | 'tomorrow' | 'upcoming' = 'today';
  q = '';

  ngOnInit() { this.load(); }
  ngOnChanges() { this.load(); }

  load() {
    this.api.getDashboard(this.period).subscribe((d) => (this.data = d));
  }

  get filteredTasks() {
    if (!this.data) return [];
    const td = '2026-12-05';
    const tm = '2026-12-06';
    const ql = this.q.toLowerCase();
    return this.data.tasks.filter((t: any) => {
      const dateMatch = this.dt === 'today' ? t.dueDate === td : this.dt === 'tomorrow' ? t.dueDate === tm : t.dueDate > tm && t.status !== 'Done';
      const qMatch = !ql || `${t.title} ${t.projectName}`.toLowerCase().includes(ql);
      return dateMatch && qMatch;
    });
  }

  get filteredMilestones() {
    if (!this.data) return [];
    const ql = this.q.toLowerCase();
    return this.data.milestones.filter((m: any) => !ql || `${m.title} ${m.projectName}`.toLowerCase().includes(ql));
  }

  get filteredIssues() {
    if (!this.data) return [];
    const ql = this.q.toLowerCase();
    return this.data.openIssues.filter((i: any) => !ql || `${i.title} ${i.projectName}`.toLowerCase().includes(ql));
  }

  get donutSegments() {
    if (!this.data) return [];
    const po = this.data.projectsOverview;
    const total = po.total || 1;
    const C = 2 * Math.PI * 52;
    const items = [
      { label: 'In Progress', value: po.inProgress, color: '#f4a62a' },
      { label: 'Completed', value: po.completed, color: '#2f8cf0' },
      { label: 'Not Started', value: po.planning, color: '#ff7a1a' },
    ];
    let off = 0;
    return items.map((it) => {
      const len = (it.value / total) * C;
      const seg = { ...it, dash: `${Math.max(len - 3, 0)} ${C}`, offset: -off };
      off += len;
      return seg;
    });
  }

  barW(val: number) {
    const max = Math.max(1, ...(this.data?.doneVsOpenByProject || []).map((r: any) => r.done + r.open));
    return (val / max) * 190;
  }

  get periodLabel() {
    return this.period === 'today' ? 'due today or earlier' : this.period === 'week' ? 'due by 12 Dec' : 'due by 31 Dec';
  }

  get periodTasks() {
    if (!this.data) return [];
    const end = this.period === 'today' ? '2026-12-05' : this.period === 'week' ? '2026-12-12' : '2026-12-31';
    return this.data.tasks.filter((t: any) => t.dueDate <= end);
  }

  get periodTasksCount() {
    return this.periodTasks.length;
  }

  get taskOverviewRows() {
    const ts = this.periodTasks;
    const tot = ts.length || 1;
    const cs = (s: string) => ts.filter((t: any) => t.status === s).length;
    const overdue = ts.filter((t: any) => t.status !== 'Done' && t.dueDate < '2026-12-05').length;
    return [
      { label: 'To Do', count: cs('To Do'), color: '#8b2fd6', pct: Math.round((cs('To Do') / tot) * 100) },
      { label: 'In Progress', count: cs('In Progress'), color: '#2f8cf0', pct: Math.round((cs('In Progress') / tot) * 100) },
      { label: 'Review', count: cs('Review'), color: '#f4a62a', pct: Math.round((cs('Review') / tot) * 100) },
      { label: 'Done', count: cs('Done'), color: '#1fb26b', pct: Math.round((cs('Done') / tot) * 100) },
      { label: 'Overdue', count: overdue, color: '#e0245e', pct: Math.round((overdue / tot) * 100) },
    ];
  }

  toggleTask(t: any) {
    const next = t.status === 'Done' ? 'To Do' : 'Done';
    this.api.updateTask(t.id, { status: next }).subscribe(() => this.load());
  }

  resolveIssue(id: number) {
    this.api.updateIssueStatus(id, 'Resolved').subscribe(() => this.load());
  }
}
