import { Component, OnDestroy, OnInit, inject, input, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { NzButtonModule } from 'ng-zorro-antd/button';
import { NzCardModule } from 'ng-zorro-antd/card';
import { NzInputModule } from 'ng-zorro-antd/input';
import { SamplingRecord, SamplingService } from '../../../services/sampling.service';
import { UiNotificationService } from '../../../services/ui-notification.service';
import { SamplingList } from '../sampling-list';
import { SamplingListControlsComponent } from '../sampling-list-controls.component';

@Component({
  selector: 'app-sampling-bulk-orders',
  imports: [FormsModule, NzButtonModule, NzCardModule, NzInputModule, SamplingListControlsComponent],
  templateUrl: './sampling-bulk-orders.component.html',
  styleUrl: './sampling-bulk-orders.component.css'
})
export class SamplingBulkOrdersComponent implements OnInit, OnDestroy {
  private readonly sampling = inject(SamplingService);
  private readonly messages = inject(UiNotificationService);
  readonly isAdmin = input(false);
  protected readonly list = new SamplingList('bulkorders', this.sampling, this.messages);
  protected readonly samples = signal<SamplingRecord[]>([]);
  protected readonly approvedSamples = signal<SamplingRecord[]>([]);
  protected readonly selectedId = signal<number | null>(null);
  protected readonly busy = signal(false);
  protected sampleId: number | null = null;
  protected priceQuoteId: number | null = null;
  protected unitPrice: number | null = null;
  protected poNumber = '';
  protected totalQty: number | null = null;
  protected deliveryDate = '';
  protected status = 'PLANNED';

  async ngOnInit(): Promise<void> {
    await this.load();
  }

  ngOnDestroy(): void {
    this.list.destroy();
  }

  protected async load(): Promise<void> {
    this.busy.set(true);
    try {
      const [, samples, stages] = await Promise.all([
        this.list.load(),
        this.sampling.getSamples(),
        this.sampling.getStages()
      ]);
      this.samples.set(samples);
      const approvedStage = stages.find(stage =>
        String(this.property(stage, 'code') ?? '').toUpperCase() === 'APPROVED'
      );
      const approvedStageId = approvedStage ? this.numberProperty(approvedStage, 'id') : null;
      this.approvedSamples.set(approvedStageId === null ? [] : samples.filter(sample =>
        this.numberProperty(sample, 'currentStageId') === approvedStageId &&
        this.property(sample, 'isArchived') !== true
      ));
    } catch (error) {
      this.showError(error);
    } finally {
      this.busy.set(false);
    }
  }

  protected edit(order: SamplingRecord): void {
    const id = this.property(order, 'id');
    if (typeof id !== 'number') return;
    this.selectedId.set(id);
    this.sampleId = this.numberProperty(order, 'approvedSampleId');
    this.priceQuoteId = this.numberProperty(order, 'priceQuoteId');
    this.unitPrice = this.numberProperty(order, 'unitPrice');
    this.poNumber = String(this.property(order, 'poNumber') ?? '');
    this.totalQty = this.numberProperty(order, 'totalQty');
    const date = this.property(order, 'deliveryDate');
    this.deliveryDate = typeof date === 'string' ? date.slice(0, 10) : '';
    this.status = String(this.property(order, 'status') ?? 'PLANNED');
  }

  protected async save(formValid: boolean | null): Promise<void> {
    if (!formValid || this.busy()) return;
    const id = this.selectedId();
    const body = {
      ...(id === null ? { sampleId: this.sampleId } : {}),
      priceQuoteId: this.priceQuoteId,
      unitPrice: this.unitPrice,
      poNumber: this.poNumber.trim() || null,
      totalQty: this.totalQty,
      deliveryDate: this.deliveryDate || null,
      ...(id === null ? {} : { status: this.status })
    };
    this.busy.set(true);
    try {
      if (id === null) await this.sampling.createBulkOrder(body);
      else await this.sampling.updateBulkOrder(id, body);
      this.messages.success(id === null ? 'Bulk order created.' : 'Bulk order updated.');
      this.clearForm();
      await this.load();
    } catch (error) {
      this.showError(error);
    } finally {
      this.busy.set(false);
    }
  }

  protected async remove(order: SamplingRecord): Promise<void> {
    const id = this.property(order, 'id');
    if (!this.isAdmin() || typeof id !== 'number' || this.busy()) return;
    this.busy.set(true);
    try {
      await this.sampling.deleteBulkOrder(id);
      this.messages.success('Bulk order deleted.');
      if (this.selectedId() === id) this.clearForm();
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

  protected displayValue(order: SamplingRecord, key: string): string {
    const value = this.property(order, key);
    return value === null || value === undefined ? '—' : String(value);
  }

  protected sampleName(order: SamplingRecord): string {
    const name = this.property(order, 'sampleName');
    if (name !== null && name !== undefined && String(name).trim()) return String(name);
    const id = this.numberProperty(order, 'approvedSampleId');
    const sample = this.samples().find(item => this.sampleIdOf(item) === id);
    return sample ? this.displayValue(sample, 'sampleNo') : '—';
  }

  protected sampleIdOf(sample: SamplingRecord): number | null {
    return this.numberProperty(sample, 'id');
  }

  protected sampleLabel(sample: SamplingRecord): string {
    const id = this.sampleIdOf(sample);
    const sampleNo = this.property(sample, 'sampleNo');
    const styleId = this.property(sample, 'styleId');
    const label = typeof sampleNo === 'string' ? sampleNo : 'Approved sample';
    return `${label}${styleId === undefined || styleId === null ? '' : ` · Style ${styleId}`}${id === null ? '' : ` (#${id})`}`;
  }

  private property(record: SamplingRecord, key: string): unknown {
    const name = Object.keys(record).find(property => property.toLowerCase() === key.toLowerCase());
    return name ? record[name] : undefined;
  }

  private numberProperty(record: SamplingRecord, key: string): number | null {
    const value = this.property(record, key);
    return typeof value === 'number' ? value : null;
  }

  private clearForm(): void {
    this.selectedId.set(null);
    this.sampleId = null;
    this.priceQuoteId = null;
    this.unitPrice = null;
    this.poNumber = '';
    this.totalQty = null;
    this.deliveryDate = '';
    this.status = 'PLANNED';
  }

  private showError(error: unknown): void {
    this.messages.error(error instanceof Error ? error.message : 'Sampling request failed.');
  }
}
