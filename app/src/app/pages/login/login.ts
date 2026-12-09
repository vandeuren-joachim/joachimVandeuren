import { Component, inject, signal } from '@angular/core';
import { Router } from '@angular/router';
import { FormField, email, form, required, submit } from '@angular/forms/signals';
import { firstValueFrom } from 'rxjs';
import { AlertBanner } from '../../components/alert-banner/alert-banner';
import { Auth } from '../../services/auth';
import { getErrorMessage } from '../../services/api-error';

@Component({
  imports: [FormField, AlertBanner],
  selector: 'app-login',
  styleUrl: './login.css',
  templateUrl: './login.html'
})
export class Login {
  private readonly auth = inject(Auth);
  private readonly router = inject(Router);
  protected readonly error = signal('');
  protected readonly isLoading = signal(false);
  protected readonly credentials = signal({ email: '', password: '' });
  protected readonly loginForm = form(this.credentials, (schema) => {
    required(schema.email, { message: 'Enter your email address.' });
    email(schema.email, { message: 'Enter a valid email address.' });
    required(schema.password, { message: 'Enter your password.' });
  });

  protected onSubmit(event: SubmitEvent): void {
    event.preventDefault();
    this.error.set('');
    submit(this.loginForm, async () => {
      this.isLoading.set(true);
      try {
        await firstValueFrom(this.auth.login(this.credentials().email, this.credentials().password));
        await this.router.navigateByUrl('/dashboard');
      } catch (error) {
        this.error.set(getErrorMessage(error));
      } finally {
        this.isLoading.set(false);
      }
    });
  }
}
