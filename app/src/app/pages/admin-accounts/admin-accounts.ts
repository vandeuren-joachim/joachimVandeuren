import { Component, OnInit, inject, signal } from '@angular/core';
import { FormField, email, form, minLength, required, submit } from '@angular/forms/signals';
import { AlertBanner } from '../../components/alert-banner/alert-banner';
import { PageHeader } from '../../components/page-header/page-header';
import { ManagedUser } from '../../models/domain';
import { Auth } from '../../services/auth';
import { getErrorMessage } from '../../services/api-error';
import { BadgeApi } from '../../services/badge-api';

@Component({
  imports: [AlertBanner, FormField, PageHeader],
  selector: 'app-admin-accounts',
  styleUrl: './admin-accounts.css',
  templateUrl: './admin-accounts.html',
})
export class AdminAccounts implements OnInit {
  private readonly auth = inject(Auth);
  private readonly api = inject(BadgeApi);

  protected readonly user = this.auth.currentUser;
  protected readonly adminUsers = signal<ManagedUser[]>([]);
  protected readonly isLoading = signal(false);
  protected readonly error = signal('');
  protected readonly notice = signal('');
  protected readonly adminModel = signal({
    email: '',
    password: '',
    role: 'noc_admin' as 'noc_admin' | 'security'
  });
  protected readonly adminForm = form(this.adminModel, (schema) => {
    required(schema.email, { message: 'Enter an email address.' });
    email(schema.email, { message: 'Enter a valid email address.' });
    required(schema.password, { message: 'Enter a temporary password.' });
    minLength(schema.password, 12, { message: 'Passwords must contain at least 12 characters.' });
  });

  ngOnInit(): void {
    void this.loadUsers();
  }

  protected isCurrentUser(account: ManagedUser): boolean {
    return String(account.id) === this.user()?.id;
  }

  protected submitAdmin(event: SubmitEvent): void {
    event.preventDefault();
    submit(this.adminForm, async () => {
      await this.runAction(async () => {
        const account = this.adminModel();
        await this.api.createAdmin(account.email, account.password, account.role);
        this.adminModel.set({ email: '', password: '', role: 'noc_admin' });
        this.notice.set('Administrative account created.');
        this.adminUsers.set(await this.api.users());
      });
    });
  }

  protected async changeUserStatus(account: ManagedUser): Promise<void> {
    const status = account.status === 'active' ? 'disabled' : 'active';
    await this.runAction(async () => {
      await this.api.setUserStatus(String(account.id), status);
      this.adminUsers.set(await this.api.users());
      this.notice.set(`Account is now ${status}.`);
    });
  }

  private async loadUsers(): Promise<void> {
    this.isLoading.set(true);
    this.error.set('');
    try {
      this.adminUsers.set(await this.api.users());
    } catch (error) {
      this.error.set(getErrorMessage(error));
    } finally {
      this.isLoading.set(false);
    }
  }

  private async runAction(action: () => Promise<void>): Promise<void> {
    this.error.set('');
    this.notice.set('');
    this.isLoading.set(true);
    try {
      await action();
    } catch (error) {
      this.error.set(getErrorMessage(error));
    } finally {
      this.isLoading.set(false);
    }
  }
}
