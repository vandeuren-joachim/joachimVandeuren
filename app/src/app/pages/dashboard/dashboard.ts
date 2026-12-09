import { Component, OnInit, computed, inject, signal } from '@angular/core';
import { DatePipe } from '@angular/common';
import { FormField, email, form, minLength, required, submit } from '@angular/forms/signals';
import { Router } from '@angular/router';
import { firstValueFrom } from 'rxjs';
import { AlertBanner } from '../../components/alert-banner/alert-banner';
import {
  Badgeowner,
  BadgeownerDetails,
  BadgeownerProfile,
  ClientAccount,
  Company,
  DataCenter,
  Hall,
  ManagedUser,
  ServerRoom
} from '../../models/domain';
import { UserRole } from '../../models/user';
import { Auth } from '../../services/auth';
import { BadgeApi } from '../../services/badge-api';
import { getErrorMessage } from '../../services/api-error';

type Section = 'overview' | 'badgeowners' | 'clients' | 'companies' | 'users' | 'rooms' | 'profile';
type OwnerType = 'long_term' | 'temporary';

interface NavigationItem {
  id: Section;
  label: string;
  roles: UserRole[];
}

const navigation: NavigationItem[] = [
  { id: 'overview', label: 'Overview', roles: ['superadmin', 'noc_admin', 'security', 'client', 'badgeowner'] },
  { id: 'companies', label: 'Companies', roles: ['superadmin'] },
  { id: 'clients', label: 'Clients', roles: ['superadmin', 'noc_admin', 'security'] },
  { id: 'users', label: 'Admin accounts', roles: ['superadmin'] },
  { id: 'rooms', label: 'Server rooms', roles: ['superadmin', 'noc_admin', 'security', 'client'] },
  { id: 'badgeowners', label: 'Badgeowners', roles: ['superadmin', 'noc_admin', 'security', 'client'] },
  { id: 'profile', label: 'My profile', roles: ['badgeowner'] }
];

@Component({
  imports: [DatePipe, FormField, AlertBanner],
  selector: 'app-dashboard',
  styleUrl: './dashboard.css',
  templateUrl: './dashboard.html'
})
export class Dashboard implements OnInit {
  private readonly auth = inject(Auth);
  private readonly api = inject(BadgeApi);
  private readonly router = inject(Router);

  protected readonly user = this.auth.currentUser;
  protected readonly roleLabel = computed(() => this.user()?.role.replace('_', ' ') ?? '');
  protected readonly pageHeading = computed(() => {
    const headings: Record<Section, string> = {
      overview: 'Overview',
      badgeowners: 'Badgeowners',
      clients: 'Clients',
      companies: 'Companies',
      users: 'Administrative accounts',
      rooms: 'Server rooms',
      profile: 'My profile'
    };
    return headings[this.activeSection()];
  });
  protected readonly visibleNavigation = computed(() => {
    const role = this.user()?.role;
    return navigation.filter((item) => role && item.roles.includes(role));
  });
  protected readonly isSuperadmin = computed(() => this.user()?.role === 'superadmin');
  protected readonly isCompanyAdmin = computed(() => ['superadmin', 'noc_admin'].includes(this.user()?.role ?? ''));
  protected readonly canCreateBadgeowners = computed(() =>
    ['superadmin', 'noc_admin', 'client'].includes(this.user()?.role ?? '')
  );
  protected readonly canManageAccess = computed(() =>
    ['superadmin', 'noc_admin'].includes(this.user()?.role ?? '')
  );
  protected readonly activeSection = signal<Section>('overview');
  protected readonly isLoading = signal(false);
  protected readonly error = signal('');
  protected readonly notice = signal('');
  protected readonly companies = signal<Company[]>([]);
  protected readonly dataCenters = signal<DataCenter[]>([]);
  protected readonly halls = signal<Hall[]>([]);
  protected readonly clients = signal<ClientAccount[]>([]);
  protected readonly adminUsers = signal<ManagedUser[]>([]);
  protected readonly rooms = signal<ServerRoom[]>([]);
  protected readonly badgeowners = signal<Badgeowner[]>([]);
  protected readonly profile = signal<BadgeownerProfile | null>(null);
  protected readonly selectedOwner = signal<BadgeownerDetails | null>(null);
  protected readonly selectedRoomIds = signal<number[]>([]);
  protected readonly accessRooms = computed(() => {
    const owner = this.selectedOwner();
    return owner
      ? this.rooms().filter((room) => String(room.companyId) === String(owner.companyId))
      : [];
  });

  protected readonly companyModel = signal({ name: '' });
  protected readonly companyForm = form(this.companyModel, (schema) => {
    required(schema.name, { message: 'Enter a company name.' });
    minLength(schema.name, 2, { message: 'Company names must contain at least two characters.' });
  });

  protected readonly clientModel = signal({ companyId: '', email: '', password: '' });
  protected readonly clientForm = form(this.clientModel, (schema) => {
    required(schema.companyId, { message: 'Select a company.' });
    required(schema.email, { message: 'Enter an email address.' });
    email(schema.email, { message: 'Enter a valid email address.' });
    required(schema.password, { message: 'Enter a temporary password.' });
    minLength(schema.password, 12, { message: 'Passwords must contain at least 12 characters.' });
  });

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

  protected readonly profileModel = signal({ firstName: '', lastName: '', phone: '' });
  protected readonly profileForm = form(this.profileModel, (schema) => {
    required(schema.firstName, { message: 'Enter your first name.' });
    required(schema.lastName, { message: 'Enter your last name.' });
  });

  protected readonly dataCenterModel = signal({ name: '', address: '' });
  protected readonly dataCenterForm = form(this.dataCenterModel, (schema) => {
    required(schema.name, { message: 'Enter a datacenter name.' });
    required(schema.address, { message: 'Enter a datacenter address.' });
  });

  protected readonly hallModel = signal({ dataCenterId: '', name: '' });
  protected readonly hallForm = form(this.hallModel, (schema) => {
    required(schema.dataCenterId, { message: 'Select a datacenter.' });
    required(schema.name, { message: 'Enter a hall name.' });
  });

  protected readonly roomModel = signal({ hallId: '', companyId: '', name: '' });
  protected readonly roomForm = form(this.roomModel, (schema) => {
    required(schema.hallId, { message: 'Select a hall.' });
    required(schema.companyId, { message: 'Select a company.' });
    required(schema.name, { message: 'Enter a server room name.' });
  });

  ngOnInit(): void {
    if (this.user()?.role === 'badgeowner') {
      void this.selectSection('profile');
    }
  }

  protected async selectSection(section: Section): Promise<void> {
    this.activeSection.set(section);
    this.selectedOwner.set(null);
    this.error.set('');
    this.notice.set('');
    this.isLoading.set(true);
    try {
      switch (section) {
        case 'companies':
          this.companies.set(await firstValueFrom(this.api.companies()));
          break;
        case 'clients':
          this.clients.set(await firstValueFrom(this.api.clients()));
          if (this.isCompanyAdmin()) {
            this.companies.set(await firstValueFrom(this.api.companies()));
          }
          break;
        case 'users':
          this.adminUsers.set(await firstValueFrom(this.api.users()));
          break;
        case 'rooms':
          this.rooms.set(await firstValueFrom(this.api.rooms()));
          if (this.isSuperadmin()) {
            const [dataCenters, halls, companies] = await Promise.all([
              firstValueFrom(this.api.dataCenters()),
              firstValueFrom(this.api.halls()),
              firstValueFrom(this.api.companies())
            ]);
            this.dataCenters.set(dataCenters);
            this.halls.set(halls);
            this.companies.set(companies);
          }
          break;
        case 'badgeowners': {
          const [owners, rooms] = await Promise.all([
            firstValueFrom(this.api.badgeowners()),
            firstValueFrom(this.api.rooms())
          ]);
          this.badgeowners.set(owners);
          this.rooms.set(rooms);
          if (this.isCompanyAdmin()) {
            this.companies.set(await firstValueFrom(this.api.companies()));
          }
          break;
        }
        case 'profile': {
          const profile = await firstValueFrom(this.api.profile());
          this.profile.set(profile);
          this.profileModel.set({
            firstName: profile.firstName,
            lastName: profile.lastName,
            phone: profile.phone ?? ''
          });
          break;
        }
        case 'overview':
          break;
      }
    } catch (error) {
      this.error.set(getErrorMessage(error));
    } finally {
      this.isLoading.set(false);
    }
  }

  protected async logout(): Promise<void> {
    this.error.set('');
    try {
      await firstValueFrom(this.auth.logout());
      await this.router.navigateByUrl('/login');
    } catch (error) {
      this.error.set(getErrorMessage(error));
    }
  }

  protected closeRoomAccess(): void {
    this.selectedOwner.set(null);
  }

  protected isCurrentUser(account: ManagedUser): boolean {
    return String(account.id) === this.user()?.id;
  }

  protected submitCompany(event: SubmitEvent): void {
    event.preventDefault();
    submit(this.companyForm, async () => {
      await this.runAction(async () => {
        await firstValueFrom(this.api.createCompany(this.companyModel().name));
        this.companyModel.set({ name: '' });
        this.notice.set('Company created.');
        this.companies.set(await firstValueFrom(this.api.companies()));
      });
    });
  }

  protected submitDataCenter(event: SubmitEvent): void {
    event.preventDefault();
    submit(this.dataCenterForm, async () => {
      await this.runAction(async () => {
        const location = this.dataCenterModel();
        const created = await firstValueFrom(this.api.createDataCenter(location.name, location.address));
        this.dataCenterModel.set({ name: '', address: '' });
        this.hallModel.update((hall) => ({ ...hall, dataCenterId: String(created.dataCenter.id) }));
        this.dataCenters.set(await firstValueFrom(this.api.dataCenters()));
        this.notice.set('Datacenter created.');
      });
    });
  }

  protected submitHall(event: SubmitEvent): void {
    event.preventDefault();
    submit(this.hallForm, async () => {
      await this.runAction(async () => {
        const hall = this.hallModel();
        const created = await firstValueFrom(this.api.createHall(Number(hall.dataCenterId), hall.name));
        this.hallModel.update((current) => ({ ...current, name: '' }));
        this.roomModel.update((room) => ({ ...room, hallId: String(created.hall.id) }));
        this.halls.set(await firstValueFrom(this.api.halls()));
        this.notice.set('Hall created.');
      });
    });
  }

  protected submitRoom(event: SubmitEvent): void {
    event.preventDefault();
    submit(this.roomForm, async () => {
      await this.runAction(async () => {
        const room = this.roomModel();
        await firstValueFrom(this.api.createRoom(
          Number(room.hallId),
          Number(room.companyId),
          room.name
        ));
        this.roomModel.update((current) => ({ ...current, name: '' }));
        this.rooms.set(await firstValueFrom(this.api.rooms()));
        this.notice.set('Server room created.');
      });
    });
  }

  protected submitClient(event: SubmitEvent): void {
    event.preventDefault();
    submit(this.clientForm, async () => {
      await this.runAction(async () => {
        const client = this.clientModel();
        await firstValueFrom(this.api.createClient(Number(client.companyId), client.email, client.password));
        this.clientModel.set({ companyId: '', email: '', password: '' });
        this.notice.set('Client account created.');
        this.clients.set(await firstValueFrom(this.api.clients()));
      });
    });
  }

  protected submitAdmin(event: SubmitEvent): void {
    event.preventDefault();
    submit(this.adminForm, async () => {
      await this.runAction(async () => {
        const account = this.adminModel();
        await firstValueFrom(this.api.createAdmin(account.email, account.password, account.role));
        this.adminModel.set({ email: '', password: '', role: 'noc_admin' });
        this.notice.set('Administrative account created.');
        this.adminUsers.set(await firstValueFrom(this.api.users()));
      });
    });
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
        await firstValueFrom(this.api.createBadgeowner(payload));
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
        this.badgeowners.set(await firstValueFrom(this.api.badgeowners()));
      });
    });
  }

  protected submitProfile(event: SubmitEvent): void {
    event.preventDefault();
    submit(this.profileForm, async () => {
      await this.runAction(async () => {
        await firstValueFrom(this.api.saveProfile(this.profileModel()));
        this.notice.set('Your profile was updated.');
      });
    });
  }

  protected async changeBadgeownerStatus(owner: Badgeowner): Promise<void> {
    const status = owner.status === 'active' ? 'suspended' : 'active';
    await this.runAction(async () => {
      await firstValueFrom(this.api.setBadgeownerStatus(String(owner.id), status));
      this.badgeowners.set(await firstValueFrom(this.api.badgeowners()));
      this.notice.set(`Badge ${owner.badgeNumber} is now ${status}.`);
    });
  }

  protected async editRoomAccess(owner: Badgeowner): Promise<void> {
    this.error.set('');
    try {
      const details = await firstValueFrom(this.api.badgeowner(String(owner.id)));
      this.selectedOwner.set(details);
      this.selectedRoomIds.set(details.rooms.map((room) => Number(room.id)));
    } catch (error) {
      this.error.set(getErrorMessage(error));
    }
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
      await firstValueFrom(this.api.setRoomAccess(
        String(owner.id),
        this.selectedRoomIds()
      ));
      this.notice.set('Room access updated.');
      this.selectedOwner.set(null);
      this.badgeowners.set(await firstValueFrom(this.api.badgeowners()));
    });
  }

  protected async changeClientStatus(client: ClientAccount): Promise<void> {
    const status = client.status === 'active' ? 'disabled' : 'active';
    await this.runAction(async () => {
      await firstValueFrom(this.api.setClientStatus(String(client.id), status));
      this.clients.set(await firstValueFrom(this.api.clients()));
      this.notice.set(`Client account is now ${status}.`);
    });
  }

  protected async changeUserStatus(user: ManagedUser): Promise<void> {
    const status = user.status === 'active' ? 'disabled' : 'active';
    await this.runAction(async () => {
      await firstValueFrom(this.api.setUserStatus(String(user.id), status));
      this.adminUsers.set(await firstValueFrom(this.api.users()));
      this.notice.set(`Account is now ${status}.`);
    });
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
