import { Component, OnDestroy, OnInit, inject, input, output, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { NzButtonModule } from 'ng-zorro-antd/button';
import { NzCardModule } from 'ng-zorro-antd/card';
import { NzIconModule } from 'ng-zorro-antd/icon';
import { NzInputModule } from 'ng-zorro-antd/input';
import { NzTagModule } from 'ng-zorro-antd/tag';
import { UiNotificationService } from '../../services/ui-notification.service';
import { AuthService } from '../../services/auth.service';
import { Role, User, UserManagementService, UserPage } from '../../services/user-management.service';
import { RegisterUserComponent } from '../register-user/register-user.component';

export type UserManagementView = 'users' | 'roles' | 'register';

@Component({
  selector: 'app-user-management',
  imports: [FormsModule, NzButtonModule, NzCardModule, NzIconModule, NzInputModule, NzTagModule, RegisterUserComponent],
  templateUrl: './user-management.component.html',
  styleUrl: './user-management.component.css'
})
export class UserManagementComponent implements OnInit, OnDestroy {
  private readonly auth = inject(AuthService);
  private readonly userManagement = inject(UserManagementService);
  private readonly messages = inject(UiNotificationService);
  readonly view = input.required<UserManagementView>();
  readonly accessChanged = output<void>();
  readonly displayNameChange = output<string>();
  protected readonly busy = signal(false);
  protected readonly users = signal<User[]>([]);
  protected readonly roles = signal<Role[]>([]);
  protected readonly selectedUser = signal<User | null>(null);
  protected readonly pageNumber = signal(1);
  protected readonly totalCount = signal(0);
  protected readonly totalPages = signal(0);
  protected readonly pageSize = 25;
  protected searchTerm = '';
  protected newRole = '';
  private userRequestVersion = 0;
  private searchTimeout: ReturnType<typeof setTimeout> | undefined;

  async ngOnInit(): Promise<void> {
    await this.loadAdminData();
  }

  ngOnDestroy(): void {
    clearTimeout(this.searchTimeout);
    this.userRequestVersion++;
  }

  protected async loadAdminData(): Promise<void> {
    clearTimeout(this.searchTimeout);
    const requestVersion = ++this.userRequestVersion;
    const requestedPage = this.pageNumber();
    const search = this.searchTerm.trim();
    this.busy.set(true);
    try {
      const session = this.auth.requireSession();
      const [page, roles] = await Promise.all([
        this.getValidUserPage(requestedPage, search, session),
        this.userManagement.getRoles()
      ]);
      if (this.auth.session() !== session || requestVersion !== this.userRequestVersion) return;
      this.applyUserPage(page);
      this.roles.set(roles);
      const currentUser = page.items.find(user => user.id === session.userId);
      if (currentUser) this.displayNameChange.emit(currentUser.fullName.trim());
    } catch (error) {
      if (requestVersion === this.userRequestVersion) this.showError(error);
    } finally {
      if (requestVersion === this.userRequestVersion) this.busy.set(false);
    }
  }

  protected onSearchChange(search: string): void {
    this.searchTerm = search;
    clearTimeout(this.searchTimeout);
    this.searchTimeout = setTimeout(() => {
      void this.loadUsersPage(1);
    }, 300);
  }

  protected changePage(pageNumber: number): void {
    if (pageNumber < 1 || pageNumber > this.totalPages()) return;
    void this.loadUsersPage(pageNumber);
  }

  protected firstUserNumber(): number {
    return this.totalCount() === 0 ? 0 : (this.pageNumber() - 1) * this.pageSize + 1;
  }

  protected lastUserNumber(): number {
    return Math.min(this.pageNumber() * this.pageSize, this.totalCount());
  }

  protected selectUser(user: User): void {
    this.selectedUser.set(user);
  }

  protected hasRole(name: string): boolean {
    return (this.selectedUser()?.roles ?? []).some(role => role.toUpperCase() === name.toUpperCase());
  }

  protected async createRole(): Promise<void> {
    const name = this.newRole.trim();
    if (!name || this.busy()) return;
    this.busy.set(true);
    try {
      await this.userManagement.createRole(name);
      this.newRole = '';
      this.messages.success('Role created.');
      await this.loadAdminData();
    } catch (error) {
      this.showError(error);
    } finally {
      this.busy.set(false);
    }
  }

  protected async changeRole(name: string, assign: boolean): Promise<void> {
    const user = this.selectedUser();
    if (!user || this.busy()) return;
    this.busy.set(true);
    try {
      await this.userManagement.changeRole(user.id, name, assign);
      this.messages.success(assign ? 'Role assigned.' : 'Role removed.');
      if (user.id === this.auth.session()?.userId) {
        this.accessChanged.emit();
      } else {
        await this.loadAdminData();
      }
    } catch (error) {
      this.showError(error);
    } finally {
      this.busy.set(false);
    }
  }

  private async loadUsersPage(pageNumber: number): Promise<void> {
    const requestVersion = ++this.userRequestVersion;
    const search = this.searchTerm.trim();
    this.busy.set(true);
    try {
      const session = this.auth.requireSession();
      const page = await this.getValidUserPage(pageNumber, search, session);
      if (this.auth.session() !== session || requestVersion !== this.userRequestVersion) return;
      this.applyUserPage(page);
      const currentUser = page.items.find(user => user.id === session.userId);
      if (currentUser) this.displayNameChange.emit(currentUser.fullName.trim());
    } catch (error) {
      if (requestVersion === this.userRequestVersion) this.showError(error);
    } finally {
      if (requestVersion === this.userRequestVersion) this.busy.set(false);
    }
  }

  private async getValidUserPage(pageNumber: number, search: string, session: object): Promise<UserPage> {
    const page = await this.userManagement.getUsers(pageNumber, this.pageSize, search);
    if (this.auth.session() !== session) return page;
    const lastPage = Math.max(page.totalPages, 1);
    return pageNumber > lastPage
      ? this.userManagement.getUsers(lastPage, this.pageSize, search)
      : page;
  }

  private applyUserPage(page: UserPage): void {
    this.pageNumber.set(page.pageNumber);
    this.totalCount.set(page.totalCount);
    this.totalPages.set(page.totalPages);
    this.users.set(page.items);
    const selectedUserId = this.selectedUser()?.id;
    if (selectedUserId) this.selectedUser.set(page.items.find(user => user.id === selectedUserId) ?? null);
  }

  private showError(error: unknown): void {
    const message = error instanceof Error ? error.message : 'Something went wrong. Please try again.';
    if (this.auth.session()) this.messages.error(message);
  }
}
