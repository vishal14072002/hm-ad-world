import { Component, EventEmitter, Input, OnChanges, OnInit, Output } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';

export interface FilterDef {
  key: string;
  label: string;
  type: 'search' | 'select' | 'date';
  options?: Array<{ label: string; value: string | number }>;
}

@Component({
  selector: 'app-filter-bar',
  standalone: true,
  imports: [CommonModule, FormsModule],
  templateUrl: './filter-bar.component.html',
  styleUrl: './filter-bar.component.css',
})
export class FilterBarComponent implements OnInit, OnChanges {
  @Input() defs: FilterDef[] = [];
  @Input() values: Record<string, string> = {};
  @Output() filterChange = new EventEmitter<Record<string, string>>();

  ngOnInit() {
    this.ensureDefaults();
  }

  ngOnChanges() {
    this.ensureDefaults();
  }

  private ensureDefaults() {
    for (const f of this.defs) {
      if (this.values[f.key] === undefined || this.values[f.key] === null) {
        this.values[f.key] = '';
      }
    }
  }

  emit() {
    this.filterChange.emit({ ...this.values });
  }

  clear() {
    this.values = {};
    this.ensureDefaults();
    this.emit();
  }
}
