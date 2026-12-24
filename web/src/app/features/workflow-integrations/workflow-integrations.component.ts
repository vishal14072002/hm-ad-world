import { Component, OnInit, inject } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { ApiService } from '../../core/services/api.service';
import { AuthService } from '../../core/services/auth.service';

@Component({
  selector: 'app-workflow-integrations',
  standalone: true,
  imports: [CommonModule, FormsModule],
  templateUrl: './workflow-integrations.component.html',
  styleUrl: './workflow-integrations.component.css',
})
export class WorkflowIntegrationsComponent implements OnInit {
  private api = inject(ApiService);
  auth = inject(AuthService);

  prefs: any = null;
  loading = true;

  ngOnInit() {
    this.api.getPreferences().subscribe({
      next: (p) => {
        this.prefs = p;
        this.loading = false;
      },
      error: () => {
        this.loading = false;
      },
    });
  }

  savePrefs() {
    if (!this.prefs) return;
    this.api.updatePreferences(this.prefs).subscribe();
  }
}
