import { Component, input } from '@angular/core';

@Component({
  imports: [],
  selector: 'app-alert-banner',
  styleUrl: './alert-banner.css',
  templateUrl: './alert-banner.html'
})
export class AlertBanner {
  readonly message = input('');
  readonly kind = input<'error' | 'success'>('error');
}
