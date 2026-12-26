import { Component, OnChanges, OnDestroy, inject, input, signal } from '@angular/core';
import { NzButtonModule } from 'ng-zorro-antd/button';
import { NzUploadFile, NzUploadModule } from 'ng-zorro-antd/upload';
import { SamplingService } from '../../../services/sampling.service';
import { UiNotificationService } from '../../../services/ui-notification.service';

interface SampleImage {
  id: number;
  url: string;
  uploadedAt: string;
}

@Component({
  selector: 'app-sample-images',
  imports: [NzButtonModule, NzUploadModule],
  template: `
    <section>
      <h4>Sample images</h4>
      <p class="muted">JPEG or PNG, up to 10 MiB. Images cannot be changed after approval or archival.</p>
      <nz-upload nzAccept=".jpg,.jpeg,.png,image/jpeg,image/png" [nzShowUploadList]="false"
        [nzDisabled]="busy()" [nzBeforeUpload]="beforeUpload">
        <button nz-button type="button" [disabled]="busy()">Upload image</button>
      </nz-upload>
      @if (busy()) { <p class="muted">Loading images...</p> }
      @if (loadFailed()) {
        <p role="alert">Images could not be loaded.</p>
        <button nz-button type="button" [disabled]="busy()" (click)="load()">Retry</button>
      } @else if (!busy() && images().length === 0) { <p class="muted">No images uploaded.</p> }
      <div class="images">
        @for (image of images(); track image.id) {
          <div class="image">
            <a [href]="image.url" target="_blank" rel="noopener">
              <img [src]="image.url" alt="Sample image">
            </a>
            <span>Uploaded {{ image.uploadedAt }}</span>
            @if (isAdmin()) {
              <button nz-button type="button" [disabled]="busy()" (click)="remove(image)">Delete</button>
            }
          </div>
        }
      </div>
    </section>
  `,
  styles: [`
    section { margin: 20px 0; }
    .images { display: flex; flex-wrap: wrap; gap: 16px; margin-top: 12px; }
    .image { display: grid; gap: 6px; max-width: 180px; }
    img { display: block; width: 180px; height: 140px; object-fit: contain; background: #f7f6f8; }
  `]
})
export class SampleImagesComponent implements OnChanges, OnDestroy {
  private readonly sampling = inject(SamplingService);
  private readonly messages = inject(UiNotificationService);
  readonly sampleId = input.required<number>();
  readonly isAdmin = input(false);
  protected readonly images = signal<SampleImage[]>([]);
  protected readonly busy = signal(false);
  protected readonly loadFailed = signal(false);
  private version = 0;

  ngOnChanges(): void {
    void this.load();
  }

  ngOnDestroy(): void {
    this.version++;
    this.clearImages();
  }

  protected readonly beforeUpload = (upload: NzUploadFile): boolean => {
    const file = upload instanceof File ? upload : upload.originFileObj;
    if (!file) {
      this.messages.error('Unable to read the selected file.');
    } else if (file.size > 10 * 1024 * 1024) {
      this.messages.error('Images must be at most 10 MiB.');
    } else if (file.type && !['image/jpeg', 'image/png'].includes(file.type)) {
      this.messages.error('Choose a JPEG or PNG image.');
    } else {
      void this.upload(file);
    }
    return false;
  };

  protected async remove(image: SampleImage): Promise<void> {
    if (!this.isAdmin() || this.busy()) return;
    const id = this.sampleId();
    const version = this.version;
    this.busy.set(true);
    try {
      await this.sampling.deleteSampleImage(id, image.id);
      this.messages.success('Image deleted.');
      if (version === this.version && id === this.sampleId()) await this.load();
    } catch (error) {
      this.showError(error);
    } finally {
      if (version === this.version) this.busy.set(false);
    }
  }

  private async upload(file: File): Promise<void> {
    if (this.busy()) return;
    const id = this.sampleId();
    const version = this.version;
    this.busy.set(true);
    try {
      await this.sampling.uploadSampleImage(id, file);
      this.messages.success('Image uploaded.');
      if (version === this.version && id === this.sampleId()) await this.load();
    } catch (error) {
      this.showError(error);
    } finally {
      if (version === this.version) this.busy.set(false);
    }
  }

  protected async load(): Promise<void> {
    const version = ++this.version;
    const sampleId = this.sampleId();
    this.clearImages();
    this.busy.set(true);
    this.loadFailed.set(false);
    try {
      const metadata = await this.sampling.getSampleImages(sampleId);
      const files = await Promise.all(metadata.map(async record => {
        const id = record['id'];
        if (typeof id !== 'number') throw new Error('The Sampling Service returned invalid image metadata.');
        return {
          id,
          blob: await this.sampling.getSampleImage(sampleId, id),
          uploadedAt: typeof record['uploadedAt'] === 'string' ? record['uploadedAt'] : 'date unavailable'
        };
      }));
      if (version !== this.version) return;
      this.images.set(files.map(file => ({
        id: file.id,
        url: URL.createObjectURL(file.blob),
        uploadedAt: file.uploadedAt
      })));
    } catch (error) {
      if (version === this.version) {
        this.loadFailed.set(true);
        this.showError(error);
      }
    } finally {
      if (version === this.version) this.busy.set(false);
    }
  }

  private clearImages(): void {
    for (const image of this.images()) URL.revokeObjectURL(image.url);
    this.images.set([]);
  }

  private showError(error: unknown): void {
    this.messages.error(error instanceof Error ? error.message : 'Sample image request failed.');
  }
}
