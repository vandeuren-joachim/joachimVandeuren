import { Component, OnInit, inject, signal } from '@angular/core';
import { DatePipe } from '@angular/common';
import { FormField, form, required, submit } from '@angular/forms/signals';
import { AlertBanner } from '../../components/alert-banner/alert-banner';
import { PageHeader } from '../../components/page-header/page-header';
import { BadgeownerProfile } from '../../models/domain';
import { getErrorMessage } from '../../services/api-error';
import { BadgeApi } from '../../services/badge-api';

@Component({
  imports: [AlertBanner, DatePipe, FormField, PageHeader],
  selector: 'app-profile',
  styleUrl: './profile.css',
  templateUrl: './profile.html',
})
export class Profile implements OnInit {
  private readonly api = inject(BadgeApi);

  protected readonly profile = signal<BadgeownerProfile | null>(null);
  protected readonly isLoading = signal(false);
  protected readonly error = signal('');
  protected readonly notice = signal('');
  protected readonly profileModel = signal({ firstName: '', lastName: '', phone: '' });
  protected readonly profileForm = form(this.profileModel, (schema) => {
    required(schema.firstName, { message: 'Enter your first name.' });
    required(schema.lastName, { message: 'Enter your last name.' });
  });

  ngOnInit(): void {
    void this.loadProfile();
  }

  protected submitProfile(event: SubmitEvent): void {
    event.preventDefault();
    submit(this.profileForm, async () => {
      await this.runAction(async () => {
        await this.api.saveProfile(this.profileModel());
        this.notice.set('Your profile was updated.');
      });
    });
  }

  private async loadProfile(): Promise<void> {
    this.isLoading.set(true);
    this.error.set('');
    try {
      const profile = await this.api.profile();
      this.profile.set(profile);
      this.profileModel.set({
        firstName: profile.firstName,
        lastName: profile.lastName,
        phone: profile.phone ?? ''
      });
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
