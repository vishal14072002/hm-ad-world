export type PermissionScope = 'none' | 'own' | 'team' | 'all';

export interface AuthUser {
  id: number;
  name: string;
  email: string;
  role: string;
  jobTitle: string;
  initials: string;
  permissions: Record<string, PermissionScope>;
}

export interface ProjectMemberRow {
  userId: number;
  name: string;
  email: string;
  jobTitle: string;
  roleInProject: string;
}

export interface ProjectInviteRow {
  id: number;
  projectId: number;
  email: string;
  name: string | null;
  inviteType: 'Employee' | 'Client';
  roleInProject: string;
  status: 'Pending' | 'Accepted' | 'Revoked';
  expiresAt: string;
  inviteUrl: string;
  createdAt: string;
}

export interface Project {
  id: number;
  name: string;
  ownerId: number;
  ownerName: string;
  clientType: 'OneTime' | 'Retainer';
  service: 'Video' | 'Branding' | 'Website';
  status: string;
  progress: number;
  startDate: string;
  dueDate: string;
  budgetRupees?: number;
  members?: ProjectMemberRow[];
}

export interface TaskItem {
  id: number;
  title: string;
  projectId: number;
  projectName: string;
  assigneeId: number;
  assigneeName: string;
  priority: 'High' | 'Medium' | 'Low';
  status: 'To Do' | 'In Progress' | 'Review' | 'Done';
  dueDate: string;
}

export interface MilestoneItem {
  id: number;
  title: string;
  projectId: number;
  projectName: string;
  dueDate: string;
  status: 'Upcoming' | 'At Risk' | 'Reached';
}

export interface IssueItem {
  id: number;
  code: string;
  title: string;
  projectId: number;
  projectName: string;
  severity: 'Critical' | 'High' | 'Medium' | 'Low';
  status: 'Open' | 'In Progress' | 'Resolved';
  ownerId: number;
  ownerName: string;
  reportedDate: string;
}

export interface UserRow {
  id: number;
  name: string;
  email: string;
  roleId: number;
  roleName: string;
  managerId: number | null;
  managerName: string | null;
  jobTitle: string;
  workloadPct: number;
  isActive: boolean;
}

export interface TimesheetRow {
  userId: number;
  userName: string;
  days: number[];
  total: number;
}

export interface BudgetRow {
  projectId: number;
  projectName: string;
  budgetRupees: number;
  spentRupees: number;
  usedPct: number;
}

export interface FileAssetRow {
  id: number;
  name: string;
  projectId: number;
  projectName: string;
  uploadedBy: string;
  sizeBytes: number;
  isLink?: boolean;
  url?: string | null;
  createdAt: string;
}

export interface DiscussionComment {
  id: number;
  projectId: number | null;
  projectName: string;
  authorName: string;
  body: string;
  createdAt: string;
}

export interface ActivityLogItem {
  id: number;
  actorName: string;
  action: string;
  createdAt: string;
}

export interface OrgNode {
  id: number;
  name: string;
  role: string;
  children: OrgNode[];
}
