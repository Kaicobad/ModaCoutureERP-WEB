import { Component, OnDestroy, OnInit, inject } from '@angular/core';
import { NzButtonModule } from 'ng-zorro-antd/button';
import { NzCardModule } from 'ng-zorro-antd/card';
import { SamplingRecord, SamplingService } from '../../../services/sampling.service';
import { UiNotificationService } from '../../../services/ui-notification.service';
import { SamplingList } from '../sampling-list';
import { SamplingListControlsComponent } from '../sampling-list-controls.component';

@Component({
  selector: 'app-sampling-tracker',
  imports: [NzButtonModule, NzCardModule, SamplingListControlsComponent],
  templateUrl: './sampling-tracker.component.html',
  styleUrl: './sampling-tracker.component.css'
})
export class SamplingTrackerComponent implements OnInit, OnDestroy {
  private readonly sampling = inject(SamplingService);
  private readonly messages = inject(UiNotificationService);
  protected readonly list = new SamplingList('tracker', this.sampling, this.messages);

  async ngOnInit(): Promise<void> {
    await this.list.load();
  }

  ngOnDestroy(): void {
    this.list.destroy();
  }

  protected value(record: SamplingRecord, key: string): string {
    const property = Object.keys(record).find(item => item.toLowerCase() === key.toLowerCase());
    const result = property ? record[property] : null;
    return result === null || result === undefined ? '—' : String(result);
  }
}
