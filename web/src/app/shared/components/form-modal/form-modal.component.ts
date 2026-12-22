import { Component, EventEmitter, HostListener, Input, OnChanges, Output, SimpleChanges } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';

export interface ModalField {
  key: string;
  label: string;
  type?: 'text' | 'number' | 'date' | 'select' | 'textarea' | 'file' | 'email' | 'password';
  placeholder?: string;
  options?: Array<{ label: string; value: string | number }>;
  defaultValue?: any;
  full?: boolean;
  required?: boolean;
  min?: number | string;
  multiple?: boolean;
}

@Component({
  selector: 'app-form-modal',
  standalone: true,
  imports: [CommonModule, FormsModule],
  templateUrl: './form-modal.component.html',
  styleUrl: './form-modal.component.css',
})
export class FormModalComponent implements OnChanges {
  @Input() open = false;
  @Input() title = '';
  @Input() okLabel = 'Save';
  @Input() extraActionLabel = '';
  @Input() fields: ModalField[] = [];
  @Input() error = '';
  @Output() close = new EventEmitter<void>();
  @Output() save = new EventEmitter<Record<string, any>>();
  @Output() extraAction = new EventEmitter<void>();
  @Output() fieldChange = new EventEmitter<{ key: string; value: any; form: Record<string, any> }>();

  form: Record<string, any> = {};

  ngOnChanges(changes: SimpleChanges) {
    if (changes['open'] && this.open) {
      this.form = {};
      for (const f of this.fields) {
        this.form[f.key] = f.defaultValue ?? (f.type === 'select' && f.options?.length ? f.options[0].value : '');
      }
      return;
    }

    // Keep dependent selects (e.g. Status when Service changes) valid when field options update while open
    if (this.open && changes['fields'] && !changes['open']) {
      for (const f of this.fields) {
        if (f.type === 'select' && f.options?.length) {
          const cur = this.form[f.key];
          const valid = f.options.some((o) => String(o.value) === String(cur));
          if (!valid) {
            this.form[f.key] = f.defaultValue && f.options.some((o) => String(o.value) === String(f.defaultValue))
              ? f.defaultValue
              : f.options[0].value;
          }
        }
      }
    }
  }

  onValueChange(key: string, value: any) {
    this.form[key] = value;
    this.fieldChange.emit({ key, value, form: { ...this.form } });
  }

  onFileChange(key: string, ev: Event) {
    const input = ev.target as HTMLInputElement;
    this.form[key] = input.files ? Array.from(input.files) : [];
  }

  onBackdrop(ev: MouseEvent) {
    if (ev.target === ev.currentTarget) this.close.emit();
  }

  @HostListener('document:keydown.escape')
  onEsc() {
    if (this.open) this.close.emit();
  }

  submit() {
    this.save.emit({ ...this.form });
  }
}
