import { Component, OnInit, inject } from '@angular/core';
import { CommonModule } from '@angular/common';
import { ApiService } from '../../core/services/api.service';
import { ToastService } from '../../core/services/toast.service';
import { FileAssetRow, Project } from '../../core/models/types';
import { FilterBarComponent, FilterDef } from '../../shared/components/filter-bar/filter-bar.component';
import { FormModalComponent, ModalField } from '../../shared/components/form-modal/form-modal.component';
import { HasPermissionDirective } from '../../core/directives/has-permission.directive';

@Component({
  selector: 'app-files',
  standalone: true,
  imports: [CommonModule, FilterBarComponent, FormModalComponent, HasPermissionDirective],
  templateUrl: './files.component.html',
  styleUrl: './files.component.css',
})
export class FilesComponent implements OnInit {
  private api = inject(ApiService);
  private toast = inject(ToastService);

  files: FileAssetRow[] = [];
  projects: Project[] = [];
  filters: Record<string, string> = {};
  loading = true;
  skeletonRows = [1, 2, 3];

  modalMode: 'link' | 'upload' | null = null;
  modalError = '';

  get filterDefs(): FilterDef[] {
    return [
      { key: 'q', label: 'Search files or links', type: 'search' },
      { key: 'projectId', label: 'All projects', type: 'select', options: this.projects.map((p) => ({ label: p.name, value: p.id })) },
    ];
  }

  get modalTitle() {
    return this.modalMode === 'link' ? 'Add Google Drive link' : 'Upload files';
  }

  get modalOkLabel() {
    return this.modalMode === 'link' ? 'Save link' : 'Upload';
  }

  get modalFields(): ModalField[] {
    const projectOpts = this.projects.map((p) => ({ label: p.name, value: p.id }));
    if (this.modalMode === 'link') {
      return [
        { key: 'projectId', label: 'Project', type: 'select', defaultValue: this.filters['projectId'] || projectOpts[0]?.value, options: projectOpts, full: true, required: true },
        { key: 'name', label: 'File or folder name', placeholder: 'e.g. Brand Logo Master Folder', full: true, required: true },
        { key: 'url', label: 'Google Drive link', type: 'text', placeholder: 'https://drive.google.com/drive/folders/...', full: true, required: true },
      ];
    }
    return [
      { key: 'projectId', label: 'Project', type: 'select', options: projectOpts, full: true },
      { key: 'files', label: 'Files (max 25 MB each)', type: 'file', multiple: true, full: true, required: true },
    ];
  }

  ngOnInit() {
    this.api.getProjects().subscribe((r) => (this.projects = r.items));
    this.load();
  }

  load() {
    this.loading = true;
    this.api.getFiles(this.filters).subscribe({
      next: (f) => {
        this.files = f;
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

  openLink() {
    this.modalError = '';
    this.modalMode = 'link';
  }

  openUpload() {
    this.modalError = '';
    this.modalMode = 'upload';
  }

  formatSize(b: number) {
    return b < 1024 ? `${b} B` : b < 1048576 ? `${Math.round(b / 1024)} KB` : `${(b / 1048576).toFixed(1)} MB`;
  }

  copyLink(url: string) {
    navigator.clipboard?.writeText(url).then(
      () => this.toast.success('Link copied to clipboard'),
      () => this.toast.error('Could not copy link'),
    );
  }

  deleteItem(f: FileAssetRow) {
    this.api.deleteFile(f.id).subscribe({
      next: () => {
        this.files = this.files.filter((x) => x.id !== f.id);
      },
      error: () => {},
    });
  }

  submit(v: Record<string, any>) {
    if (this.modalMode === 'link') {
      const name = String(v['name'] || '').trim();
      const url = String(v['url'] || '').trim();
      if (!name) { this.modalError = 'Enter a file or folder name.'; return; }
      if (!/^https?:\/\/.+/i.test(url)) {
        this.modalError = 'Paste a valid Google Drive link starting with https://';
        return;
      }
      this.api.addFileLink({ projectId: Number(v['projectId']), name, url }).subscribe({
        next: (created) => {
          this.modalMode = null;
          this.files = [created, ...this.files];
        },
        error: (e) => { this.modalError = e?.error?.message || 'Could not save link.'; },
      });
      return;
    }

    const fl: File[] = v['files'] || [];
    if (!fl.length) { this.modalError = 'Choose at least one file.'; return; }
    this.api.uploadFiles(Number(v['projectId']), fl).subscribe({
      next: () => { this.modalMode = null; this.load(); },
      error: (e) => { this.modalError = e?.error?.message || 'Upload failed.'; },
    });
  }
}
