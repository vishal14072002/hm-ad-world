import { Component, OnInit, inject } from '@angular/core';
import { CommonModule } from '@angular/common';
import { ApiService } from '../../core/services/api.service';
import { DiscussionComment } from '../../core/models/types';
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
  comments: DiscussionComment[] = [];
  filters: Record<string, string> = {};
  filterDefs: FilterDef[] = [{ key: 'q', label: 'Search comments', type: 'search' }];
  modalOpen = false;
  modalError = '';
  modalFields: ModalField[] = [{ key: 'body', label: 'Comment', type: 'textarea', placeholder: 'Write a comment…', full: true, required: true }];

  ngOnInit() { this.load(); }
  load() { this.api.getComments(this.filters['q']).subscribe((c) => (this.comments = c)); }
  onFilter(f: Record<string, string>) { this.filters = f; this.load(); }
  openComment() { this.modalError = ''; this.modalOpen = true; }

  post(v: Record<string, any>) {
    if (!v['body']?.trim()) { this.modalError = 'Write a comment first.'; return; }
    this.api.postComment(v['body'].trim()).subscribe({
      next: () => { this.modalOpen = false; this.load(); },
      error: (e) => { this.modalError = e?.error?.message || 'Failed to post comment.'; },
    });
  }
}
