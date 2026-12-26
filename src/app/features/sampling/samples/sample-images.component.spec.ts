import { TestBed } from '@angular/core/testing';
import { vi } from 'vitest';
import { SamplingService } from '../../../services/sampling.service';
import { UiNotificationService } from '../../../services/ui-notification.service';
import { SampleImagesComponent } from './sample-images.component';

describe('Sample images', () => {
  it('uploads the selected file and reloads the image list', async () => {
    const sampling = {
      getSampleImages: vi.fn().mockResolvedValue([]),
      uploadSampleImage: vi.fn().mockResolvedValue({ id: 1 })
    };
    TestBed.configureTestingModule({
      imports: [SampleImagesComponent],
      providers: [
        { provide: SamplingService, useValue: sampling },
        { provide: UiNotificationService, useValue: { error: vi.fn(), success: vi.fn() } }
      ]
    });
    const fixture = TestBed.createComponent(SampleImagesComponent);
    fixture.componentRef.setInput('sampleId', 12);
    fixture.detectChanges();
    await vi.waitFor(() => expect(sampling.getSampleImages).toHaveBeenCalledWith(12));
    await fixture.whenStable();
    fixture.detectChanges();
    const input: HTMLInputElement = fixture.nativeElement.querySelector('input[type=file]');
    const file = new File(['image'], 'sample.png', { type: 'image/png' });
    Object.defineProperty(input, 'files', { value: [file], configurable: true });
    input.dispatchEvent(new Event('change'));
    await vi.waitFor(() => expect(sampling.uploadSampleImage).toHaveBeenCalledWith(12, file));
    await vi.waitFor(() => expect(sampling.getSampleImages).toHaveBeenCalledTimes(2));
  });
});
