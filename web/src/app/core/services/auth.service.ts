import { Injectable } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { BehaviorSubject, tap } from 'rxjs';
import { AuthUser, PermissionScope } from '../models/types';

@Injectable({ providedIn: 'root' })
export class AuthService {
  private readonly accessKey = 'hmad_access_token';
  private readonly refreshKey = 'hmad_refresh_token';
  private readonly userKey = 'hmad_user';

  private userSubject = new BehaviorSubject<AuthUser | null>(this.loadStoredUser());
  user$ = this.userSubject.asObservable();

  constructor(private http: HttpClient) {}

  get currentUser(): AuthUser | null {
    return this.userSubject.value;
  }

  get accessToken(): string | null {
    return localStorage.getItem(this.accessKey);
  }

  get isAdmin(): boolean {
    const role = (this.currentUser?.role || '').toLowerCase();
    return role === 'ceo' || role === 'admin';
  }

  hasPermission(permission: string): boolean {
    const u = this.currentUser;
    if (!u) return false;
    if (u.role === 'CEO') return true;
    const scope: PermissionScope | undefined = u.permissions?.[permission];
    return !!scope && scope !== 'none';
  }

  login(email: string, password: string) {
    return this.http
      .post<{ accessToken: string; refreshToken: string; user: AuthUser }>('/api/auth/login', { email, password })
      .pipe(tap((res) => this.persistSession(res)));
  }

  signup(payload: { name: string; email: string; password: string; confirmPassword: string; jobTitle?: string }) {
    return this.http
      .post<{ accessToken: string; refreshToken: string; user: AuthUser }>('/api/auth/signup', payload)
      .pipe(tap((res) => this.persistSession(res)));
  }

  updateProfile(payload: { name: string; jobTitle?: string }) {
    return this.http.patch<AuthUser>('/api/auth/profile', payload).pipe(
      tap((user) => {
        localStorage.setItem(this.userKey, JSON.stringify(user));
        this.userSubject.next(user);
      }),
    );
  }

  forgotPassword(email: string) {
    return this.http.post<{ ok: boolean; message: string; devResetCode?: string }>('/api/auth/forgot-password', { email });
  }

  resetPassword(email: string, code: string, newPassword: string) {
    return this.http.post<{ ok: boolean; message: string }>('/api/auth/reset-password', { email, code, newPassword });
  }

  refreshMe() {
    return this.http.get<AuthUser>('/api/auth/me').pipe(
      tap((user) => {
        localStorage.setItem(this.userKey, JSON.stringify(user));
        this.userSubject.next(user);
      }),
    );
  }

  logout() {
    this.http.post('/api/auth/logout', {}).subscribe({ error: () => {} });
    localStorage.removeItem(this.accessKey);
    localStorage.removeItem(this.refreshKey);
    localStorage.removeItem(this.userKey);
    this.userSubject.next(null);
  }

  private persistSession(res: { accessToken: string; refreshToken: string; user: AuthUser }) {
    localStorage.setItem(this.accessKey, res.accessToken);
    localStorage.setItem(this.refreshKey, res.refreshToken);
    localStorage.setItem(this.userKey, JSON.stringify(res.user));
    this.userSubject.next(res.user);
  }

  private loadStoredUser(): AuthUser | null {
    try {
      const raw = localStorage.getItem(this.userKey);
      return raw ? JSON.parse(raw) : null;
    } catch {
      return null;
    }
  }
}
