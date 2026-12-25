import { Component, OnInit, inject } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, Router, RouterModule } from '@angular/router';
import { ApiService } from '../../core/services/api.service';

@Component({
  selector: 'app-invite',
  standalone: true,
  imports: [CommonModule, FormsModule, RouterModule],
  templateUrl: './invite.component.html',
  styleUrl: './invite.component.css',
})
export class InviteComponent implements OnInit {
  private route = inject(ActivatedRoute);
  private router = inject(Router);
  private api = inject(ApiService);

  token = '';
  loading = true;
  submitting = false;
  error = '';
  doneMessage = '';

  invite: {
    projectId: number;
    projectName: string;
    email: string;
    name: string;
    inviteType: 'Employee' | 'Client';
    roleInProject: string;
    existingUser: boolean;
    expiresAt: string;
  } | null = null;

  name = '';
  password = '';
  confirmPassword = '';
  showPw = false;

  ngOnInit() {
    this.token = this.route.snapshot.queryParamMap.get('token') || '';
    if (!this.token) {
      this.loading = false;
      this.error = 'Invite link is missing a token.';
      return;
    }
    this.api.verifyInvite(this.token).subscribe({
      next: (res) => {
        this.invite = res;
        this.name = res.name || '';
        this.loading = false;
      },
      error: (err) => {
        this.loading = false;
        this.error = err?.error?.message || 'This invite link is invalid or has expired.';
      },
    });
  }

  accept() {
    if (!this.invite) return;
    this.error = '';

    if (!this.invite.existingUser) {
      if (!this.name.trim()) {
        this.error = 'Enter your full name.';
        return;
      }
      if (this.password.length < 6) {
        this.error = 'Password must be at least 6 characters.';
        return;
      }
      if (this.password !== this.confirmPassword) {
        this.error = 'Passwords do not match.';
        return;
      }
    }

    this.submitting = true;
    this.api.acceptInvite({
      token: this.token,
      name: this.invite.existingUser ? undefined : this.name.trim(),
      password: this.invite.existingUser ? undefined : this.password,
    }).subscribe({
      next: (res) => {
        this.submitting = false;
        this.doneMessage = `You have joined "${res.projectName}"! Redirecting to Log in…`;
        setTimeout(() => this.router.navigate(['/login']), 1800);
      },
      error: (err) => {
        this.submitting = false;
        this.error = err?.error?.message || 'Could not accept invite.';
      },
    });
  }
}
