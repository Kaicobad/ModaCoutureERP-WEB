import { Component, OnInit, inject, input, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { NzButtonModule } from 'ng-zorro-antd/button';
import { NzCardModule } from 'ng-zorro-antd/card';
import { NzInputModule } from 'ng-zorro-antd/input';
import {
  SAMPLING_RESOURCES,
  SamplingField,
  SamplingRecord,
  SamplingResource,
  SamplingService
} from '../../../services/sampling.service';
import { UiNotificationService } from '../../../services/ui-notification.service';

@Component({
  selector: 'app-sampling-master-data',
  imports: [FormsModule, NzButtonModule, NzCardModule, NzInputModule],
  templateUrl: './sampling-master-data.component.html',
  styleUrl: './sampling-master-data.component.css'
})
export class SamplingMasterDataComponent implements OnInit {
  private readonly sampling = inject(SamplingService);
  private readonly messages = inject(UiNotificationService);
  readonly isAdmin = input(false);
  protected readonly resources = SAMPLING_RESOURCES;
  protected readonly selectedResource = signal<SamplingResource>(SAMPLING_RESOURCES[0]);
  protected readonly records = signal<SamplingRecord[]>([]);
  protected readonly references = signal<Record<string, SamplingRecord[]>>({});
  protected readonly selectedId = signal<number | null>(null);
  protected readonly busy = signal(false);
  protected values: Record<string, string | number | boolean | null> = {};
  private loadVersion = 0;

  async ngOnInit(): Promise<void> {
    await this.load();
  }

  protected async resourceChanged(path: string): Promise<void> {
    const resource = this.resources.find(item => item.path === path);
    if (!resource) return;
    this.selectedResource.set(resource);
    this.clearForm();
    await this.load();
  }

  protected async load(): Promise<void> {
    const version = ++this.loadVersion;
    const resource = this.selectedResource();
    const referencePaths = [...new Set(resource.fields.flatMap(field =>
      field.optionsResource ? [field.optionsResource] : []
    ))];
    this.busy.set(true);
    try {
      const [records, ...references] = await Promise.all([
        this.sampling.getMasterRecords(resource),
        ...referencePaths.map(path => this.sampling.getMasterRecordsByPath(path))
      ]);
      if (version !== this.loadVersion) return;
      this.records.set(records);
      this.references.set(Object.fromEntries(referencePaths.map((path, index) => [path, references[index]])));
    } catch (error) {
      if (version === this.loadVersion) this.showError(error);
    } finally {
      if (version === this.loadVersion) this.busy.set(false);
    }
  }

  protected startCreate(): void {
    this.clearForm();
  }

  protected edit(record: SamplingRecord): void {
    const values: Record<string, string | number | boolean | null> = {};
    for (const field of this.selectedResource().fields) {
      const value = this.property(record, field.key);
      values[field.key] = field.type === 'boolean'
        ? value === true
        : field.type === 'date' && typeof value === 'string'
          ? value.slice(0, 10)
          : typeof value === 'string' || typeof value === 'number' ? value : null;
    }
    const id = this.property(record, 'id');
    this.selectedId.set(typeof id === 'number' ? id : null);
    this.values = values;
  }

  protected async save(formValid: boolean | null): Promise<void> {
    if (!formValid || this.busy()) return;
    const body: Record<string, string | number | boolean | null> = {};
    for (const field of this.selectedResource().fields) {
      const value = this.values[field.key];
      body[field.key] = this.serialize(field, value);
    }
    this.busy.set(true);
    try {
      const id = this.selectedId();
      if (id === null) await this.sampling.createMasterRecord(this.selectedResource(), body);
      else await this.sampling.updateMasterRecord(this.selectedResource(), id, body);
      this.messages.success(id === null ? 'Record created.' : 'Record updated.');
      this.clearForm();
      await this.load();
    } catch (error) {
      this.showError(error);
    } finally {
      this.busy.set(false);
    }
  }

  protected async remove(record: SamplingRecord): Promise<void> {
    const id = this.property(record, 'id');
    if (!this.isAdmin() || typeof id !== 'number' || this.busy()) return;
    this.busy.set(true);
    try {
      await this.sampling.deleteMasterRecord(this.selectedResource(), id);
      this.messages.success('Record deleted.');
      if (this.selectedId() === id) this.clearForm();
      await this.load();
    } catch (error) {
      this.showError(error);
    } finally {
      this.busy.set(false);
    }
  }

  protected displayValue(record: SamplingRecord, key: string): string {
    const value = this.property(record, key);
    return value === null || value === undefined ? '—' : String(value);
  }

  protected optionsFor(field: SamplingField): SamplingRecord[] {
    return field.optionsResource ? this.references()[field.optionsResource] ?? [] : [];
  }

  protected recordId(record: SamplingRecord): number | null {
    const id = this.property(record, 'id');
    return typeof id === 'number' ? id : null;
  }

  protected optionLabel(record: SamplingRecord): string {
    const id = this.recordId(record);
    const label = ['name', 'styleNo', 'sampleNo', 'code', 'iso2', 'gaugeGg', 'seq']
      .map(key => this.property(record, key))
      .find(value => value !== null && value !== undefined && String(value).trim() !== '');
    const detail = ['code', 'iso2', 'iso3']
      .map(key => this.property(record, key))
      .find(value => value !== null && value !== undefined && String(value).trim() !== '');
    const text = [label, detail].filter((value, index, all) =>
      value !== undefined && all.indexOf(value) === index
    ).map(String).join(' · ');
    return id === null ? text : `${text || 'Record'} (#${id})`;
  }

  private serialize(field: SamplingField, value: string | number | boolean | null): string | number | boolean | null {
    if (field.type === 'boolean') return value === true;
    if (field.type === 'number') {
      if (value === '' || value === null || value === undefined) return null;
      const number = Number(value);
      return Number.isFinite(number) ? number : null;
    }
    if (value === null || value === undefined || value === '') return field.required ? '' : null;
    return typeof value === 'string' ? value.trim() : value;
  }

  private property(record: SamplingRecord, key: string): unknown {
    const name = Object.keys(record).find(property => property.toLowerCase() === key.toLowerCase());
    return name ? record[name] : undefined;
  }

  private clearForm(): void {
    this.selectedId.set(null);
    this.values = Object.fromEntries(this.selectedResource().fields.map(field => [
      field.key,
      field.type === 'boolean' ? true : null
    ]));
  }

  private showError(error: unknown): void {
    this.messages.error(error instanceof Error ? error.message : 'Sampling request failed.');
  }
}
