import { TestBed } from '@angular/core/testing';
import { vi } from 'vitest';
import { SamplingService } from '../../../services/sampling.service';
import { UiNotificationService } from '../../../services/ui-notification.service';
import { SamplingSamplesComponent } from './sampling-samples.component';

describe('Sampling samples', () => {
  it('keeps style options available when there are no samples', async () => {
    TestBed.configureTestingModule({
      imports: [SamplingSamplesComponent],
      providers: [
        { provide: SamplingService, useValue: {
          getPage: vi.fn().mockResolvedValue([]),
          getSamples: vi.fn().mockResolvedValue([]),
          getStages: vi.fn().mockResolvedValue([]),
          getMasterRecordsByPath: vi.fn().mockImplementation((path: string) =>
            Promise.resolve(path === 'Styles' ? [{ Id: 5, StyleNo: 'STYLE-001' }] : []))
        } },
        { provide: UiNotificationService, useValue: { error: vi.fn(), success: vi.fn() } }
      ]
    });
    const fixture = TestBed.createComponent(SamplingSamplesComponent);
    fixture.detectChanges();
    await vi.waitFor(() => {
      fixture.detectChanges();
      expect(fixture.nativeElement.querySelector('#sample-styleId').textContent).toContain('STYLE-001');
    });
  });

  it('shows related names and formatted history without ID columns or raw JSON', async () => {
    const sample = { Id: 41, SampleNo: 'SMP-001', StyleId: 42, StyleName: 'STYLE-001', CurrentStageId: 43, StageName: 'Requested' };
    TestBed.configureTestingModule({
      imports: [SamplingSamplesComponent],
      providers: [
        { provide: SamplingService, useValue: {
          getPage: vi.fn().mockResolvedValue([sample]),
          getSamples: vi.fn().mockResolvedValue([sample]),
          getStages: vi.fn().mockResolvedValue([{ Id: 43, Name: 'Requested' }]),
          getMasterRecordsByPath: vi.fn().mockResolvedValue([]),
          getSampleHistory: vi.fn().mockResolvedValue([{ Id: 51, SampleId: 41, SampleName: 'SMP-001', StageId: 43, StageName: 'Requested', Note: 'Started' }]),
          getSampleDecisions: vi.fn().mockResolvedValue([{ Id: 52, SampleId: 41, SampleName: 'SMP-001', Decision: 'REVISE', Comments: 'Change color' }]),
          getSampleImages: vi.fn().mockResolvedValue([])
        } },
        { provide: UiNotificationService, useValue: { error: vi.fn(), success: vi.fn() } }
      ]
    });
    const fixture = TestBed.createComponent(SamplingSamplesComponent);
    fixture.detectChanges();
    await vi.waitFor(() => {
      fixture.detectChanges();
      expect(fixture.nativeElement.textContent).toContain('STYLE-001');
    });
    const buttons = Array.from(fixture.nativeElement.querySelectorAll('button')) as HTMLButtonElement[];
    buttons.find(button => button.textContent?.includes('History / decisions / images'))!.click();
    await vi.waitFor(() => {
      fixture.detectChanges();
      expect(fixture.nativeElement.textContent).toContain('Change color');
    });
    const headers = Array.from(fixture.nativeElement.querySelectorAll('th')) as HTMLElement[];
    expect(headers.map(header => header.textContent?.trim())).not.toContain('Sample ID');
    expect(fixture.nativeElement.textContent).toContain('Requested');
    expect(fixture.nativeElement.textContent).toContain('SMP-001');
    expect(fixture.nativeElement.textContent).not.toContain('"SampleId"');
  });
});
