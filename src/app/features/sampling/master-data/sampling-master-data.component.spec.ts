import { TestBed } from '@angular/core/testing';
import { vi } from 'vitest';
import { SamplingService } from '../../../services/sampling.service';
import { UiNotificationService } from '../../../services/ui-notification.service';
import { SamplingMasterDataComponent } from './sampling-master-data.component';

describe('Sampling master data', () => {
  it('displays related names instead of IDs in the table', async () => {
    TestBed.configureTestingModule({
      imports: [SamplingMasterDataComponent],
      providers: [
        { provide: SamplingService, useValue: {
          getPage: vi.fn().mockResolvedValue([{ id: 401, code: 'BUY', name: 'Buyer', countryId: 501, countryName: 'Country name' }]),
          getMasterRecordsByPath: vi.fn().mockResolvedValue([{ Id: 501, Name: 'Country name' }])
        } },
        { provide: UiNotificationService, useValue: { error: vi.fn(), success: vi.fn() } }
      ]
    });
    const fixture = TestBed.createComponent(SamplingMasterDataComponent);
    fixture.detectChanges();
    await vi.waitFor(() => {
      fixture.detectChanges();
      expect(fixture.nativeElement.querySelector('tbody')?.textContent).toContain('Country name');
    });
    const table: HTMLTableElement = fixture.nativeElement.querySelector('table');
    expect(table.textContent).not.toContain('401');
    expect(table.textContent).not.toContain('501');
    expect(table.textContent).toContain('Buyer');
  });

  it('keeps reference options available when the current table page is empty', async () => {
    TestBed.configureTestingModule({
      imports: [SamplingMasterDataComponent],
      providers: [
        { provide: SamplingService, useValue: {
          getPage: vi.fn().mockResolvedValue([]),
          getMasterRecordsByPath: vi.fn().mockResolvedValue([{ Id: 501, Name: 'Country name' }])
        } },
        { provide: UiNotificationService, useValue: { error: vi.fn(), success: vi.fn() } }
      ]
    });
    const fixture = TestBed.createComponent(SamplingMasterDataComponent);
    fixture.detectChanges();
    await vi.waitFor(() => {
      fixture.detectChanges();
      expect(fixture.nativeElement.querySelector('#master-countryId').textContent).toContain('Country name');
    });
  });
});
