import { Component, computed, inject, input } from '@angular/core';
import { Auth } from '../../services/auth';

@Component({
  imports: [],
  selector: 'app-page-header',
  styleUrl: './page-header.css',
  templateUrl: './page-header.html',
})
export class PageHeader {
  private readonly auth = inject(Auth);
  readonly title = input.required<string>();
  protected readonly user = this.auth.currentUser;
  protected readonly roleLabel = computed(() => this.user()?.role.replace('_', ' ') ?? '');
}
