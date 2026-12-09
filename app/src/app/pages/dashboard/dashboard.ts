import { Component, computed, inject, signal } from '@angular/core';
import { Router, RouterLink, RouterLinkActive, RouterOutlet } from '@angular/router';
import { AlertBanner } from '../../components/alert-banner/alert-banner';
import { getDashboardNavigation } from '../../models/dashboard-navigation';
import { Auth } from '../../services/auth';
import { getErrorMessage } from '../../services/api-error';

@Component({
  imports: [AlertBanner, RouterLink, RouterLinkActive, RouterOutlet],
  selector: 'app-dashboard',
  styleUrl: './dashboard.css',
  templateUrl: './dashboard.html'
})
export class Dashboard {
  private readonly auth = inject(Auth);
  private readonly router = inject(Router);

  protected readonly user = this.auth.currentUser;
  protected readonly roleLabel = computed(() => this.user()?.role.replace('_', ' ') ?? '');
  protected readonly visibleNavigation = computed(() => getDashboardNavigation(this.user()?.role));
  protected readonly error = signal('');

  protected async logout(): Promise<void> {
    this.error.set('');
    try {
      await this.auth.logout();
      await this.router.navigateByUrl('/login');
    } catch (error) {
      this.error.set(getErrorMessage(error));
    }
  }
}
