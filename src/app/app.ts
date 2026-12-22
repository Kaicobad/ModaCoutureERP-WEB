import { Component, OnInit, effect, inject, signal, untracked } from '@angular/core';
import { AuthService } from './services/auth.service';
import { UserManagementService } from './services/user-management.service';
import { LayoutComponent } from './layout/layout.component';
import { LoginComponent } from './features/login/login.component';
import { UserManagementComponent } from './features/user-management/user-management.component';
import type { UserManagementView } from './features/user-management/user-management.component';
import { SidebarComponent } from './layout/sidebar/sidebar.component';
import type { AppView } from './layout/sidebar/sidebar.component';
import { SamplingMasterDataComponent } from './features/sampling/master-data/sampling-master-data.component';
import { SamplingSamplesComponent } from './features/sampling/samples/sampling-samples.component';
import { SamplingBulkOrdersComponent } from './features/sampling/bulk-orders/sampling-bulk-orders.component';
import { SamplingTrackerComponent } from './features/sampling/tracker/sampling-tracker.component';
import { NzButtonModule } from 'ng-zorro-antd/button';
import { NzIconModule } from 'ng-zorro-antd/icon';
import { UiNotificationService } from './services/ui-notification.service';

@Component({
  selector: 'app-root',
  imports: [
    LayoutComponent, LoginComponent, UserManagementComponent, SidebarComponent,
    SamplingMasterDataComponent, SamplingSamplesComponent, SamplingBulkOrdersComponent, SamplingTrackerComponent,
    NzButtonModule, NzIconModule
  ],
  templateUrl: './app.html',
  styleUrl: './app.css'
})
export class App implements OnInit {
  protected readonly auth = inject(AuthService);
  private readonly userManagement = inject(UserManagementService);
  private readonly messages = inject(UiNotificationService);
  protected readonly displayName = signal('');
  protected readonly loadingRoles = signal(false);
  protected readonly accessChecked = signal(false);
  protected readonly isAdmin = signal(false);
  protected readonly canUseSampling = signal(false);
  protected readonly selectedView = signal<AppView>('users');
  private accessCheckVersion = 0;

  constructor() {
    effect(() => {
      const session = this.auth.session();
      untracked(() => {
        if (session) void this.checkAccess();
        else {
          this.accessCheckVersion++;
          this.isAdmin.set(false);
          this.canUseSampling.set(false);
          this.accessChecked.set(false);
          this.loadingRoles.set(false);
          this.selectedView.set('users');
          this.displayName.set('');
        }
      });
    });
    effect(() => {
      const error = this.auth.sessionError();
      if (error) untracked(() => this.messages.error(error));
    });
  }

  async ngOnInit(): Promise<void> {
    try {
      this.auth.restore();
    } catch (error) {
      this.messages.error(this.message(error));
    }
  }

  protected async logout(): Promise<void> {
    this.accessCheckVersion++;
    try {
      await this.auth.logout();
    } catch (error) {
      this.messages.error(this.message(error));
    }
  }

  protected async accessChanged(): Promise<void> {
    this.accessCheckVersion++;
    this.isAdmin.set(false);
    this.accessChecked.set(false);
    this.loadingRoles.set(true);
    try {
      await this.auth.refresh();
      await this.checkAccess();
    } catch (error) {
      if (this.auth.session()) this.messages.error(this.message(error));
    } finally {
      this.loadingRoles.set(false);
    }
  }

  protected async checkAccess(): Promise<void> {
    const version = ++this.accessCheckVersion;
    this.displayName.set('');
    this.isAdmin.set(false);
    this.accessChecked.set(false);
    this.loadingRoles.set(true);
    try {
      const session = this.auth.requireSession();
      const result = await this.userManagement.getUserRoles(session.userId);
      if (this.auth.session() !== session || version !== this.accessCheckVersion) return;
      const roles = result.roles.map(role => role.toUpperCase());
      const isAdmin = roles.some(role => ['ADMIN', 'SUPER ADMIN'].includes(role));
      const canUseSampling = isAdmin || roles.includes('EXECUTIVES');
      this.isAdmin.set(isAdmin);
      this.canUseSampling.set(canUseSampling);
      if (!isAdmin && canUseSampling) this.selectedView.set('sampling-samples');
      this.accessChecked.set(true);
    } catch (error) {
      if (version === this.accessCheckVersion && this.auth.session()) this.messages.error(this.message(error));
    } finally {
      if (version === this.accessCheckVersion) this.loadingRoles.set(false);
    }
  }

  private message(error: unknown): string {
    return error instanceof Error ? error.message : 'Something went wrong. Please try again.';
  }

  protected userManagementView(): UserManagementView {
    const view = this.selectedView();
    return view === 'users' || view === 'roles' || view === 'register' ? view : 'users';
  }
}
