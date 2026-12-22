import { Component, OnInit, inject } from '@angular/core';
import { CommonModule } from '@angular/common';
import { ApiService } from '../../core/services/api.service';
import { AuthService } from '../../core/services/auth.service';
import { BudgetRow, Project } from '../../core/models/types';
import { FilterBarComponent, FilterDef } from '../../shared/components/filter-bar/filter-bar.component';
import { FormModalComponent, ModalField } from '../../shared/components/form-modal/form-modal.component';
import { HasPermissionDirective } from '../../core/directives/has-permission.directive';

@Component({
  selector: 'app-budget',
  standalone: true,
  imports: [CommonModule, FilterBarComponent, FormModalComponent, HasPermissionDirective],
  templateUrl: './budget.component.html',
  styleUrl: './budget.component.css',
})
export class BudgetComponent implements OnInit {
  private api = inject(ApiService);
  auth = inject(AuthService);

  rows: BudgetRow[] = [];
  projects: Project[] = [];
  filters: Record<string, string> = {};
  modalMode: 'budget' | 'expense' | null = null;
  modalError = '';

  get filterDefs(): FilterDef[] {
    return [{ key: 'projectId', label: 'All projects', type: 'select', options: this.projects.map((p) => ({ label: p.name, value: p.id })) }];
  }

  get modalFields(): ModalField[] {
    const projOpt = this.projects.map((p) => ({ label: p.name, value: p.id }));
    if (this.modalMode === 'budget') {
      return [
        { key: 'projectId', label: 'Project', type: 'select', options: projOpt, full: true },
        { key: 'amountRupees', label: 'Budget amount (₹)', type: 'number', min: 1, placeholder: 'e.g. 250000', full: true, required: true },
      ];
    }
    return [
      { key: 'projectId', label: 'Project', type: 'select', options: projOpt, full: true },
      { key: 'note', label: 'What was it for?', placeholder: 'e.g. Stock photos', full: true, required: true },
      { key: 'amountRupees', label: 'Amount (₹)', type: 'number', min: 1, placeholder: 'e.g. 5000', full: true, required: true },
    ];
  }

  ngOnInit() {
    if (!this.auth.isAdmin) return;
    this.api.getProjects().subscribe((r) => (this.projects = r.items));
    this.load();
  }
  load() {
    if (!this.auth.isAdmin) return;
    this.api.getBudgets(this.filters['projectId']).subscribe((b) => (this.rows = b));
  }
  onFilter(f: Record<string, string>) { this.filters = f; this.load(); }
  openModal(mode: 'budget' | 'expense') { this.modalError = ''; this.modalMode = mode; }

  submit(v: Record<string, any>) {
    const amt = Number(v['amountRupees']);
    if (!(amt > 0)) { this.modalError = 'Enter an amount greater than 0.'; return; }
    if (this.modalMode === 'budget') {
      this.api.setBudget(Number(v['projectId']), amt).subscribe(() => { this.modalMode = null; this.load(); });
    } else {
      if (!v['note']) { this.modalError = 'Enter what the expense was for.'; return; }
      this.api.addExpense(Number(v['projectId']), v['note'], amt).subscribe(() => { this.modalMode = null; this.load(); });
    }
  }
}
