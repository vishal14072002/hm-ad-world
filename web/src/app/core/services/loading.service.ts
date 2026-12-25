import { Injectable } from '@angular/core';
import { BehaviorSubject } from 'rxjs';

@Injectable({ providedIn: 'root' })
export class LoadingService {
  private active = 0;
  private subject = new BehaviorSubject<boolean>(false);
  loading$ = this.subject.asObservable();

  start() {
    this.active++;
    if (this.active === 1) {
      queueMicrotask(() => {
        if (this.active > 0) this.subject.next(true);
      });
    }
  }

  stop() {
    this.active = Math.max(0, this.active - 1);
    if (this.active === 0) {
      queueMicrotask(() => {
        if (this.active === 0) this.subject.next(false);
      });
    }
  }
}
