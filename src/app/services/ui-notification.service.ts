import { Injectable, inject } from '@angular/core';
import { NzNotificationService } from 'ng-zorro-antd/notification';

@Injectable({ providedIn: 'root' })
export class UiNotificationService {
  private readonly notifications = inject(NzNotificationService);

  success(message: string): void {
    this.notifications.success('Success', message, {
      nzPlacement: 'topRight', nzDuration: 4500, nzAnimate: false, nzPauseOnHover: false
    });
  }

  error(message: string): void {
    this.notifications.error('Error', message, {
      nzPlacement: 'topRight', nzDuration: 8000, nzAnimate: false, nzPauseOnHover: false
    });
  }
}
