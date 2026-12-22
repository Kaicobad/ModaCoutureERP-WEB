import { Component, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { NzButtonModule } from 'ng-zorro-antd/button';
import { NzCardModule } from 'ng-zorro-antd/card';
import { NzFormModule } from 'ng-zorro-antd/form';
import { NzIconModule } from 'ng-zorro-antd/icon';
import { NzInputModule } from 'ng-zorro-antd/input';
import { UiNotificationService } from '../../services/ui-notification.service';
import { AuthService } from '../../services/auth.service';

@Component({
  selector: 'app-login',
  imports: [FormsModule, NzButtonModule, NzCardModule, NzFormModule, NzIconModule, NzInputModule],
  templateUrl: './login.component.html',
  styleUrl: './login.component.css'
})
export class LoginComponent {
  private readonly auth = inject(AuthService);
  private readonly messages = inject(UiNotificationService);
  protected readonly busy = signal(false);
  protected email = '';
  protected password = '';

  protected async login(): Promise<void> {
    if (this.busy()) return;
    this.busy.set(true);
    try {
      await this.auth.login(this.email.trim(), this.password);
    } catch (error) {
      this.messages.error(error instanceof Error ? error.message : 'Something went wrong. Please try again.');
    } finally {
      this.password = '';
      this.busy.set(false);
    }
  }
}
