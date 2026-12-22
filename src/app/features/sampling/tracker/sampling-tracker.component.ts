import { Component, OnInit, inject, signal } from '@angular/core';
import { NzButtonModule } from 'ng-zorro-antd/button';
import { NzCardModule } from 'ng-zorro-antd/card';
import { SamplingRecord, SamplingService } from '../../../services/sampling.service';
import { UiNotificationService } from '../../../services/ui-notification.service';

@Component({
  selector: 'app-sampling-tracker',
  imports: [NzButtonModule, NzCardModule],
  templateUrl: './sampling-tracker.component.html',
  styleUrl: './sampling-tracker.component.css'
})
export class SamplingTrackerComponent implements OnInit {
  private readonly sampling = inject(SamplingService);
  private readonly messages = inject(UiNotificationService);
  protected readonly records = signal<SamplingRecord[]>([]);
  protected readonly busy = signal(false);

  async ngOnInit(): Promise<void> {
    await this.load();
  }

  protected async load(): Promise<void> {
    this.busy.set(true);
    try {
      this.records.set(await this.sampling.getTracker());
    } catch (error) {
      this.messages.error(error instanceof Error ? error.message : 'Sampling request failed.');
    } finally {
      this.busy.set(false);
    }
  }

  protected value(record: SamplingRecord, key: string): string {
    const property = Object.keys(record).find(item => item.toLowerCase() === key.toLowerCase());
    const result = property ? record[property] : null;
    return result === null || result === undefined ? '—' : String(result);
  }
}
