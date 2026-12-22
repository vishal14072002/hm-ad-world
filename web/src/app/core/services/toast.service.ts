import { Injectable } from '@angular/core';
import { BehaviorSubject } from 'rxjs';

export interface ToastMessage {
  id: number;
  text: string;
  type: 'ok' | 'bad' | 'info';
}

@Injectable({ providedIn: 'root' })
export class ToastService {
  private nextId = 1;
  private subject = new BehaviorSubject<ToastMessage[]>([]);
  toasts$ = this.subject.asObservable();

  show(text: string, type: 'ok' | 'bad' | 'info' = 'ok', durationMs = 3200) {
    const id = this.nextId++;
    const next = [...this.subject.value.slice(-3), { id, text, type }];
    this.subject.next(next);
    if (durationMs > 0) {
      setTimeout(() => this.dismiss(id), durationMs);
    }
  }

  success(text: string) {
    this.show(text, 'ok', 3000);
  }

  error(text: string) {
    this.show(text, 'bad', 4500);
  }

  dismiss(id: number) {
    this.subject.next(this.subject.value.filter((t) => t.id !== id));
  }
}
