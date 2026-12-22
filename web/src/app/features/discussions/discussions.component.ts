import { Component, OnInit, inject } from '@angular/core';
import { CommonModule } from '@angular/common';
import { ApiService } from '../../core/services/api.service';
import { AuthService } from '../../core/services/auth.service';
import { DiscussionComment, Project } from '../../core/models/types';
import { FilterBarComponent, FilterDef } from '../../shared/components/filter-bar/filter-bar.component';
import { FormModalComponent, ModalField } from '../../shared/components/form-modal/form-modal.component';
import { HasPermissionDirective } from '../../core/directives/has-permission.directive';

@Component({
  selector: 'app-discussions',
  standalone: true,
  imports: [CommonModule, FilterBarComponent, FormModalComponent, HasPermissionDirective],
  templateUrl: './discussions.component.html',
  styleUrl: './discussions.component.css',
})
export class DiscussionsComponent implements OnInit {
  private api = inject(ApiService);
  auth = inject(AuthService);

  comments: DiscussionComment[] = [];
  projects: Project[] = [];
  filters: Record<string, string> = {};
  loading = true;
  skeletonRows = [1, 2, 3];

  modalOpen = false;
  modalError = '';

  get filterDefs(): FilterDef[] {
    return [
      { key: 'q', label: 'Search comments', type: 'search' },
      {
        key: 'projectId',
        label: this.auth.isAdmin ? 'All projects' : 'My assigned projects',
        type: 'select',
        options: this.projects.map((p) => ({ label: p.name, value: p.id })),
      },
    ];
  }

  get modalFields(): ModalField[] {
    const projectOpts = this.auth.isAdmin
      ? [{ label: 'General (Company-wide)', value: '' }, ...this.projects.map((p) => ({ label: p.name, value: p.id }))]
      : this.projects.map((p) => ({ label: p.name, value: p.id }));

    return [
      {
        key: 'projectId',
        label: 'Project',
        type: 'select',
        defaultValue: this.filters['projectId'] || projectOpts[0]?.value || '',
        options: projectOpts,
        full: true,
        required: !this.auth.isAdmin,
      },
      { key: 'body', label: 'Comment', type: 'textarea', placeholder: 'Write a comment…', full: true, required: true },
    ];
  }

  ngOnInit() {
    this.api.getProjects().subscribe((res) => (this.projects = res.items));
    this.load();
  }

  load() {
    this.loading = true;
    this.api.getComments({ q: this.filters['q'], projectId: this.filters['projectId'] }).subscribe({
      next: (c) => {
        this.comments = c;
        this.loading = false;
      },
      error: () => {
        this.loading = false;
      },
    });
  }

  onFilter(f: Record<string, string>) {
    this.filters = f;
    this.load();
  }

  openComment() {
    this.modalError = '';
    this.modalOpen = true;
  }

  post(v: Record<string, any>) {
    if (!v['body']?.trim()) {
      this.modalError = 'Write a comment first.';
      return;
    }
    const projectId = v['projectId'] ? Number(v['projectId']) : null;
    if (!this.auth.isAdmin && !projectId) {
      this.modalError = 'Select an assigned project.';
      return;
    }
    this.api.postComment(v['body'].trim(), projectId).subscribe({
      next: () => {
        this.modalOpen = false;
        this.load();
      },
      error: (e) => {
        this.modalError = e?.error?.message || 'Failed to post comment.';
      },
    });
  }
}
