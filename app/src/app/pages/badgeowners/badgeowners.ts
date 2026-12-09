import { Component, OnInit, computed, inject, signal } from '@angular/core';
import { DatePipe } from '@angular/common';
import { FormField, email, form, minLength, required, submit } from '@angular/forms/signals';
import { AlertBanner } from '../../components/alert-banner/alert-banner';
import { PageHeader } from '../../components/page-header/page-header';
import { Badgeowner, BadgeownerDetails, Company, ServerRoom } from '../../models/domain';
import { Auth } from '../../services/auth';
import { getErrorMessage } from '../../services/api-error';
import { BadgeApi } from '../../services/badge-api';

type OwnerType = 'long_term' | 'temporary';

@Component({
  imports: [AlertBanner, DatePipe, FormField, PageHeader],
  selector: 'app-badgeowners',
  styleUrl: './badgeowners.css',
  templateUrl: './badgeowners.html',
})
export class Badgeowners implements OnInit {
  private readonly auth = inject(Auth);
  private readonly api = inject(BadgeApi);

  protected readonly user = this.auth.currentUser;
  protected readonly isCompanyAdmin = computed(() =>
    ['superadmin', 'noc_admin'].includes(this.user()?.role ?? '')
  );
  protected readonly canCreateBadgeowners = computed(() =>
    ['superadmin', 'noc_admin', 'client'].includes(this.user()?.role ?? '')
  );
  protected readonly canManageAccess = computed(() =>
    ['superadmin', 'noc_admin'].includes(this.user()?.role ?? '')
  );
  protected readonly badgeowners = signal<Badgeowner[]>([]);
  protected readonly rooms = signal<ServerRoom[]>([]);
  protected readonly companies = signal<Company[]>([]);
  protected readonly selectedOwner = signal<BadgeownerDetails | null>(null);
  protected readonly selectedRoomIds = signal<number[]>([]);
  protected readonly accessRooms = computed(() => {
    const owner = this.selectedOwner();
    return owner
      ? this.rooms().filter((room) => String(room.companyId) === String(owner.companyId))
      : [];
  });
  protected readonly isLoading = signal(false);
  protected readonly error = signal('');
  protected readonly notice = signal('');

  protected readonly ownerModel = signal({
    companyId: '',
    email: '',
    password: '',
    firstName: '',
    lastName: '',
    phone: '',
    badgeNumber: '',
    serialNumber: '',
    ownerType: 'long_term' as OwnerType,
    expiresAt: ''
  });
  protected readonly ownerForm = form(this.ownerModel, (schema) => {
    required(schema.companyId, {
      message: 'Select a company.',
      when: () => this.isCompanyAdmin()
    });
    required(schema.email, { message: 'Enter an email address.' });
    email(schema.email, { message: 'Enter a valid email address.' });
    required(schema.password, { message: 'Set an initial password for the badgeowner.' });
    minLength(schema.password, 12, { message: 'Passwords must contain at least 12 characters.' });
    required(schema.firstName, { message: 'Enter the badgeowner first name.' });
    required(schema.lastName, { message: 'Enter the badgeowner last name.' });
    required(schema.badgeNumber, { message: 'Enter the badge number.' });
    required(schema.serialNumber, { message: 'Enter the physical badge serial number.' });
    required(schema.expiresAt, {
      message: 'Temporary badgeowners need an expiry date.',
      when: ({ valueOf }) => valueOf(schema.ownerType) === 'temporary'
    });
  });

  ngOnInit(): void {
    void this.loadBadgeowners();
  }

  protected submitBadgeowner(event: SubmitEvent): void {
    event.preventDefault();
    submit(this.ownerForm, async () => {
      await this.runAction(async () => {
        const owner = this.ownerModel();
        const payload = {
          email: owner.email,
          password: owner.password,
          firstName: owner.firstName,
          lastName: owner.lastName,
          phone: owner.phone,
          badgeNumber: owner.badgeNumber,
          serialNumber: owner.serialNumber,
          ownerType: owner.ownerType,
          ...(this.isCompanyAdmin() ? { companyId: Number(owner.companyId) } : {}),
          ...(owner.ownerType === 'temporary' && owner.expiresAt
            ? { expiresAt: new Date(owner.expiresAt).toISOString() }
            : {})
        };
        await this.api.createBadgeowner(payload);
        this.ownerModel.set({
          companyId: '',
          email: '',
          password: '',
          firstName: '',
          lastName: '',
          phone: '',
          badgeNumber: '',
          serialNumber: '',
          ownerType: 'long_term',
          expiresAt: ''
        });
        this.notice.set('Badgeowner created. Set room access from the badgeowners list.');
        this.badgeowners.set(await this.api.badgeowners());
      });
    });
  }

  protected async changeBadgeownerStatus(owner: Badgeowner): Promise<void> {
    const status = owner.status === 'active' ? 'suspended' : 'active';
    await this.runAction(async () => {
      await this.api.setBadgeownerStatus(String(owner.id), status);
      this.badgeowners.set(await this.api.badgeowners());
      this.notice.set(`Badge ${owner.badgeNumber} is now ${status}.`);
    });
  }

  protected async editRoomAccess(owner: Badgeowner): Promise<void> {
    this.error.set('');
    try {
      const details = await this.api.badgeowner(String(owner.id));
      this.selectedOwner.set(details);
      this.selectedRoomIds.set(details.rooms.map((room) => Number(room.id)));
    } catch (error) {
      this.error.set(getErrorMessage(error));
    }
  }

  protected closeRoomAccess(): void {
    this.selectedOwner.set(null);
  }

  protected toggleRoomAccess(roomId: string | number, event: Event): void {
    const target = event.target;
    if (!(target instanceof HTMLInputElement)) {
      return;
    }
    const id = Number(roomId);
    const selected = this.selectedRoomIds();
    this.selectedRoomIds.set(target.checked
      ? [...selected, id]
      : selected.filter((selectedId) => selectedId !== id));
  }

  protected isRoomSelected(roomId: string | number): boolean {
    return this.selectedRoomIds().includes(Number(roomId));
  }

  protected async saveRoomAccess(): Promise<void> {
    const owner = this.selectedOwner();
    if (!owner) {
      return;
    }
    await this.runAction(async () => {
      await this.api.setRoomAccess(String(owner.id), this.selectedRoomIds());
      this.notice.set('Room access updated.');
      this.selectedOwner.set(null);
      this.badgeowners.set(await this.api.badgeowners());
    });
  }

  private async loadBadgeowners(): Promise<void> {
    this.isLoading.set(true);
    this.error.set('');
    try {
      const [owners, rooms] = await Promise.all([
        this.api.badgeowners(),
        this.api.rooms()
      ]);
      this.badgeowners.set(owners);
      this.rooms.set(rooms);
      if (this.isCompanyAdmin()) {
        this.companies.set(await this.api.companies());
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
