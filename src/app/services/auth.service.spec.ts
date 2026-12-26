import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { vi } from 'vitest';
import { AuthService } from './auth.service';
import { UserManagementService } from './user-management.service';
import { SamplingService } from './sampling.service';
import { environment } from '../../environments/environment';

describe('AuthService', () => {
  let service: AuthService;
  let userManagement: UserManagementService;
  let sampling: SamplingService;
  let http: HttpTestingController;
  const base = `${environment.apiBaseUrl}/users/api`;
  const token = `header.${btoa(JSON.stringify({
    'http://schemas.xmlsoap.org/ws/2005/05/identity/claims/nameidentifier': 'user-1'
  }))}.signature`;
  const tokens = {
    accessToken: token,
    expiresAtUtc: '2099-01-01T00:00:00Z',
    refreshToken: 'refresh-1',
    refreshTokenExpiresAtUtc: '2099-01-08T00:00:00Z'
  };

  beforeEach(() => {
    sessionStorage.clear();
    TestBed.configureTestingModule({ providers: [provideHttpClient(), provideHttpClientTesting()] });
    service = TestBed.inject(AuthService);
    userManagement = TestBed.inject(UserManagementService);
    sampling = TestBed.inject(SamplingService);
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(async () => {
    const logout = service.logout();
    for (const request of http.match(`${base}/Auth/revoke`)) request.flush(null, { status: 204, statusText: 'No Content' });
    await logout;
    http.verify();
  });

  async function signIn(): Promise<void> {
    const login = service.login('user@example.test', 'password');
    const request = http.expectOne(`${base}/Auth/login`);
    expect(request.request.body).toEqual({ email: 'user@example.test', password: 'password' });
    request.flush(tokens);
    await login;
  }

  it('stores and restores a valid session and sends its bearer token', async () => {
    await signIn();
    expect(service.session()?.userId).toBe('user-1');
    expect(service.restore()).toBe(true);
    const roles = userManagement.getUserRoles('user-1');
    const request = http.expectOne(`${base}/Role/user/user-1`);
    expect(request.request.headers.get('Authorization')).toBe(`Bearer ${token}`);
    request.flush({ userId: 'user-1', roles: ['ADMIN'] });
    expect((await roles).roles).toEqual(['ADMIN']);
  });

  it('rejects expired login responses', async () => {
    const login = service.login('user@example.test', 'password');
    http.expectOne(`${base}/Auth/login`).flush({ ...tokens, expiresAtUtc: '2000-01-01T00:00:00Z' });
    await expect(login).rejects.toThrow('expired or invalid');
    expect(service.session()).toBeNull();
  });

  it('clears the session when a refresh token is rejected', async () => {
    await signIn();
    const users = userManagement.getUsers();
    http.expectOne(`${base}/Auth/users-with-roles?pageNumber=1&pageSize=25`)
      .flush({}, { status: 401, statusText: 'Unauthorized' });
    const refresh = await vi.waitFor(() => http.expectOne(`${base}/Auth/refresh`));
    refresh.flush({}, { status: 401, statusText: 'Unauthorized' });
    await expect(users).rejects.toThrow('Unable to refresh your session');
    expect(service.session()).toBeNull();
    expect(service.sessionError()).toContain('Unable to refresh your session');
    expect(sessionStorage.getItem('modacouture.session')).toBeNull();
  });

  it('coalesces concurrent refreshes and retries requests with the rotated tokens', async () => {
    await signIn();
    const first = userManagement.getUserRoles('user-1');
    const second = userManagement.getRoles();
    http.expectOne(`${base}/Role/user/user-1`).flush({}, { status: 401, statusText: 'Unauthorized' });
    http.expectOne(`${base}/Role/all`).flush({}, { status: 401, statusText: 'Unauthorized' });
    const refresh = await vi.waitFor(() => http.expectOne(`${base}/Auth/refresh`));
    expect(refresh.request.body).toEqual({ refreshToken: 'refresh-1' });
    expect(refresh.request.headers.has('Authorization')).toBe(false);
    const rotated = { ...tokens, accessToken: `${token}-new`, refreshToken: 'refresh-2' };
    refresh.flush(rotated);
    const rolesRequest = await vi.waitFor(() => http.expectOne(`${base}/Role/user/user-1`));
    const allRolesRequest = http.expectOne(`${base}/Role/all`);
    expect(rolesRequest.request.headers.get('Authorization')).toBe(`Bearer ${rotated.accessToken}`);
    expect(allRolesRequest.request.headers.get('Authorization')).toBe(`Bearer ${rotated.accessToken}`);
    rolesRequest.flush({ userId: 'user-1', roles: ['ADMIN'] });
    allRolesRequest.flush([]);
    await Promise.all([first, second]);
    expect(JSON.parse(sessionStorage.getItem('modacouture.session')!).refreshToken).toBe('refresh-2');
  });

  it('signs out after a refreshed token is also rejected', async () => {
    await signIn();
    const roles = userManagement.getUserRoles('user-1');
    http.expectOne(`${base}/Role/user/user-1`).flush({}, { status: 401, statusText: 'Unauthorized' });
    const refresh = await vi.waitFor(() => http.expectOne(`${base}/Auth/refresh`));
    refresh.flush({ ...tokens, refreshToken: 'refresh-2' });
    const retry = await vi.waitFor(() => http.expectOne(`${base}/Role/user/user-1`));
    retry.flush({}, { status: 401, statusText: 'Unauthorized' });
    await expect(roles).rejects.toThrow('session is no longer valid');
    expect(service.session()).toBeNull();
    http.expectNone(`${base}/Auth/refresh`);
  });

  it('restores an expired access token and refreshes before the next request', async () => {
    await signIn();
    const saved = JSON.parse(sessionStorage.getItem('modacouture.session')!);
    saved.expiresAtUtc = '2000-01-01T00:00:00Z';
    sessionStorage.setItem('modacouture.session', JSON.stringify(saved));
    expect(service.restore()).toBe(true);
    const roles = userManagement.getUserRoles('user-1');
    const refresh = http.expectOne(`${base}/Auth/refresh`);
    refresh.flush({ ...tokens, refreshToken: 'refresh-2' });
    const request = await vi.waitFor(() => http.expectOne(`${base}/Role/user/user-1`));
    request.flush({ userId: 'user-1', roles: [] });
    await roles;
  });

  it('revokes the rotated token when signing out during refresh', async () => {
    await signIn();
    const refreshing = service.refresh();
    const refresh = http.expectOne(`${base}/Auth/refresh`);
    const logout = service.logout();
    expect(service.session()).toBeNull();
    expect(sessionStorage.getItem('modacouture.session')).toBeNull();
    refresh.flush({ ...tokens, refreshToken: 'refresh-2' });
    await expect(refreshing).rejects.toThrow('session has ended');
    const revoke = await vi.waitFor(() => http.expectOne(`${base}/Auth/revoke`));
    expect(revoke.request.body).toEqual({ refreshToken: 'refresh-2' });
    revoke.flush(null, { status: 204, statusText: 'No Content' });
    await logout;
  });

  it('reports revocation failures after clearing the local session', async () => {
    await signIn();
    const logout = service.logout();
    const revoke = http.expectOne(`${base}/Auth/revoke`);
    expect(revoke.request.body).toEqual({ refreshToken: 'refresh-1' });
    revoke.flush({}, { status: 500, statusText: 'Server Error' });
    await expect(logout).rejects.toThrow('Signed out locally');
    expect(service.session()).toBeNull();
  });

  it('rejects legacy stored sessions without a refresh token', () => {
    sessionStorage.setItem('modacouture.session', JSON.stringify({
      accessToken: token, expiresAtUtc: tokens.expiresAtUtc, userId: 'user-1', email: 'user@example.test'
    }));
    expect(() => service.restore()).toThrow('expired or is invalid');
    expect(sessionStorage.getItem('modacouture.session')).toBeNull();
  });

  it('reports an expired session when an authenticated request starts', async () => {
    await expect(userManagement.getUsers()).rejects.toThrow('Your session expired');
    expect(service.sessionError()).toContain('Your session expired');
  });

  it('fetches a user page with search and accepts nullable profile fields', async () => {
    await signIn();
    const users = userManagement.getUsers(2, 10, '  user@example.test  ');
    const result = {
      items: [
        { id: 'user-1', email: 'user@example.test', userName: 'user', fullName: 'User', roles: ['EXECUTIVE'] },
        { id: 'user-2', email: null, userName: null, fullName: 'New User', roles: [] }
      ],
      pageNumber: 2,
      pageSize: 10,
      totalCount: 12,
      totalPages: 2
    };
    const request = http.expectOne(`${base}/Auth/users-with-roles?pageNumber=2&pageSize=10&search=user%40example.test`);
    expect(request.request.headers.get('Authorization')).toBe(`Bearer ${token}`);
    request.flush(result);
    expect(await users).toEqual(result);
  });

  it('uses the Sampling gateway path and forwards the authenticated session token', async () => {
    await signIn();
    const samples = sampling.getSamples();
    const request = http.expectOne(`${environment.apiBaseUrl}/sampling/api/sampling/samples?page=1&pageSize=100`);
    expect(request.request.method).toBe('GET');
    expect(request.request.headers.get('Authorization')).toBe(`Bearer ${token}`);
    request.flush([{ Id: 1, SampleNo: 'SMP-001' }]);
    expect(await samples).toEqual([{ Id: 1, SampleNo: 'SMP-001' }]);
  });

  it('passes sampling page and encoded search parameters to the API', async () => {
    await signIn();
    const page = sampling.getPage('buyers', 2, 25, '  A&B  ');
    const request = http.expectOne(`${environment.apiBaseUrl}/sampling/api/sampling/buyers?page=2&pageSize=25&search=A%26B`);
    request.flush([{ id: 2, countryName: 'Country' }]);
    expect(await page).toEqual([{ id: 2, countryName: 'Country' }]);
  });

  it('uploads multipart images and downloads them with authorization', async () => {
    await signIn();
    const file = new File(['image'], 'sample.png', { type: 'image/png' });
    const upload = sampling.uploadSampleImage(1, file);
    const uploadRequest = http.expectOne(`${environment.apiBaseUrl}/sampling/api/sampling/samples/1/images`);
    expect(uploadRequest.request.headers.get('Authorization')).toBe(`Bearer ${token}`);
    expect(uploadRequest.request.headers.has('Content-Type')).toBe(false);
    expect(uploadRequest.request.body.get('file')).toBe(file);
    uploadRequest.flush({ id: 2, sampleId: 1 });
    await upload;

    const download = sampling.getSampleImage(1, 2);
    const downloadRequest = http.expectOne(`${environment.apiBaseUrl}/sampling/api/sampling/samples/1/images/2`);
    expect(downloadRequest.request.headers.get('Authorization')).toBe(`Bearer ${token}`);
    expect(downloadRequest.request.responseType).toBe('blob');
    const image = new Blob(['image'], { type: 'image/png' });
    downloadRequest.flush(image);
    expect(await download).toBe(image);
  });

  it('refreshes an expired token when an image download returns 401', async () => {
    await signIn();
    const download = sampling.getSampleImage(1, 2);
    const path = `${environment.apiBaseUrl}/sampling/api/sampling/samples/1/images/2`;
    http.expectOne(path).flush(null, { status: 401, statusText: 'Unauthorized' });
    const refresh = await vi.waitFor(() => http.expectOne(`${base}/Auth/refresh`));
    refresh.flush({ ...tokens, accessToken: `${token}-new`, refreshToken: 'refresh-2' });
    const retry = await vi.waitFor(() => http.expectOne(path));
    expect(retry.request.headers.get('Authorization')).toBe(`Bearer ${token}-new`);
    const image = new Blob(['image'], { type: 'image/png' });
    retry.flush(image);
    expect(await download).toBe(image);
  });

  it('rejects users-with-roles responses without a roles array', async () => {
    await signIn();
    const users = userManagement.getUsers();
    http.expectOne(`${base}/Auth/users-with-roles?pageNumber=1&pageSize=25`).flush({
      items: [{ id: 'user-1', email: 'user@example.test', userName: 'user', fullName: 'User' }],
      pageNumber: 1,
      pageSize: 25,
      totalCount: 1,
      totalPages: 1
    });
    await expect(users).rejects.toThrow('invalid user list');
  });

  it('uses the role assignment and removal endpoints', async () => {
    await signIn();
    const assign = userManagement.changeRole('user-1', 'ADMIN', true);
    const assignRequest = http.expectOne(`${base}/Role/assign`);
    expect(assignRequest.request.body).toEqual({ userId: 'user-1', roleName: 'ADMIN' });
    assignRequest.flush({ message: 'Assigned' });
    await assign;

    const remove = userManagement.changeRole('user-1', 'ADMIN', false);
    const removeRequest = http.expectOne(`${base}/Role/remove`);
    expect(removeRequest.request.body).toEqual({ userId: 'user-1', roleName: 'ADMIN' });
    removeRequest.flush({ message: 'Removed' });
    await remove;
  });

  it('registers a user without replacing the administrator session', async () => {
    await signIn();
    const currentSession = service.session();
    const registration = userManagement.registerUser('new@example.test', 'New User', 'password');
    const request = http.expectOne(`${base}/Auth/register`);
    expect(request.request.headers.get('Authorization')).toBe(`Bearer ${token}`);
    expect(request.request.body).toEqual({ email: 'new@example.test', fullName: 'New User', password: 'password' });
    request.flush({ accessToken: 'new-user-token', expiresAtUtc: '2099-01-01T00:00:00Z' });
    await registration;
    expect(service.session()).toBe(currentSession);
  });

  it('rejects malformed user roles instead of granting access', async () => {
    await signIn();
    const roles = userManagement.getUserRoles('user-1');
    http.expectOne(`${base}/Role/user/user-1`).flush({ userId: 'user-1', roles: 'ADMIN' });
    await expect(roles).rejects.toThrow('invalid user roles');
  });
});
