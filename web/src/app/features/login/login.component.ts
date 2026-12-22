import { Component, OnInit, inject } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { Router } from '@angular/router';
import { AuthService } from '../../core/services/auth.service';
import { ApiService } from '../../core/services/api.service';

@Component({
  selector: 'app-login',
  standalone: true,
  imports: [CommonModule, FormsModule],
  templateUrl: './login.component.html',
  styleUrl: './login.component.css',
})
export class LoginComponent implements OnInit {
  private auth = inject(AuthService);
  private router = inject(Router);
  private api = inject(ApiService);

  mode: 'login' | 'signup' | 'forgot' | 'reset' = 'login';
  name = '';
  email = '';
  password = '';
  confirmPassword = '';
  jobTitle = '';
  resetCode = '';
  newPassword = '';
  devCodeHint = '';
  showPw = false;
  showConfirmPw = false;
  loading = false;
  slowNotice = false;
  private slowTimer: any;
  error = '';
  successMsg = '';

  ngOnInit() {
    if (this.router.url.startsWith('/signup')) {
      this.mode = 'signup';
    }
    // Wake up Render free-tier server silently while user types credentials
    this.api.ping().subscribe({ error: () => {} });
  }

  fillCeo() {
    this.email = 'ceo@company.com';
    this.password = 'ChangeMe123!';
    this.error = '';
  }

  switchMode(m: 'login' | 'signup' | 'forgot' | 'reset') {
    this.mode = m;
    this.error = '';
    this.successMsg = '';
    this.devCodeHint = '';
  }

  submit() {
    if (!this.email || !this.password) {
      this.error = 'Enter your email and password.';
      return;
    }
    this.loading = true;
    this.slowNotice = false;
    this.error = '';
    clearTimeout(this.slowTimer);
    this.slowTimer = setTimeout(() => { if (this.loading) this.slowNotice = true; }, 3000);
    this.auth.login(this.email, this.password).subscribe({
      next: () => {
        clearTimeout(this.slowTimer);
        this.loading = false;
        this.slowNotice = false;
        this.router.navigate(['/dashboard']);
      },
      error: (err) => {
        clearTimeout(this.slowTimer);
        this.loading = false;
        this.slowNotice = false;
        this.error = err?.error?.message || 'Invalid email or password.';
      },
    });
  }

  submitSignup() {
    if (!this.name.trim() || !this.email.trim() || !this.password || !this.confirmPassword) {
      this.error = 'Fill in name, email, password, and confirm password.';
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
    this.loading = true;
    this.error = '';
    this.auth.signup({
      name: this.name.trim(),
      email: this.email.trim(),
      password: this.password,
      confirmPassword: this.confirmPassword,
      jobTitle: this.jobTitle.trim() || undefined,
    }).subscribe({
      next: () => {
        this.loading = false;
        this.router.navigate(['/dashboard']);
      },
      error: (err) => {
        this.loading = false;
        this.error = err?.error?.message || 'Could not create account.';
      },
    });
  }

  requestReset() {
    if (!this.email) {
      this.error = 'Enter your email address.';
      return;
    }
    this.loading = true;
    this.error = '';
    this.auth.forgotPassword(this.email).subscribe({
      next: (res) => {
        this.loading = false;
        this.devCodeHint = res.devResetCode || '';
        this.successMsg = res.message;
        this.mode = 'reset';
      },
      error: (err) => {
        this.loading = false;
        this.error = err?.error?.message || 'Could not send reset code.';
      },
    });
  }

  submitReset() {
    if (!this.resetCode || this.newPassword.length < 6) {
      this.error = 'Enter the 6-digit code and a new password (min 6 characters).';
      return;
    }
    this.loading = true;
    this.error = '';
    this.auth.resetPassword(this.email, this.resetCode, this.newPassword).subscribe({
      next: (res) => {
        this.loading = false;
        this.mode = 'login';
        this.password = '';
        this.resetCode = '';
        this.newPassword = '';
        this.devCodeHint = '';
        this.successMsg = res.message;
      },
      error: (err) => {
        this.loading = false;
        this.error = err?.error?.message || 'Invalid or expired reset code.';
      },
    });
  }
}
