export type ClientTypeValue = 'OneTime' | 'Retainer';
export type ProjectServiceValue = 'Video' | 'Branding' | 'Website';

export const CLIENT_TYPE_OPTIONS: Array<{ label: string; value: ClientTypeValue }> = [
  { label: 'One-time', value: 'OneTime' },
  { label: 'Retainer', value: 'Retainer' },
];

export const PROJECT_SERVICE_OPTIONS: Array<{ label: string; value: ProjectServiceValue }> = [
  { label: 'Video', value: 'Video' },
  { label: 'Branding', value: 'Branding' },
  { label: 'Website', value: 'Website' },
];

export const SERVICE_STATUS_MAP: Record<ProjectServiceValue, string[]> = {
  Video: ['Planning', 'Scripting', 'Shoot', 'Editing', 'Review', 'Completed', 'On Hold'],
  Branding: ['Discovery', 'Concept', 'Design', 'Revision', 'Approval', 'Completed', 'On Hold'],
  Website: ['Planning', 'Wireframe', 'Design', 'Development', 'QA Testing', 'Launched', 'Completed', 'On Hold'],
};

export const ALL_PROJECT_STATUSES: string[] = Array.from(
  new Set(Object.values(SERVICE_STATUS_MAP).flat()),
);

export const PROJECT_MEMBER_ROLES: string[] = [
  'Contributor',
  'Lead',
  'Designer',
  'Developer',
  'Video Editor',
  'Strategist',
  'Reviewer',
];

export function formatClientType(value: string): string {
  return value === 'Retainer' ? 'Retainer' : 'One-time';
}

export function getStatusesForService(service: string): Array<{ label: string; value: string }> {
  const key = (service in SERVICE_STATUS_MAP ? service : 'Website') as ProjectServiceValue;
  return SERVICE_STATUS_MAP[key].map((s) => ({ label: s, value: s }));
}

export function todayLocalDate(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}
