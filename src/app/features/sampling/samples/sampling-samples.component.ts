import { Component, OnDestroy, OnInit, inject, input, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { NzButtonModule } from 'ng-zorro-antd/button';
import { NzCardModule } from 'ng-zorro-antd/card';
import { NzInputModule } from 'ng-zorro-antd/input';
import { NzTableModule } from 'ng-zorro-antd/table';
import { SamplingField, SamplingRecord, SamplingService } from '../../../services/sampling.service';
import { UiNotificationService } from '../../../services/ui-notification.service';
import { SamplingList } from '../sampling-list';
import { SamplingListControlsComponent } from '../sampling-list-controls.component';
import { SampleImagesComponent } from './sample-images.component';

const SAMPLE_FIELDS: SamplingField[] = [
  { key: 'sampleNo', label: 'Sample number', type: 'text', required: true },
  { key: 'styleId', label: 'Style', type: 'number', required: true, optionsResource: 'Styles' },
  { key: 'colorId', label: 'Color', type: 'number', optionsResource: 'Colors' },
  {
    key: 'sampleType', label: 'Sample type', type: 'select', required: true,
    options: ['BUYER_REF', 'PRESENTATION', 'PROTOTYPE', 'REVISION', 'FIT', 'SIZE_SET', 'PP', 'TOP']
      .map(value => ({ value, label: value.replaceAll('_', ' ') }))
  },
  { key: 'roundNo', label: 'Round number', type: 'number' },
  { key: 'parentSampleId', label: 'Parent sample', type: 'number', optionsResource: 'samples' },
  { key: 'sizeLabel', label: 'Size label', type: 'text' },
  { key: 'quantity', label: 'Quantity', type: 'number' },
  { key: 'assignedTo', label: 'Assigned user ID', type: 'text' },
  { key: 'requestedDate', label: 'Requested date', type: 'date' },
  { key: 'dueDate', label: 'Due date', type: 'date' },
  { key: 'sentDate', label: 'Sent date', type: 'date' },
  { key: 'courier', label: 'Courier', type: 'text' },
  { key: 'trackingNo', label: 'Tracking number', type: 'text' },
  { key: 'cost', label: 'Cost', type: 'number' },
  { key: 'notes', label: 'Notes', type: 'long-text' }
];

@Component({
  selector: 'app-sampling-samples',
  imports: [FormsModule, NzButtonModule, NzCardModule, NzInputModule, NzTableModule, SamplingListControlsComponent, SampleImagesComponent],
  templateUrl: './sampling-samples.component.html',
  styleUrl: './sampling-samples.component.css'
})
export class SamplingSamplesComponent implements OnInit, OnDestroy {
  private readonly sampling = inject(SamplingService);
  private readonly messages = inject(UiNotificationService);
  readonly isAdmin = input(false);
  protected readonly fields = SAMPLE_FIELDS;
  protected readonly list = new SamplingList('samples', this.sampling, this.messages);
  protected readonly stages = signal<SamplingRecord[]>([]);
  protected readonly references = signal<Record<string, SamplingRecord[]>>({});
  protected readonly selectedId = signal<number | null>(null);
  protected readonly busy = signal(false);
  protected readonly history = signal<SamplingRecord[]>([]);
  protected readonly decisions = signal<SamplingRecord[]>([]);
  protected readonly detailsId = signal<number | null>(null);
  protected stageId: number | null = null;
  protected decision = 'APPROVED';
  protected decidedOn = new Date().toISOString().slice(0, 10);
  protected buyerContactId: number | null = null;
  protected comments = '';
  protected historySearch = '';
  protected decisionSearch = '';
  protected values: Record<string, string | number | boolean | null> = {};

  async ngOnInit(): Promise<void> {
    await this.load();
  }

  ngOnDestroy(): void {
    this.list.destroy();
  }

  protected async load(): Promise<void> {
    this.busy.set(true);
    try {
      const [, samples, stages, styles, colors, buyerContacts] = await Promise.all([
        this.list.load(),
        this.sampling.getSamples(),
        this.sampling.getStages(),
        this.sampling.getMasterRecordsByPath('Styles'),
        this.sampling.getMasterRecordsByPath('Colors'),
        this.sampling.getMasterRecordsByPath('BuyerContacts')
      ]);
      this.stages.set(stages);
      this.references.set({ Styles: styles, Colors: colors, samples, BuyerContacts: buyerContacts });
    } catch (error) {
      this.showError(error);
    } finally {
      this.busy.set(false);
    }
  }

  protected edit(sample: SamplingRecord): void {
    const values: Record<string, string | number | boolean | null> = {};
    for (const field of this.fields) {
      const value = this.property(sample, field.key);
      values[field.key] = field.type === 'date' && typeof value === 'string'
        ? value.slice(0, 10)
        : typeof value === 'string' || typeof value === 'number' ? value : null;
    }
    const id = this.property(sample, 'id');
    this.selectedId.set(typeof id === 'number' ? id : null);
    this.values = values;
  }

  protected async save(formValid: boolean | null): Promise<void> {
    if (!formValid || this.busy()) return;
    const body: Record<string, string | number | null> = {};
    for (const field of this.fields) {
      const value = this.values[field.key];
      body[field.key] = field.type === 'number'
        ? value === '' || value === null ? null : Number(value)
        : typeof value === 'string' && value.trim() ? value.trim() : field.required ? '' : null;
    }
    this.busy.set(true);
    try {
      const id = this.selectedId();
      if (id === null) await this.sampling.createSample(body);
      else await this.sampling.updateSample(id, body);
      this.messages.success(id === null ? 'Sample created.' : 'Sample updated.');
      this.clearForm();
      await this.load();
    } catch (error) {
      this.showError(error);
    } finally {
      this.busy.set(false);
    }
  }

  protected async archive(sample: SamplingRecord): Promise<void> {
    const id = this.property(sample, 'id');
    if (!this.isAdmin() || typeof id !== 'number' || this.busy()) return;
    this.busy.set(true);
    try {
      await this.sampling.archiveSample(id);
      this.messages.success('Sample archived.');
      await this.load();
    } catch (error) {
      this.showError(error);
    } finally {
      this.busy.set(false);
    }
  }

  protected async openDetails(sample: SamplingRecord): Promise<void> {
    const id = this.property(sample, 'id');
    if (typeof id !== 'number') return;
    this.detailsId.set(id);
    this.history.set([]);
    this.decisions.set([]);
    this.historySearch = '';
    this.decisionSearch = '';
    this.busy.set(true);
    try {
      const [history, decisions] = await Promise.all([
        this.sampling.getSampleHistory(id),
        this.sampling.getSampleDecisions(id)
      ]);
      this.history.set(history);
      this.decisions.set(decisions);
    } catch (error) {
      this.showError(error);
    } finally {
      this.busy.set(false);
    }
  }

  protected async changeStage(): Promise<void> {
    const id = this.detailsId();
    if (!this.isAdmin() || id === null || !this.stageId || this.busy()) return;
    this.busy.set(true);
    try {
      await this.sampling.changeSampleStage(id, this.stageId);
      this.messages.success('Sample stage updated.');
      await this.openDetailsForId(id);
      await this.load();
    } catch (error) {
      this.showError(error);
    } finally {
      this.busy.set(false);
    }
  }

  protected async addDecision(formValid: boolean | null): Promise<void> {
    const id = this.detailsId();
    if (id === null || !formValid || this.busy()) return;
    this.busy.set(true);
    try {
      await this.sampling.createSampleDecision(id, {
        decision: this.decision,
        decidedOn: this.decidedOn,
        buyerContactId: this.buyerContactId,
        comments: this.comments.trim() || null
      });
      this.messages.success('Buyer decision recorded.');
      this.comments = '';
      await this.openDetailsForId(id);
      await this.load();
    } catch (error) {
      this.showError(error);
    } finally {
      this.busy.set(false);
    }
  }

  protected startCreate(): void {
    this.clearForm();
  }

  protected displayValue(record: SamplingRecord, key: string): string {
    const value = this.property(record, key);
    return value === null || value === undefined ? '—' : String(value);
  }

  protected relatedName(record: SamplingRecord, nameKey: string, idKey: string, records: SamplingRecord[], labelKey: string): string {
    const name = this.property(record, nameKey);
    if (name !== null && name !== undefined && String(name).trim()) return String(name);
    const id = this.property(record, idKey);
    const related = records.find(item => String(this.recordId(item)) === String(id));
    return related ? this.displayValue(related, labelKey) : '—';
  }

  protected filterDetails(records: SamplingRecord[], search: string): SamplingRecord[] {
    const term = search.trim().toLowerCase();
    return term ? records.filter(record => [
      ...Object.values(record),
      this.relatedName(record, 'sampleName', 'sampleId', this.references()['samples'] ?? [], 'sampleNo'),
      this.relatedName(record, 'stageName', 'stageId', this.stages(), 'name'),
      this.relatedName(record, 'buyerContactName', 'buyerContactId', this.references()['BuyerContacts'] ?? [], 'name')
    ].some(value =>
      value !== null && value !== undefined && String(value).toLowerCase().includes(term)
    )) : records;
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
    const label = ['name', 'styleNo', 'sampleNo', 'code']
      .map(key => this.property(record, key))
      .find(value => value !== null && value !== undefined && String(value).trim() !== '');
    const code = this.property(record, 'code');
    const text = [label, code].filter((value, index, all) =>
      value !== undefined && all.indexOf(value) === index
    ).map(String).join(' · ');
    return id === null ? text : `${text || 'Record'} (#${id})`;
  }

  private async openDetailsForId(id: number): Promise<void> {
    const [history, decisions] = await Promise.all([
      this.sampling.getSampleHistory(id),
      this.sampling.getSampleDecisions(id)
    ]);
    this.history.set(history);
    this.decisions.set(decisions);
  }

  private property(record: SamplingRecord, key: string): unknown {
    const name = Object.keys(record).find(property => property.toLowerCase() === key.toLowerCase());
    return name ? record[name] : undefined;
  }

  private clearForm(): void {
    this.selectedId.set(null);
    this.values = Object.fromEntries(this.fields.map(field => [field.key, null]));
  }

  private showError(error: unknown): void {
    this.messages.error(error instanceof Error ? error.message : 'Sampling request failed.');
  }
}
