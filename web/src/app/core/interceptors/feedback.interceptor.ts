import { HttpInterceptorFn, HttpResponse } from '@angular/common/http';
import { inject } from '@angular/core';
import { catchError, finalize, tap, throwError } from 'rxjs';
import { LoadingService } from '../services/loading.service';
import { ToastService } from '../services/toast.service';

const SILENT_PATHS = ['/api/auth/ping', '/api/auth/refresh', '/api/auth/me', '/api/auth/logout', '/api/activity/summary'];

function successLabelFor(method: string, url: string): string | null {
  if (url.includes('/api/auth/login') || url.includes('/api/auth/signup')) return null;
  if (url.includes('/api/auth/forgot-password') || url.includes('/api/auth/reset-password')) return null;
  if (url.includes('/api/auth/profile')) return 'Profile updated successfully';

  if (url.includes('/api/invites/accept')) return 'Joined project!';
  if (url.includes('/invites')) {
    if (url.includes('/resend')) return 'Invite resent';
    if (method === 'DELETE') return 'Invite revoked';
    if (method === 'POST') return 'Invite created';
  }
  if (url.includes('/members')) {
    return method === 'DELETE' ? 'Member removed from project' : 'Member added to project';
  }
  if (url.includes('/api/projects')) {
    return method === 'POST' ? 'Project created successfully' : method === 'DELETE' ? 'Project deleted' : 'Project updated successfully';
  }
  if (url.includes('/api/tasks')) {
    return method === 'POST' ? 'Task created successfully' : method === 'DELETE' ? 'Task deleted' : 'Task updated successfully';
  }
  if (url.includes('/api/milestones')) {
    return method === 'POST' ? 'Milestone added' : method === 'DELETE' ? 'Milestone deleted' : 'Milestone updated';
  }
  if (url.includes('/api/issues')) {
    return method === 'POST' ? 'Issue reported' : method === 'DELETE' ? 'Issue deleted' : 'Issue updated';
  }
  if (url.includes('/api/users')) {
    return method === 'POST' ? 'User created successfully' : method === 'DELETE' ? 'User deleted' : 'User updated successfully';
  }
  if (url.includes('/api/roles')) {
    return method === 'POST' ? 'Role created successfully' : method === 'DELETE' ? 'Role deleted' : 'Role updated successfully';
  }
  if (url.includes('/api/budget')) {
    return url.includes('/expenses') ? 'Expense added successfully' : 'Budget saved successfully';
  }
  if (url.includes('/api/time-entries')) return 'Time logged successfully';
  if (url.includes('/api/files/link')) return 'Google Drive link saved';
  if (url.includes('/api/files/upload')) return 'Files uploaded successfully';
  if (url.includes('/api/files') && method === 'DELETE') return 'File removed';
  if (url.includes('/api/discussions')) return 'Comment posted';
  if (url.includes('/api/settings/permissions')) return 'Permissions saved successfully';
  if (url.includes('/api/settings/preferences')) return 'Preferences saved';

  if (method === 'POST') return 'Saved successfully';
  if (method === 'PUT' || method === 'PATCH') return 'Updated successfully';
  if (method === 'DELETE') return 'Deleted successfully';
  return null;
}

export const feedbackInterceptor: HttpInterceptorFn = (req, next) => {
  const loading = inject(LoadingService);
  const toast = inject(ToastService);

  const isSilent = SILENT_PATHS.some((p) => req.url.includes(p)) || req.url.includes('limit=15');
  const isMutation = ['POST', 'PUT', 'PATCH', 'DELETE'].includes(req.method.toUpperCase());

  if (!isSilent) {
    loading.start();
  }

  return next(req).pipe(
    tap((event) => {
      if (!isSilent && isMutation && event instanceof HttpResponse && event.status >= 200 && event.status < 300) {
        const msg = successLabelFor(req.method.toUpperCase(), req.url);
        if (msg) toast.success(msg);
      }
    }),
    catchError((err) => {
      if (isMutation && !SILENT_PATHS.some((p) => req.url.includes(p))) {
        const serverMsg = err?.error?.message;
        const text = Array.isArray(serverMsg) ? serverMsg.join(', ') : serverMsg || 'Something went wrong. Please try again.';
        toast.error(text);
      }
      return throwError(() => err);
    }),
    finalize(() => {
      if (!isSilent) {
        loading.stop();
      }
    }),
  );
};
