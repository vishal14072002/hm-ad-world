import { Component, OnInit, inject } from '@angular/core';
import { CommonModule } from '@angular/common';
import { ApiService } from '../../core/services/api.service';
import { OrgNode } from '../../core/models/types';

@Component({
  selector: 'app-org-chart',
  standalone: true,
  imports: [CommonModule],
  templateUrl: './org-chart.component.html',
  styleUrl: './org-chart.component.css',
})
export class OrgChartComponent implements OnInit {
  private api = inject(ApiService);
  root: OrgNode | null = null;

  ngOnInit() { this.api.getOrgChart().subscribe((r) => (this.root = r)); }
  initials(n: string) { return n.split(' ').map((w) => w[0]).join('').slice(0, 2).toUpperCase(); }
}
