import { Component, EventEmitter, HostListener, Input, Output } from '@angular/core';
import { CommonModule } from '@angular/common';
import { RouterModule } from '@angular/router';
import { AuthUser } from '../../core/models/types';
import { HasPermissionDirective } from '../../core/directives/has-permission.directive';

@Component({
  selector: 'app-topbar',
  standalone: true,
  imports: [CommonModule, RouterModule, HasPermissionDirective],
  templateUrl: './topbar.component.html',
  styleUrl: './topbar.component.css',
})
export class TopbarComponent {
  @Input() user: AuthUser | null = null;
  @Input() showPeriodPills = false;
  @Input() period = 'month';
  @Output() periodChange = new EventEmitter<string>();
  @Output() toggleMobile = new EventEmitter<void>();
  @Output() toggleTheme = new EventEmitter<void>();
  @Output() newProject = new EventEmitter<void>();
  @Output() editProfile = new EventEmitter<void>();
  @Output() logout = new EventEmitter<void>();

  profileOpen = false;

  toggleProfile(ev: MouseEvent) {
    ev.stopPropagation();
    this.profileOpen = !this.profileOpen;
  }

  @HostListener('document:click')
  closeProfile() {
    this.profileOpen = false;
  }

  onEditProfile() {
    this.profileOpen = false;
    this.editProfile.emit();
  }

  onLogout() {
    this.profileOpen = false;
    this.logout.emit();
  }
}
