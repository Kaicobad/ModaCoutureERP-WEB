import { TestBed } from '@angular/core/testing';
import { signal } from '@angular/core';
import { provideHttpClient } from '@angular/common/http';
import { vi } from 'vitest';
import { App } from './app';
import { AuthService } from './services/auth.service';
import { UserManagementService } from './services/user-management.service';
import { SamplingService } from './services/sampling.service';
import { NzNotificationService } from 'ng-zorro-antd/notification';
import { UiNotificationService } from './services/ui-notification.service';
import { provideNzIcons } from 'ng-zorro-antd/icon';
import {
  CheckCircleOutline,
  CloseCircleOutline,
  CloseOutline,
  LeftOutline,
  LoginOutline,
  LogoutOutline,
  MinusCircleOutline,
  PlusOutline,
  ReloadOutline,
  RightOutline,
  SafetyCertificateOutline,
  TeamOutline,
  UserAddOutline,
  UserOutline
} from '@ant-design/icons-angular/icons';

const appIcons = [
  CheckCircleOutline,
  CloseCircleOutline,
  CloseOutline,
  LeftOutline,
  LoginOutline,
  LogoutOutline,
  MinusCircleOutline,
  PlusOutline,
  ReloadOutline,
  RightOutline,
  SafetyCertificateOutline,
  TeamOutline,
  UserAddOutline,
  UserOutline
];

describe('App access', () => {
  const session = { accessToken: 'token', expiresAtUtc: '2099-01-01T00:00:00Z', userId: 'user-1', email: 'user@example.test' };
  let auth: {
    session: ReturnType<typeof signal<typeof session | null>>;
    sessionError: ReturnType<typeof signal<string>>;
    restore: ReturnType<typeof vi.fn>;
    requireSession: ReturnType<typeof vi.fn>;
    login: ReturnType<typeof vi.fn>;
    logout: ReturnType<typeof vi.fn>;
    refresh: ReturnType<typeof vi.fn>;
  };
  let userManagement: {
    getUserRoles: ReturnType<typeof vi.fn>;
    getUsers: ReturnType<typeof vi.fn>;
    getRoles: ReturnType<typeof vi.fn>;
    changeRole: ReturnType<typeof vi.fn>;
    createRole: ReturnType<typeof vi.fn>;
    registerUser: ReturnType<typeof vi.fn>;
  };
  let sampling: { getSamples: ReturnType<typeof vi.fn>; getStages: ReturnType<typeof vi.fn>; getPage: ReturnType<typeof vi.fn>; getMasterRecordsByPath: ReturnType<typeof vi.fn> };
  let messages: { success: ReturnType<typeof vi.fn>; error: ReturnType<typeof vi.fn> };

  beforeEach(async () => {
    auth = {
      session: signal<typeof session | null>(session),
      sessionError: signal(''),
      restore: vi.fn().mockReturnValue(true),
      requireSession: vi.fn().mockReturnValue(session),
      login: vi.fn(),
      logout: vi.fn(),
      refresh: vi.fn().mockResolvedValue(undefined)
    };
    userManagement = {
      getUserRoles: vi.fn(),
      getUsers: vi.fn().mockResolvedValue({ items: [], pageNumber: 1, pageSize: 25, totalCount: 0, totalPages: 0 }),
      getRoles: vi.fn().mockResolvedValue([]),
      changeRole: vi.fn(),
      createRole: vi.fn(),
      registerUser: vi.fn()
    };
    sampling = {
      getSamples: vi.fn().mockResolvedValue([]),
      getStages: vi.fn().mockResolvedValue([]),
      getPage: vi.fn().mockResolvedValue([]),
      getMasterRecordsByPath: vi.fn().mockResolvedValue([])
    };
    messages = { success: vi.fn(), error: vi.fn() };
    await TestBed.configureTestingModule({
      imports: [App],
      providers: [
        provideNzIcons(appIcons),
        { provide: AuthService, useValue: auth },
        { provide: UserManagementService, useValue: userManagement },
        { provide: SamplingService, useValue: sampling },
        { provide: UiNotificationService, useValue: messages }
      ]
    }).compileComponents();
  });

  it('shows user management only to an admin', async () => {
    userManagement.getUserRoles.mockResolvedValue({ userId: 'user-1', roles: ['ADMIN'] });
    const fixture = TestBed.createComponent(App);
    fixture.detectChanges();
    await vi.waitFor(() => {
      fixture.detectChanges();
      expect(fixture.nativeElement.querySelector('app-sidebar')).toBeTruthy();
    });
    expect(userManagement.getUsers).toHaveBeenCalledOnce();
  });

  it('shows user management to a super admin', async () => {
    userManagement.getUserRoles.mockResolvedValue({ userId: 'user-1', roles: ['SUPER ADMIN'] });
    const fixture = TestBed.createComponent(App);
    fixture.detectChanges();
    await vi.waitFor(() => {
      fixture.detectChanges();
      expect(fixture.nativeElement.querySelector('app-sidebar')).toBeTruthy();
    });
    expect(userManagement.getUsers).toHaveBeenCalledOnce();
  });

  it('shows the sampling menu and samples to an executive without user administration', async () => {
    userManagement.getUserRoles.mockResolvedValue({ userId: 'user-1', roles: ['EXECUTIVES'] });
    const fixture = TestBed.createComponent(App);
    fixture.detectChanges();
    await vi.waitFor(() => {
      fixture.detectChanges();
      expect(fixture.nativeElement.querySelector('app-sampling-samples')).toBeTruthy();
    });
    expect(fixture.nativeElement.querySelector('app-sidebar')).toBeTruthy();
    expect(fixture.nativeElement.textContent).toContain('Sampling');
    expect(fixture.nativeElement.textContent).not.toContain('User Management');
    expect(userManagement.getUsers).not.toHaveBeenCalled();
  });

  it('paginates users and searches through the server', async () => {
    userManagement.getUserRoles.mockResolvedValue({ userId: 'user-1', roles: ['ADMIN'] });
    userManagement.getUsers
      .mockResolvedValueOnce({
        items: [{ id: 'user-1', userName: 'user1', email: 'user1@example.test', fullName: 'User One', roles: [] }],
        pageNumber: 1, pageSize: 25, totalCount: 26, totalPages: 2
      })
      .mockResolvedValueOnce({
        items: [{ id: 'user-2', userName: 'user2', email: 'user2@example.test', fullName: 'User Two', roles: ['EXECUTIVE'] }],
        pageNumber: 2, pageSize: 25, totalCount: 26, totalPages: 2
      })
      .mockResolvedValueOnce({
        items: [{ id: 'user-3', userName: 'newuser', email: 'new@example.test', fullName: 'New User', roles: [] }],
        pageNumber: 1, pageSize: 25, totalCount: 1, totalPages: 1
      });

    const fixture = TestBed.createComponent(App);
    fixture.detectChanges();
    await vi.waitFor(() => {
      fixture.detectChanges();
      expect(fixture.nativeElement.querySelector('.user')?.textContent).toContain('User One');
    });

    (fixture.nativeElement.querySelector('.pagination-controls button:last-child') as HTMLButtonElement).click();
    await vi.waitFor(() => {
      fixture.detectChanges();
      expect(fixture.nativeElement.querySelector('.user')?.textContent).toContain('User Two');
    });
    expect(userManagement.getUsers).toHaveBeenNthCalledWith(2, 2, 25, '');

    const search = fixture.nativeElement.querySelector('#userSearch') as HTMLInputElement;
    search.value = 'new@example.test';
    search.dispatchEvent(new Event('input'));
    await vi.waitFor(() => {
      fixture.detectChanges();
      expect(fixture.nativeElement.querySelector('.user')?.textContent).toContain('New User');
    });
    expect(userManagement.getUsers).toHaveBeenNthCalledWith(3, 1, 25, 'new@example.test');
  });

  it('does not request administrative data for other roles', async () => {
    userManagement.getUserRoles.mockResolvedValue({ userId: 'user-1', roles: ['EXECUTIVE'] });
    const fixture = TestBed.createComponent(App);
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('app-sidebar')).toBeNull();
    expect(userManagement.getUsers).not.toHaveBeenCalled();
  });

  it('does not treat a failed role check as confirmed non-admin access', async () => {
    userManagement.getUserRoles.mockRejectedValue(new Error('Roles unavailable'));
    const fixture = TestBed.createComponent(App);
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
    expect(messages.error).toHaveBeenCalledWith('Roles unavailable');
    expect(fixture.nativeElement.textContent).toContain('Retry access check');
    expect(fixture.nativeElement.querySelector('app-sidebar')).toBeNull();
    expect(userManagement.getUsers).not.toHaveBeenCalled();
    expect(fixture.nativeElement.querySelector('app-header').textContent).toContain('Welcome, user@example.test');
  });

  it('passes sign-out from the header to the session service', async () => {
    userManagement.getUserRoles.mockResolvedValue({ userId: 'user-1', roles: [] });
    auth.logout.mockImplementation(() => auth.session.set(null));
    const fixture = TestBed.createComponent(App);
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
    (fixture.nativeElement.querySelector('app-header button') as HTMLButtonElement).click();
    fixture.detectChanges();
    expect(auth.logout).toHaveBeenCalledOnce();
    expect(fixture.nativeElement.textContent).toContain('Sign in to your workspace');
  });

  it('checks access after signing in through the login component', async () => {
    auth.session.set(null);
    auth.restore.mockReturnValue(false);
    auth.login.mockImplementation(async () => auth.session.set(session));
    userManagement.getUserRoles.mockResolvedValue({ userId: 'user-1', roles: [] });
    const fixture = TestBed.createComponent(App);
    fixture.detectChanges();
    await fixture.whenStable();
    const email = fixture.nativeElement.querySelector('#email') as HTMLInputElement;
    const password = fixture.nativeElement.querySelector('#password') as HTMLInputElement;
    email.value = 'user@example.test';
    password.value = 'password';
    email.dispatchEvent(new Event('input'));
    password.dispatchEvent(new Event('input'));
    fixture.nativeElement.querySelector('form').dispatchEvent(new Event('submit'));
    await vi.waitFor(() => {
      fixture.detectChanges();
      expect(fixture.nativeElement.textContent).toContain('User management is available to administrators');
    });
    expect(auth.login).toHaveBeenCalledWith('user@example.test', 'password');
    expect(userManagement.getUserRoles).toHaveBeenCalledWith('user-1');
  });

  it('shows login failures as message popups', async () => {
    auth.session.set(null);
    auth.restore.mockReturnValue(false);
    auth.login.mockRejectedValue(new Error('Invalid email or password.'));
    const fixture = TestBed.createComponent(App);
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.nativeElement.querySelector('form').dispatchEvent(new Event('submit'));
    await vi.waitFor(() => {
      fixture.detectChanges();
      expect(messages.error).toHaveBeenCalledWith('Invalid email or password.');
    });
  });

  it('creates a role through the NG-ZORRO form and refreshes the list', async () => {
    userManagement.getUserRoles.mockResolvedValue({ userId: 'user-1', roles: ['ADMIN'] });
    userManagement.createRole.mockResolvedValue({});
    const fixture = TestBed.createComponent(App);
    fixture.detectChanges();
    await vi.waitFor(() => {
      fixture.detectChanges();
      expect(fixture.nativeElement.querySelectorAll('app-sidebar .user-menu button').length).toBe(3);
    });
    (fixture.nativeElement.querySelectorAll('app-sidebar .user-menu button')[1] as HTMLButtonElement).click();
    fixture.detectChanges();
    await fixture.whenStable();
    const roleName = fixture.nativeElement.querySelector('#roleName') as HTMLInputElement;
    roleName.value = 'EXECUTIVE';
    roleName.dispatchEvent(new Event('input'));
    fixture.nativeElement.querySelector('.inline-form').dispatchEvent(new Event('submit'));
    await vi.waitFor(() => {
      fixture.detectChanges();
      expect(messages.success).toHaveBeenCalledWith('Role created.');
    });
    expect(userManagement.createRole).toHaveBeenCalledWith('EXECUTIVE');
    expect(userManagement.getRoles).toHaveBeenCalledTimes(2);
  });

  it('switches between users and roles views from the sidebar', async () => {
    userManagement.getUserRoles.mockResolvedValue({ userId: 'user-1', roles: ['ADMIN'] });
    const fixture = TestBed.createComponent(App);
    fixture.detectChanges();
    await vi.waitFor(() => {
      fixture.detectChanges();
      expect(fixture.nativeElement.querySelectorAll('app-sidebar .user-menu button').length).toBe(3);
    });

    const buttons = fixture.nativeElement.querySelectorAll('app-sidebar .user-menu button') as NodeListOf<HTMLButtonElement>;
    expect(fixture.nativeElement.querySelector('.ant-menu-submenu-title')?.textContent).toContain('User Management');
    expect(buttons[0].getAttribute('aria-current')).toBe('page');
    expect(fixture.nativeElement.textContent).toContain('Select a user to view and manage their roles.');
    expect(fixture.nativeElement.querySelector('#roleName')).toBeNull();
    buttons[1].click();
    fixture.detectChanges();
    expect(buttons[1].getAttribute('aria-current')).toBe('page');
    expect(fixture.nativeElement.querySelector('#roleName')).toBeTruthy();
    expect(fixture.nativeElement.textContent).not.toContain('Select a user to view and manage their roles.');
    buttons[0].click();
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('#roleName')).toBeNull();
    expect(fixture.nativeElement.textContent).toContain('Select a user to view and manage their roles.');
    buttons[2].click();
    fixture.detectChanges();
    expect(buttons[2].getAttribute('aria-current')).toBe('page');
    expect(fixture.nativeElement.querySelector('#registerEmail')).toBeTruthy();
  });

  it('can collapse and expand the user-management submenu', async () => {
    userManagement.getUserRoles.mockResolvedValue({ userId: 'user-1', roles: ['ADMIN'] });
    const fixture = TestBed.createComponent(App);
    fixture.detectChanges();
    await vi.waitFor(() => {
      fixture.detectChanges();
      expect(fixture.nativeElement.querySelector('.ant-menu-submenu-open')).toBeTruthy();
    });
    const title = fixture.nativeElement.querySelector('.ant-menu-submenu-title') as HTMLElement;
    title.click();
    await vi.waitFor(() => {
      fixture.detectChanges();
      expect(fixture.nativeElement.querySelector('.ant-menu-submenu-open')).toBeNull();
    });
    title.click();
    await vi.waitFor(() => {
      fixture.detectChanges();
      expect(fixture.nativeElement.querySelector('.ant-menu-submenu-open')).toBeTruthy();
    });
  });

  it('registers a user and refreshes the list without signing out', async () => {
    userManagement.getUserRoles.mockResolvedValue({ userId: 'user-1', roles: ['ADMIN'] });
    userManagement.registerUser.mockResolvedValue({ accessToken: 'new-user-token' });
    const fixture = TestBed.createComponent(App);
    fixture.detectChanges();
    await vi.waitFor(() => {
      fixture.detectChanges();
      expect(fixture.nativeElement.querySelectorAll('app-sidebar .user-menu button').length).toBe(3);
    });
    (fixture.nativeElement.querySelectorAll('app-sidebar .user-menu button')[2] as HTMLButtonElement).click();
    fixture.detectChanges();
    await fixture.whenStable();
    for (const [selector, value] of [['#fullName', 'New User'], ['#registerEmail', 'new@example.test'], ['#registerPassword', 'password']]) {
      const input = fixture.nativeElement.querySelector(selector) as HTMLInputElement;
      input.value = value;
      input.dispatchEvent(new Event('input'));
    }
    fixture.nativeElement.querySelector('app-register-user form').dispatchEvent(new Event('submit'));
    await vi.waitFor(() => {
      fixture.detectChanges();
      expect(messages.success).toHaveBeenCalledWith('User registered.');
    });
    expect(userManagement.registerUser).toHaveBeenCalledWith('new@example.test', 'New User', 'password');
    expect(userManagement.getUsers).toHaveBeenCalledTimes(2);
    expect(auth.session()).toBe(session);
    expect((fixture.nativeElement.querySelector('#registerPassword') as HTMLInputElement).value).toBe('');
  });

  it('rejects invalid registration without calling the API', async () => {
    userManagement.getUserRoles.mockResolvedValue({ userId: 'user-1', roles: ['ADMIN'] });
    const fixture = TestBed.createComponent(App);
    fixture.detectChanges();
    await vi.waitFor(() => {
      fixture.detectChanges();
      expect(fixture.nativeElement.querySelectorAll('app-sidebar .user-menu button').length).toBe(3);
    });
    (fixture.nativeElement.querySelectorAll('app-sidebar .user-menu button')[2] as HTMLButtonElement).click();
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.nativeElement.querySelector('app-register-user form').dispatchEvent(new Event('submit'));
    expect(messages.error).toHaveBeenCalledWith('Enter a full name, valid email, and password.');
    expect(userManagement.registerUser).not.toHaveBeenCalled();
  });

  it('reports registration failures and keeps the administrator signed in', async () => {
    userManagement.getUserRoles.mockResolvedValue({ userId: 'user-1', roles: ['ADMIN'] });
    userManagement.registerUser.mockRejectedValue(new Error('Registration failed.'));
    const fixture = TestBed.createComponent(App);
    fixture.detectChanges();
    await vi.waitFor(() => {
      fixture.detectChanges();
      expect(fixture.nativeElement.querySelectorAll('app-sidebar .user-menu button').length).toBe(3);
    });
    (fixture.nativeElement.querySelectorAll('app-sidebar .user-menu button')[2] as HTMLButtonElement).click();
    fixture.detectChanges();
    await fixture.whenStable();
    for (const [selector, value] of [['#fullName', 'New User'], ['#registerEmail', 'new@example.test'], ['#registerPassword', 'password']]) {
      const input = fixture.nativeElement.querySelector(selector) as HTMLInputElement;
      input.value = value;
      input.dispatchEvent(new Event('input'));
    }
    fixture.nativeElement.querySelector('app-register-user form').dispatchEvent(new Event('submit'));
    await vi.waitFor(() => {
      fixture.detectChanges();
      expect(messages.error).toHaveBeenCalledWith('Registration failed.');
    });
    expect(auth.session()).toBe(session);
    expect((fixture.nativeElement.querySelector('#registerPassword') as HTMLInputElement).value).toBe('');
  });

  it('finishes registration and refreshes users after switching views', async () => {
    userManagement.getUserRoles.mockResolvedValue({ userId: 'user-1', roles: ['ADMIN'] });
    let finishRegistration!: () => void;
    userManagement.registerUser.mockImplementation(() => new Promise<void>(resolve => { finishRegistration = resolve; }));
    const fixture = TestBed.createComponent(App);
    fixture.detectChanges();
    await vi.waitFor(() => {
      fixture.detectChanges();
      expect(fixture.nativeElement.querySelectorAll('app-sidebar .user-menu button').length).toBe(3);
    });
    const buttons = fixture.nativeElement.querySelectorAll('app-sidebar .user-menu button') as NodeListOf<HTMLButtonElement>;
    buttons[2].click();
    fixture.detectChanges();
    await fixture.whenStable();
    for (const [selector, value] of [['#fullName', 'New User'], ['#registerEmail', 'new@example.test'], ['#registerPassword', 'password']]) {
      const input = fixture.nativeElement.querySelector(selector) as HTMLInputElement;
      input.value = value;
      input.dispatchEvent(new Event('input'));
    }
    fixture.nativeElement.querySelector('app-register-user form').dispatchEvent(new Event('submit'));
    buttons[0].click();
    fixture.detectChanges();
    finishRegistration();
    await vi.waitFor(() => {
      fixture.detectChanges();
      expect(messages.success).toHaveBeenCalledWith('User registered.');
    });
    expect(userManagement.getUsers).toHaveBeenCalledTimes(2);
  });

  it('rechecks access when an admin removes their own role', async () => {
    userManagement.getUserRoles
      .mockResolvedValueOnce({ userId: 'user-1', roles: ['ADMIN'] })
      .mockResolvedValueOnce({ userId: 'user-1', roles: [] });
    userManagement.getUsers.mockResolvedValue({
      items: [{ id: 'user-1', userName: 'user', email: 'user@example.test', fullName: 'User', roles: ['ADMIN'] }],
      pageNumber: 1, pageSize: 25, totalCount: 1, totalPages: 1
    });
    userManagement.getRoles.mockResolvedValue([{ id: 'role-1', name: 'ADMIN' }]);
    userManagement.changeRole.mockResolvedValue({});
    const fixture = TestBed.createComponent(App);
    fixture.detectChanges();
    await vi.waitFor(() => {
      fixture.detectChanges();
      expect(fixture.nativeElement.querySelector('.user')).toBeTruthy();
    });
    expect(fixture.nativeElement.querySelector('.user-roles').textContent).toContain('ADMIN');
    (fixture.nativeElement.querySelector('.user') as HTMLButtonElement).click();
    await vi.waitFor(() => {
      fixture.detectChanges();
      expect(fixture.nativeElement.querySelector('.role-row button')?.textContent).toContain('Remove');
    });
    (fixture.nativeElement.querySelector('.role-row button') as HTMLButtonElement).click();
    await vi.waitFor(() => {
      fixture.detectChanges();
      expect(fixture.nativeElement.textContent).toContain('User management is available to administrators');
    });
    expect(fixture.nativeElement.querySelector('app-sidebar')).toBeNull();
    expect(userManagement.changeRole).toHaveBeenCalledWith('user-1', 'ADMIN', false);
    expect(auth.refresh).toHaveBeenCalledOnce();
    expect(messages.success).toHaveBeenCalledWith('Role removed.');
  });

  it('shows a session error if an administrative request signs the user out', async () => {
    userManagement.getUserRoles.mockResolvedValue({ userId: 'user-1', roles: ['ADMIN'] });
    userManagement.getUsers.mockImplementation(async () => {
      auth.sessionError.set('Your session is no longer valid. Please sign in again.');
      auth.session.set(null);
      throw new Error('Your session is no longer valid. Please sign in again.');
    });
    const fixture = TestBed.createComponent(App);
    fixture.detectChanges();
    await vi.waitFor(() => {
      fixture.detectChanges();
      expect(messages.error).toHaveBeenCalledWith('Your session is no longer valid. Please sign in again.');
    });

    expect(fixture.nativeElement.textContent).toContain('Sign in to your workspace');
  });

  it('shows the administrator full name in the header when available', async () => {
    userManagement.getUserRoles.mockResolvedValue({ userId: 'user-1', roles: ['ADMIN'] });
    userManagement.getUsers.mockResolvedValue({
      items: [{ id: 'user-1', userName: 'user', email: 'user@example.test', fullName: 'Example User', roles: [] }],
      pageNumber: 1, pageSize: 25, totalCount: 1, totalPages: 1
    });
    const fixture = TestBed.createComponent(App);
    fixture.detectChanges();
    await vi.waitFor(() => {
      fixture.detectChanges();
      expect(fixture.nativeElement.querySelector('app-header').textContent).toContain('Welcome, Example User');
    });
  });

});

describe('NG-ZORRO notification', () => {
  it('renders a dismissible login error in the top-right overlay', async () => {
    const auth = {
      session: signal(null),
      sessionError: signal(''),
      restore: vi.fn().mockReturnValue(false),
      login: vi.fn().mockRejectedValue(new Error('Invalid email or password.'))
    };
    await TestBed.configureTestingModule({
      imports: [App],
      providers: [
        provideHttpClient(),
        provideNzIcons(appIcons),
        { provide: AuthService, useValue: auth }
      ]
    }).compileComponents();
    const fixture = TestBed.createComponent(App);
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.nativeElement.querySelector('form').dispatchEvent(new Event('submit'));
    await vi.waitFor(() => {
      fixture.detectChanges();
      const notification = document.querySelector('.ant-notification-topRight .ant-notification-notice');
      expect(notification?.textContent).toContain('Error');
      expect(notification?.textContent).toContain('Invalid email or password.');
      expect(notification?.querySelector('.ant-notification-notice-close')).toBeTruthy();
    });
    (document.querySelector('.ant-notification-topRight .ant-notification-notice-close') as HTMLElement).click();
    fixture.detectChanges();
    expect(document.querySelector('.ant-notification-topRight .ant-notification-notice')).toBeNull();
  });

  it('automatically removes success and error notifications at their configured durations', async () => {
    await TestBed.configureTestingModule({
      providers: [
        provideHttpClient(),
        provideNzIcons(appIcons)
      ]
    }).compileComponents();
    const notifications = TestBed.inject(UiNotificationService);
    const service = TestBed.inject(NzNotificationService);
    vi.useFakeTimers();
    try {
      notifications.success('Saved.');
      notifications.error('Failed.');
      TestBed.tick();
      expect(document.querySelectorAll('.ant-notification-topRight .ant-notification-notice')).toHaveLength(2);
      vi.advanceTimersByTime(4500);
      TestBed.tick();
      expect(document.querySelectorAll('.ant-notification-topRight .ant-notification-notice')).toHaveLength(1);
      expect(document.querySelector('.ant-notification-topRight')?.textContent).toContain('Failed.');
      vi.advanceTimersByTime(3500);
      TestBed.tick();
      expect(document.querySelectorAll('.ant-notification-topRight .ant-notification-notice')).toHaveLength(0);
    } finally {
      service.remove();
      vi.useRealTimers();
    }
  });
});
