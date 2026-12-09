import { Component, OnInit, computed, inject, signal } from '@angular/core';
import { FormField, form, required, submit } from '@angular/forms/signals';
import { AlertBanner } from '../../components/alert-banner/alert-banner';
import { PageHeader } from '../../components/page-header/page-header';
import { Company, DataCenter, Hall, ServerRoom } from '../../models/domain';
import { Auth } from '../../services/auth';
import { getErrorMessage } from '../../services/api-error';
import { BadgeApi } from '../../services/badge-api';

@Component({
  imports: [AlertBanner, FormField, PageHeader],
  selector: 'app-server-rooms',
  styleUrl: './server-rooms.css',
  templateUrl: './server-rooms.html',
})
export class ServerRooms implements OnInit {
  private readonly auth = inject(Auth);
  private readonly api = inject(BadgeApi);

  protected readonly user = this.auth.currentUser;
  protected readonly isSuperadmin = computed(() => this.user()?.role === 'superadmin');
  protected readonly rooms = signal<ServerRoom[]>([]);
  protected readonly dataCenters = signal<DataCenter[]>([]);
  protected readonly halls = signal<Hall[]>([]);
  protected readonly companies = signal<Company[]>([]);
  protected readonly isLoading = signal(false);
  protected readonly error = signal('');
  protected readonly notice = signal('');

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
    void this.loadRooms();
  }

  protected submitDataCenter(event: SubmitEvent): void {
    event.preventDefault();
    submit(this.dataCenterForm, async () => {
      await this.runAction(async () => {
        const location = this.dataCenterModel();
        const created = await this.api.createDataCenter(location.name, location.address);
        this.dataCenterModel.set({ name: '', address: '' });
        this.hallModel.update((hall) => ({ ...hall, dataCenterId: String(created.dataCenter.id) }));
        this.dataCenters.set(await this.api.dataCenters());
        this.notice.set('Datacenter created.');
      });
    });
  }

  protected submitHall(event: SubmitEvent): void {
    event.preventDefault();
    submit(this.hallForm, async () => {
      await this.runAction(async () => {
        const hall = this.hallModel();
        const created = await this.api.createHall(Number(hall.dataCenterId), hall.name);
        this.hallModel.update((current) => ({ ...current, name: '' }));
        this.roomModel.update((room) => ({ ...room, hallId: String(created.hall.id) }));
        this.halls.set(await this.api.halls());
        this.notice.set('Hall created.');
      });
    });
  }

  protected submitRoom(event: SubmitEvent): void {
    event.preventDefault();
    submit(this.roomForm, async () => {
      await this.runAction(async () => {
        const room = this.roomModel();
        await this.api.createRoom(Number(room.hallId), Number(room.companyId), room.name);
        this.roomModel.update((current) => ({ ...current, name: '' }));
        this.rooms.set(await this.api.rooms());
        this.notice.set('Server room created.');
      });
    });
  }

  private async loadRooms(): Promise<void> {
    this.isLoading.set(true);
    this.error.set('');
    try {
      this.rooms.set(await this.api.rooms());
      if (this.isSuperadmin()) {
        const [dataCenters, halls, companies] = await Promise.all([
          this.api.dataCenters(),
          this.api.halls(),
          this.api.companies()
        ]);
        this.dataCenters.set(dataCenters);
        this.halls.set(halls);
        this.companies.set(companies);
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
