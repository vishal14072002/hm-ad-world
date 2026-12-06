import { Directive, Input, TemplateRef, ViewContainerRef, inject } from '@angular/core';
import { AuthService } from '../services/auth.service';

@Directive({
  selector: '[hasPermission]',
  standalone: true,
})
export class HasPermissionDirective {
  private templateRef = inject(TemplateRef<any>);
  private vcr = inject(ViewContainerRef);
  private auth = inject(AuthService);

  @Input() set hasPermission(permission: string) {
    this.vcr.clear();
    if (!permission || this.auth.hasPermission(permission)) {
      this.vcr.createEmbeddedView(this.templateRef);
    }
  }
}
