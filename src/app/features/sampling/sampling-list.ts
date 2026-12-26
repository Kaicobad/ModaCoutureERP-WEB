import { signal } from '@angular/core';
import { SamplingRecord, SamplingService } from '../../services/sampling.service';
import { UiNotificationService } from '../../services/ui-notification.service';

export class SamplingList {
  readonly records = signal<SamplingRecord[]>([]);
  readonly busy = signal(false);
  readonly failed = signal(false);
  readonly page = signal(1);
  readonly hasNext = signal(false);
  readonly activeSearch = signal('');
  search = '';
  private readonly pageSize = 25;
  private version = 0;
  private path: string;

  constructor(
    path: string,
    private readonly sampling: SamplingService,
    private readonly messages: UiNotificationService
  ) {
    this.path = path;
  }

  setPath(path: string): void {
    this.version++;
    this.path = path;
    this.search = '';
    this.activeSearch.set('');
    this.page.set(1);
    this.records.set([]);
    this.hasNext.set(false);
    this.failed.set(false);
  }

  async load(page = this.page()): Promise<void> {
    const version = ++this.version;
    const path = this.path;
    const search = this.search.trim();
    this.busy.set(true);
    this.failed.set(false);
    try {
      let records = await this.sampling.getPage(path, page, this.pageSize, search);
      if (version !== this.version) return;
      while (records.length === 0 && page > 1) {
        records = await this.sampling.getPage(path, --page, this.pageSize, search);
        if (version !== this.version) return;
      }
      const next = records.length === this.pageSize
        ? await this.sampling.getPage(path, page + 1, this.pageSize, search)
        : [];
      if (version !== this.version) return;
      this.records.set(records);
      this.page.set(page);
      this.hasNext.set(next.length > 0);
      this.activeSearch.set(search);
    } catch (error) {
      if (version === this.version) {
        this.failed.set(true);
        this.messages.error(error instanceof Error ? error.message : 'Sampling request failed.');
      }
    } finally {
      if (version === this.version) this.busy.set(false);
    }
  }

  destroy(): void {
    this.version++;
  }
}
