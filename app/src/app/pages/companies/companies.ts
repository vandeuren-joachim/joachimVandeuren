import { Component, OnInit, inject, signal } from '@angular/core';
import { DatePipe } from '@angular/common';
import { FormField, form, minLength, required, submit } from '@angular/forms/signals';
import { AlertBanner } from '../../components/alert-banner/alert-banner';
import { PageHeader } from '../../components/page-header/page-header';
import { Company } from '../../models/domain';
import { BadgeApi } from '../../services/badge-api';
import { getErrorMessage } from '../../services/api-error';

@Component({
  imports: [AlertBanner, DatePipe, FormField, PageHeader],
  selector: 'app-companies',
  styleUrl: './companies.css',
  templateUrl: './companies.html',
})
export class Companies implements OnInit {
  private readonly api = inject(BadgeApi);

  protected readonly companies = signal<Company[]>([]);
  protected readonly isLoading = signal(false);
  protected readonly error = signal('');
  protected readonly notice = signal('');
  protected readonly companyModel = signal({ name: '' });
  protected readonly companyForm = form(this.companyModel, (schema) => {
    required(schema.name, { message: 'Enter a company name.' });
    minLength(schema.name, 2, { message: 'Company names must contain at least two characters.' });
  });

  ngOnInit(): void {
    void this.loadCompanies();
  }

  protected submitCompany(event: SubmitEvent): void {
    event.preventDefault();
    submit(this.companyForm, async () => {
      await this.runAction(async () => {
        await this.api.createCompany(this.companyModel().name);
        this.companyModel.set({ name: '' });
        this.notice.set('Company created.');
        this.companies.set(await this.api.companies());
      });
    });
  }

  private async loadCompanies(): Promise<void> {
    this.isLoading.set(true);
    this.error.set('');
    try {
      this.companies.set(await this.api.companies());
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
