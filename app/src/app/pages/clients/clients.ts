import { Component, OnInit, computed, inject, signal } from '@angular/core';
import { FormField, email, form, minLength, required, submit } from '@angular/forms/signals';
import { AlertBanner } from '../../components/alert-banner/alert-banner';
import { PageHeader } from '../../components/page-header/page-header';
import { ClientAccount, Company } from '../../models/domain';
import { Auth } from '../../services/auth';
import { getErrorMessage } from '../../services/api-error';
import { BadgeApi } from '../../services/badge-api';

@Component({
  imports: [AlertBanner, FormField, PageHeader],
  selector: 'app-clients',
  styleUrl: './clients.css',
  templateUrl: './clients.html',
})
export class Clients implements OnInit {
  private readonly auth = inject(Auth);
  private readonly api = inject(BadgeApi);

  protected readonly user = this.auth.currentUser;
  protected readonly isCompanyAdmin = computed(() =>
    ['superadmin', 'noc_admin'].includes(this.user()?.role ?? '')
  );
  protected readonly clients = signal<ClientAccount[]>([]);
  protected readonly companies = signal<Company[]>([]);
  protected readonly isLoading = signal(false);
  protected readonly error = signal('');
  protected readonly notice = signal('');
  protected readonly clientModel = signal({ companyId: '', email: '', password: '' });
  protected readonly clientForm = form(this.clientModel, (schema) => {
    required(schema.companyId, { message: 'Select a company.' });
    required(schema.email, { message: 'Enter an email address.' });
    email(schema.email, { message: 'Enter a valid email address.' });
    required(schema.password, { message: 'Enter a temporary password.' });
    minLength(schema.password, 12, { message: 'Passwords must contain at least 12 characters.' });
  });

  ngOnInit(): void {
    void this.loadClients();
  }

  protected submitClient(event: SubmitEvent): void {
    event.preventDefault();
    submit(this.clientForm, async () => {
      await this.runAction(async () => {
        const client = this.clientModel();
        await this.api.createClient(Number(client.companyId), client.email, client.password);
        this.clientModel.set({ companyId: '', email: '', password: '' });
        this.notice.set('Client account created.');
        this.clients.set(await this.api.clients());
      });
    });
  }

  protected async changeClientStatus(client: ClientAccount): Promise<void> {
    const status = client.status === 'active' ? 'disabled' : 'active';
    await this.runAction(async () => {
      await this.api.setClientStatus(String(client.id), status);
      this.clients.set(await this.api.clients());
      this.notice.set(`Client account is now ${status}.`);
    });
  }

  private async loadClients(): Promise<void> {
    this.isLoading.set(true);
    this.error.set('');
    try {
      if (this.isCompanyAdmin()) {
        const [clients, companies] = await Promise.all([
          this.api.clients(),
          this.api.companies()
        ]);
        this.clients.set(clients);
        this.companies.set(companies);
      } else {
        this.clients.set(await this.api.clients());
      }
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
