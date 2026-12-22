import { Component, DestroyRef, effect, inject, input, output, signal } from '@angular/core';
import { FormsModule, NgForm } from '@angular/forms';
import { NzButtonModule } from 'ng-zorro-antd/button';
import { NzCardModule } from 'ng-zorro-antd/card';
import { NzFormModule } from 'ng-zorro-antd/form';
import { NzIconModule } from 'ng-zorro-antd/icon';
import { NzInputModule } from 'ng-zorro-antd/input';
import { UiNotificationService } from '../../services/ui-notification.service';
import { AuthService } from '../../services/auth.service';
import { UserManagementService } from '../../services/user-management.service';

@Component({
  selector: 'app-register-user',
  imports: [FormsModule, NzButtonModule, NzCardModule, NzFormModule, NzIconModule, NzInputModule],
  templateUrl: './register-user.component.html',
  styleUrl: './register-user.component.css'
})
export class RegisterUserComponent {
  private readonly userManagement = inject(UserManagementService);
  private readonly auth = inject(AuthService);
  private readonly messages = inject(UiNotificationService);
  private readonly destroyRef = inject(DestroyRef);
  readonly active = input(false);
  readonly registered = output<void>();
  protected readonly busy = signal(false);
  protected email = '';
  protected fullName = '';
  protected password = '';

  constructor() {
    effect(() => {
      if (!this.active()) this.password = '';
    });
  }

  protected async register(form: NgForm): Promise<void> {
    if (this.busy()) return;
    if (form.invalid || !this.fullName.trim() || !this.email.trim()) {
      this.messages.error('Enter a full name, valid email, and password.');
      return;
    }
    this.busy.set(true);
    const session = this.auth.session();
    try {
      await this.userManagement.registerUser(this.email.trim(), this.fullName.trim(), this.password);
      if (this.destroyRef.destroyed || this.auth.session() !== session) return;
      form.resetForm();
      this.messages.success('User registered.');
      this.registered.emit();
    } catch (error) {
      if (!this.destroyRef.destroyed && session && this.auth.session() === session) {
        this.messages.error(error instanceof Error ? error.message : 'Something went wrong. Please try again.');
      }
    } finally {
      this.password = '';
      this.busy.set(false);
    }
  }
}
