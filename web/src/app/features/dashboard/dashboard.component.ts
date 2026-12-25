import { Component, Input, OnChanges, OnInit, inject } from '@angular/core';
import { CommonModule } from '@angular/common';
import { RouterModule } from '@angular/router';
import { FormsModule } from '@angular/forms';
import { ApiService } from '../../core/services/api.service';
import { AuthService } from '../../core/services/auth.service';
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
  auth = inject(AuthService);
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
    const today = new Date().toISOString().slice(0, 10);
    const tomorrow = new Date(Date.now() + 86400000).toISOString().slice(0, 10);
    const ql = this.q.toLowerCase();
    return this.data.tasks.filter((t: any) => {
      const dateMatch = this.dt === 'today' ? t.dueDate <= today : this.dt === 'tomorrow' ? t.dueDate === tomorrow : t.dueDate > tomorrow && t.status !== 'Done';
      const qMatch = !ql || `${t.title} ${t.projectName}`.toLowerCase().includes(ql);
      return dateMatch && qMatch;
    });
  }

  get filteredDeadlines() {
    if (!this.data?.upcomingDeadlines) return [];
    const ql = this.q.toLowerCase();
    return this.data.upcomingDeadlines.filter((p: any) => !ql || `${p.name} ${p.service} ${p.status}`.toLowerCase().includes(ql));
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
    return this.period === 'today' ? 'due today or earlier' : this.period === 'week' ? 'next 7 days' : 'this month';
  }

  get periodTasks() {
    if (!this.data) return [];
    const now = new Date();
    const end = new Date(now);
    if (this.period === 'week') end.setDate(now.getDate() + 7);
    else if (this.period === 'month') end.setMonth(now.getMonth() + 1, 0);
    const endStr = end.toISOString().slice(0, 10);
    return this.data.tasks.filter((t: any) => t.dueDate <= endStr);
  }

  get periodTasksCount() {
    return this.periodTasks.length;
  }

  get taskOverviewRows() {
    const ts = this.periodTasks;
    const tot = ts.length || 1;
    const today = new Date().toISOString().slice(0, 10);
    const cs = (s: string) => ts.filter((t: any) => t.status === s).length;
    const overdue = ts.filter((t: any) => t.status !== 'Done' && t.dueDate < today).length;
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
