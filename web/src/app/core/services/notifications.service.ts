import { Injectable, OnDestroy, inject } from '@angular/core';
import { HttpClient, HttpParams } from '@angular/common/http';
import { BehaviorSubject } from 'rxjs';
import { AuthService } from './auth.service';

export type BadgeTab = 'projects' | 'files' | 'discussions' | 'tasks' | 'issues';

export interface UnreadCounts {
  projects: number;
  files: number;
  discussions: number;
  tasks: number;
  issues: number;
}

const EMPTY_COUNTS: UnreadCounts = {
  projects: 0,
  files: 0,
  discussions: 0,
  tasks: 0,
  issues: 0,
};

const ROUTE_TO_TAB: Record<string, BadgeTab> = {
  '/projects': 'projects',
  '/files': 'files',
  '/discussions': 'discussions',
  '/tasks': 'tasks',
  '/board': 'tasks',
  '/issues': 'issues',
};

@Injectable({ providedIn: 'root' })
export class NotificationsService implements OnDestroy {
  private http = inject(HttpClient);
  private auth = inject(AuthService);

  private countsSubject = new BehaviorSubject<UnreadCounts>({ ...EMPTY_COUNTS });
  counts$ = this.countsSubject.asObservable();

  private timer: any = null;
  private activeUserId: number | null = null;

  private storageKey(userId: number) {
    return `hmad_tab_seen_${userId}`;
  }

  private readSeen(userId: number): Partial<Record<BadgeTab, string>> {
    try {
      const raw = localStorage.getItem(this.storageKey(userId));
      return raw ? JSON.parse(raw) : {};
    } catch {
      return {};
    }
  }

  private writeSeen(userId: number, data: Partial<Record<BadgeTab, string>>) {
    try {
      localStorage.setItem(this.storageKey(userId), JSON.stringify(data));
    } catch {
      // ignore storage errors
    }
  }

  startPolling() {
    this.refresh();
    if (!this.timer) {
      this.timer = setInterval(() => this.refresh(), 30000);
    }
  }

  stopPolling() {
    if (this.timer) {
      clearInterval(this.timer);
      this.timer = null;
    }
    this.activeUserId = null;
    this.countsSubject.next({ ...EMPTY_COUNTS });
  }

  refresh() {
    const user = this.auth.currentUser;
    if (!user) {
      this.countsSubject.next({ ...EMPTY_COUNTS });
      return;
    }
    this.activeUserId = user.id;
    const seen = this.readSeen(user.id);
    let params = new HttpParams();
    if (seen.projects) params = params.set('projectsSince', seen.projects);
    if (seen.files) params = params.set('filesSince', seen.files);
    if (seen.discussions) params = params.set('discussionsSince', seen.discussions);
    if (seen.tasks) params = params.set('tasksSince', seen.tasks);
    if (seen.issues) params = params.set('issuesSince', seen.issues);

    this.http.get<UnreadCounts>('/api/activity/summary', { params }).subscribe({
      next: (res) => {
        if (this.auth.currentUser?.id !== user.id) return;
        this.countsSubject.next({
          projects: res.projects || 0,
          files: res.files || 0,
          discussions: res.discussions || 0,
          tasks: res.tasks || 0,
          issues: res.issues || 0,
        });
      },
      error: () => {},
    });
  }

  markSeenByUrl(url: string) {
    const user = this.auth.currentUser;
    if (!user) return;
    const clean = url.split('?')[0];
    const tab = ROUTE_TO_TAB[clean];
    if (!tab) return;

    const seen = this.readSeen(user.id);
    seen[tab] = new Date().toISOString();
    this.writeSeen(user.id, seen);

    const cur = this.countsSubject.value;
    if (cur[tab] > 0) {
      this.countsSubject.next({ ...cur, [tab]: 0 });
    }
  }

  countForRoute(route: string, counts: UnreadCounts): number {
    const tab = ROUTE_TO_TAB[route];
    if (!tab) return 0;
    return counts[tab] || 0;
  }

  ngOnDestroy() {
    this.stopPolling();
  }
}
