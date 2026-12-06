import { Component, OnInit, inject } from '@angular/core';
import { CommonModule } from '@angular/common';
import { ApiService } from '../../core/services/api.service';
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
  files: FileAssetRow[] = [];
  projects: Project[] = [];
  filters: Record<string, string> = {};
  modalOpen = false;
  modalError = '';

  get filterDefs(): FilterDef[] {
    return [
      { key: 'q', label: 'Search files', type: 'search' },
      { key: 'projectId', label: 'All projects', type: 'select', options: this.projects.map((p) => ({ label: p.name, value: p.id })) },
    ];
  }

  get modalFields(): ModalField[] {
    return [
      { key: 'projectId', label: 'Project', type: 'select', options: this.projects.map((p) => ({ label: p.name, value: p.id })), full: true },
      { key: 'files', label: 'Files (max 25 MB each)', type: 'file', multiple: true, full: true, required: true },
    ];
  }

  ngOnInit() {
    this.api.getProjects().subscribe((r) => (this.projects = r.items));
    this.load();
  }
  load() { this.api.getFiles(this.filters).subscribe((f) => (this.files = f)); }
  onFilter(f: Record<string, string>) { this.filters = f; this.load(); }
  openUpload() { this.modalError = ''; this.modalOpen = true; }

  formatSize(b: number) {
    return b < 1024 ? `${b} B` : b < 1048576 ? `${Math.round(b / 1024)} KB` : `${(b / 1048576).toFixed(1)} MB`;
  }

  upload(v: Record<string, any>) {
    const fl: File[] = v['files'] || [];
    if (!fl.length) { this.modalError = 'Choose at least one file.'; return; }
    this.api.uploadFiles(Number(v['projectId']), fl).subscribe({
      next: () => { this.modalOpen = false; this.load(); },
      error: (e) => { this.modalError = e?.error?.message || 'Upload failed.'; },
    });
  }
}
