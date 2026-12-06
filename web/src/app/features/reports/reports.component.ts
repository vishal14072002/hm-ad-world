import { Component, OnInit, inject } from '@angular/core';
import { CommonModule } from '@angular/common';
import { ApiService } from '../../core/services/api.service';

@Component({
  selector: 'app-reports',
  standalone: true,
  imports: [CommonModule],
  templateUrl: './reports.component.html',
  styleUrl: './reports.component.css',
})
export class ReportsComponent implements OnInit {
  private api = inject(ApiService);
  resourceUsage: Array<{ name: string; completed: number }> = [];
  idealPoints = '';
  actualPoints = '';

  get maxVal() { return Math.max(1, ...this.resourceUsage.map((r) => r.completed)); }

  ngOnInit() {
    this.api.getReports().subscribe((res) => {
      this.resourceUsage = res.resourceUsage;
      this.idealPoints = res.burndownActual.map((_v, i) => `${i * 38 + 10},${10 + i * 15}`).join(' ');
      this.actualPoints = res.burndownActual.map((v, i) => `${i * 38 + 10},${160 - v * 3.6 + 10}`).join(' ');
    });
  }
}
