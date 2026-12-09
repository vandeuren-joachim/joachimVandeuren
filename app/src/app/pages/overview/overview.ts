import { Component, computed, inject } from '@angular/core';
import { RouterLink } from '@angular/router';
import { PageHeader } from '../../components/page-header/page-header';
import { getDashboardNavigation } from '../dashboard/dashboard-navigation';
import { Auth } from '../../services/auth';

@Component({
  imports: [PageHeader, RouterLink],
  selector: 'app-overview',
  styleUrl: './overview.css',
  templateUrl: './overview.html',
})
export class Overview {
  private readonly auth = inject(Auth);
  protected readonly user = this.auth.currentUser;
  protected readonly roleLabel = computed(() => this.user()?.role.replace('_', ' ') ?? '');
  protected readonly navigation = computed(() => getDashboardNavigation(this.user()?.role));
}
