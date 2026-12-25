import { Injectable } from '@angular/core';
import { HttpClient, HttpParams } from '@angular/common/http';
import {
  ActivityLogItem,
  BudgetRow,
  DiscussionComment,
  FileAssetRow,
  IssueItem,
  MilestoneItem,
  OrgNode,
  Project,
  ProjectInviteRow,
  ProjectMemberRow,
  TaskItem,
  TimesheetRow,
  UserRow,
} from '../models/types';

@Injectable({ providedIn: 'root' })
export class ApiService {
  constructor(private http: HttpClient) {}

  private toParams(obj: Record<string, string | undefined>) {
    let p = new HttpParams();
    Object.entries(obj).forEach(([k, v]) => {
      if (v !== undefined && v !== '') p = p.set(k, v);
    });
    return p;
  }

  getDashboard(period: string) {
    return this.http.get<any>('/api/dashboard', { params: { period } });
  }

  getProjects(filters: Record<string, string | undefined> = {}) {
    return this.http.get<{ items: Project[]; total: number }>('/api/projects', { params: this.toParams(filters) });
  }
  createProject(payload: any) {
    return this.http.post<Project>('/api/projects', payload);
  }
  updateProject(id: number, payload: any) {
    return this.http.patch<Project>(`/api/projects/${id}`, payload);
  }
  getProjectMembers(projectId: number) {
    return this.http.get<ProjectMemberRow[]>(`/api/projects/${projectId}/members`);
  }
  addProjectMember(projectId: number, userId: number, roleInProject: string) {
    return this.http.post<ProjectMemberRow>(`/api/projects/${projectId}/members`, { userId, roleInProject });
  }
  removeProjectMember(projectId: number, userId: number) {
    return this.http.delete<{ ok: boolean }>(`/api/projects/${projectId}/members/${userId}`);
  }

  getProjectInvites(projectId: number) {
    return this.http.get<ProjectInviteRow[]>(`/api/projects/${projectId}/invites`);
  }
  createProjectInvite(
    projectId: number,
    payload: { email: string; name?: string; inviteType: 'Employee' | 'Client'; roleInProject?: string },
  ) {
    return this.http.post<{ invite: ProjectInviteRow; inviteUrl: string; emailSent: boolean }>(
      `/api/projects/${projectId}/invites`,
      payload,
    );
  }
  resendProjectInvite(projectId: number, inviteId: number) {
    return this.http.post<{ invite: ProjectInviteRow; inviteUrl: string; emailSent: boolean }>(
      `/api/projects/${projectId}/invites/${inviteId}/resend`,
      {},
    );
  }
  revokeProjectInvite(projectId: number, inviteId: number) {
    return this.http.delete<{ ok: boolean }>(`/api/projects/${projectId}/invites/${inviteId}`);
  }
  verifyInvite(token: string) {
    return this.http.get<{
      projectId: number;
      projectName: string;
      email: string;
      name: string;
      inviteType: 'Employee' | 'Client';
      roleInProject: string;
      existingUser: boolean;
      expiresAt: string;
    }>('/api/invites/verify', { params: { token } });
  }
  acceptInvite(payload: { token: string; name?: string; password?: string }) {
    return this.http.post<{ ok: boolean; needsLogin: boolean; email: string; projectName: string }>(
      '/api/invites/accept',
      payload,
    );
  }

  getTasks(filters: Record<string, string | undefined> = {}) {
    return this.http.get<{ items: TaskItem[]; total: number }>('/api/tasks', { params: this.toParams(filters) });
  }
  createTask(payload: any) {
    return this.http.post<TaskItem>('/api/tasks', payload);
  }
  updateTask(id: number, payload: any) {
    return this.http.patch<TaskItem>(`/api/tasks/${id}`, payload);
  }

  getMilestones(filters: Record<string, string | undefined> = {}) {
    return this.http.get<MilestoneItem[]>('/api/milestones', { params: this.toParams(filters) });
  }
  createMilestone(payload: any) {
    return this.http.post<MilestoneItem>('/api/milestones', payload);
  }
  updateMilestoneStatus(id: number, status: string) {
    return this.http.patch<MilestoneItem>(`/api/milestones/${id}`, { status });
  }

  getIssues(filters: Record<string, string | undefined> = {}) {
    return this.http.get<IssueItem[]>('/api/issues', { params: this.toParams(filters) });
  }
  createIssue(payload: any) {
    return this.http.post<IssueItem>('/api/issues', payload);
  }
  updateIssueStatus(id: number, status: string) {
    return this.http.patch<IssueItem>(`/api/issues/${id}`, { status });
  }

  getUsers(filters: Record<string, string | undefined> = {}) {
    return this.http.get<UserRow[]>('/api/users', { params: this.toParams(filters) });
  }
  createUser(payload: any) {
    return this.http.post<UserRow>('/api/users', payload);
  }
  updateUser(id: number, payload: any) {
    return this.http.patch<UserRow>(`/api/users/${id}`, payload);
  }
  getRoles() {
    return this.http.get<Array<{ id: number; name: string; description: string | null; _count?: { users: number } }>>('/api/roles');
  }
  createRole(payload: { name: string; description?: string }) {
    return this.http.post('/api/roles', payload);
  }
  updateRole(id: number, payload: { name?: string; description?: string }) {
    return this.http.patch(`/api/roles/${id}`, payload);
  }
  getOrgChart() {
    return this.http.get<OrgNode>('/api/users/org-chart');
  }

  getTimesheet(userId?: string) {
    return this.http.get<TimesheetRow[]>('/api/time-entries', { params: this.toParams({ userId }) });
  }
  logTime(payload: any) {
    return this.http.post('/api/time-entries', payload);
  }

  getBudgets(projectId?: string) {
    return this.http.get<BudgetRow[]>('/api/budget', { params: this.toParams({ projectId }) });
  }
  setBudget(projectId: number, amountRupees: number) {
    return this.http.put(`/api/budget/${projectId}`, { amountRupees });
  }
  addExpense(projectId: number, note: string, amountRupees: number) {
    return this.http.post(`/api/budget/${projectId}/expenses`, { note, amountRupees });
  }

  getFiles(filters: Record<string, string | undefined> = {}) {
    return this.http.get<FileAssetRow[]>('/api/files', { params: this.toParams(filters) });
  }
  addFileLink(payload: { projectId: number; name: string; url: string }) {
    return this.http.post<FileAssetRow>('/api/files/link', payload);
  }
  uploadFiles(projectId: number, files: File[]) {
    const fd = new FormData();
    fd.append('projectId', String(projectId));
    files.forEach((f) => fd.append('files', f));
    return this.http.post('/api/files/upload', fd);
  }
  deleteFile(id: number) {
    return this.http.delete<{ ok: boolean }>(`/api/files/${id}`);
  }

  getComments(filters: { q?: string; projectId?: string } | string = {}) {
    const params = typeof filters === 'string' ? { q: filters } : filters;
    return this.http.get<DiscussionComment[]>('/api/discussions', { params: this.toParams(params) });
  }
  postComment(body: string, projectId?: number | null) {
    const payload: any = { body };
    if (projectId) payload.projectId = projectId;
    return this.http.post<DiscussionComment>('/api/discussions', payload);
  }

  getReports() {
    return this.http.get<{ resourceUsage: Array<{ name: string; completed: number }>; burndownActual: number[] }>('/api/reports');
  }

  getActivity(filters: Record<string, string | undefined> = {}) {
    return this.http.get<ActivityLogItem[]>('/api/activity', { params: this.toParams(filters) });
  }
  ping() {
    return this.http.get('/api/auth/ping');
  }

  getCalendarEvents() {
    return this.http.get<Array<{ id: string; title: string; date: string; type: string }>>('/api/calendar');
  }

  getPermissionMatrix() {
    return this.http.get<any>('/api/settings/permissions');
  }
  updatePermissionMatrix(entries: Array<{ roleId: number; permissionId: number; scope: string }>) {
    return this.http.put('/api/settings/permissions', { entries });
  }
  getPreferences() {
    return this.http.get<any>('/api/settings/preferences');
  }
  updatePreferences(prefs: any) {
    return this.http.put('/api/settings/preferences', prefs);
  }
}
