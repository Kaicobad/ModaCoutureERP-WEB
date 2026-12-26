import { HttpClient, HttpErrorResponse, HttpHeaders } from '@angular/common/http';
import { Injectable, inject, signal } from '@angular/core';
import { firstValueFrom } from 'rxjs';
import { environment } from '../../environments/environment';

const GATEWAY = environment.apiBaseUrl.replace(/\/+$/, '');
const USER_API = `${GATEWAY}/users/api`;
const SAMPLING_API = `${GATEWAY}/sampling/api/sampling`;
type ApiService = 'users' | 'sampling';
type ApiMethod = 'GET' | 'POST' | 'PUT' | 'DELETE';
type ApiBody = object | FormData;
const STORAGE_KEY = 'modacouture.session';
const USER_ID_CLAIM = 'http://schemas.xmlsoap.org/ws/2005/05/identity/claims/nameidentifier';

interface TokenPair {
  accessToken: string;
  expiresAtUtc: string;
  refreshToken: string;
  refreshTokenExpiresAtUtc: string;
}

interface Session extends TokenPair {
  userId: string;
  email: string;
}

@Injectable({ providedIn: 'root' })
export class AuthService {
  private readonly http = inject(HttpClient);
  private readonly currentSession = signal<Session | null>(null);
  readonly session = this.currentSession.asReadonly();
  private readonly currentSessionError = signal('');
  readonly sessionError = this.currentSessionError.asReadonly();
  private expiryTimer: ReturnType<typeof setTimeout> | undefined;
  private refreshInFlight: { session: Session; promise: Promise<Session> } | undefined;
  private tokenVersion = 0;

  async login(email: string, password: string): Promise<void> {
    this.currentSessionError.set('');
    this.requireSecureApi();
    let response: TokenPair;
    try {
      response = await this.request<TokenPair>('POST', '/Auth/login', { email, password });
    } catch (error) {
      if (error instanceof HttpErrorResponse) throw this.httpError(error);
      throw error;
    }
    const session = this.sessionFromTokens(response, email);
    this.saveSession(session);
    this.startSession(session);
  }

  restore(): boolean {
    let raw: string | null;
    try {
      raw = sessionStorage.getItem(STORAGE_KEY);
    } catch {
      throw new Error('Your browser could not read the saved session.');
    }
    if (!raw) return false;
    let session: Session;
    try {
      session = JSON.parse(raw);
    } catch {
      sessionStorage.removeItem(STORAGE_KEY);
      throw new Error('The saved session is invalid. Please sign in again.');
    }
    if (!this.isValidSession(session)) {
      sessionStorage.removeItem(STORAGE_KEY);
      throw new Error('Your session expired or is invalid. Please sign in again.');
    }
    this.requireSecureApi();
    this.startSession(session);
    return true;
  }

  async logout(): Promise<void> {
    const session = this.currentSession();
    const inFlight = this.refreshInFlight?.session === session ? this.refreshInFlight.promise : undefined;
    this.clearSession();
    this.currentSessionError.set('');
    if (!session) return;

    let refreshToken = session.refreshToken;
    let rotationUncertain = false;
    if (inFlight) {
      try {
        refreshToken = (await inFlight).refreshToken;
      } catch {
        rotationUncertain = true;
      }
    }
    try {
      this.requireSecureApi();
      await this.request('POST', '/Auth/revoke', { refreshToken });
    } catch {
      throw new Error('Signed out locally, but the server could not revoke the refresh token.');
    }
    if (rotationUncertain) {
      throw new Error('Signed out locally, but refresh token revocation could not be confirmed.');
    }
  }

  requireSession(): Session {
    const session = this.currentSession();
    if (!session || !this.isValidSession(session)) {
      this.invalidateSession('Your session expired. Please sign in again.');
      throw new Error('Your session expired. Please sign in again.');
    }
    return session;
  }

  async refresh(): Promise<void> {
    const session = this.requireSession();
    await this.refreshSession(session);
    if (this.currentSession() !== session) throw new Error('Your session has ended.');
  }

  async authorized<T>(
    method: ApiMethod,
    path: string,
    body?: ApiBody,
    service: ApiService = 'users'
  ): Promise<T> {
    const api = service === 'sampling' ? SAMPLING_API : USER_API;
    return this.authorizedRequest(token => this.request<T>(method, path, body, token, api));
  }

  async authorizedBlob(path: string, service: ApiService = 'users'): Promise<Blob> {
    const api = service === 'sampling' ? SAMPLING_API : USER_API;
    return this.authorizedRequest(token => firstValueFrom(this.http.get(`${api}${path}`, {
      headers: new HttpHeaders({ Authorization: `Bearer ${token}` }),
      responseType: 'blob'
    })));
  }

  private async authorizedRequest<T>(request: (token: string) => Promise<T>): Promise<T> {
    const session = this.requireSession();
    this.requireSecureApi();
    if (Date.parse(session.expiresAtUtc) <= Date.now()) await this.refreshSession(session);
    if (this.currentSession() !== session) throw new Error('Your session has ended.');

    const accessToken = session.accessToken;
    const tokenVersion = this.tokenVersion;
    try {
      return await request(accessToken);
    } catch (error) {
      if (!(error instanceof HttpErrorResponse)) throw error;
      if (error.status !== 401) throw this.httpError(error);
    }

    if (this.currentSession() !== session) throw new Error('Your session has ended.');
    if (this.tokenVersion === tokenVersion) await this.refreshSession(session);
    if (this.currentSession() !== session) throw new Error('Your session has ended.');
    const retryVersion = this.tokenVersion;
    try {
      return await request(session.accessToken);
    } catch (error) {
      if (error instanceof HttpErrorResponse && error.status === 401 &&
        this.currentSession() === session && this.tokenVersion === retryVersion) {
        const message = 'Your session is no longer valid. Please sign in again.';
        this.invalidateSession(message);
        throw new Error(message);
      }
      if (error instanceof HttpErrorResponse && error.status === 401) {
        throw new Error('The request was unauthorized. Please try again.');
      }
      if (error instanceof HttpErrorResponse) throw this.httpError(error);
      throw error;
    }
  }

  private refreshSession(session: Session): Promise<Session> {
    if (this.refreshInFlight?.session === session) return this.refreshInFlight.promise;
    const promise = this.exchangeRefreshToken(session);
    this.refreshInFlight = { session, promise };
    void promise.finally(() => {
      if (this.refreshInFlight?.promise === promise) this.refreshInFlight = undefined;
    }).catch(() => {
      // The refresh caller handles the failure.
    });
    return promise;
  }

  private async exchangeRefreshToken(session: Session): Promise<Session> {
    try {
      this.requireSecureApi();
      const response = await this.request<TokenPair>('POST', '/Auth/refresh', { refreshToken: session.refreshToken });
      const next = this.sessionFromTokens(response, session.email);
      if (next.userId !== session.userId) throw new Error('The refreshed session belongs to a different user.');
      if (this.currentSession() === session) {
        this.saveSession(next);
        Object.assign(session, next);
        this.tokenVersion++;
        this.scheduleExpiry(session);
      }
      return next;
    } catch {
      const message = 'Unable to refresh your session. Please sign in again.';
      if (this.currentSession() === session) this.invalidateSession(message);
      throw new Error(message);
    }
  }

  private async request<T>(
    method: ApiMethod,
    path: string,
    body?: ApiBody,
    token?: string,
    api = USER_API
  ): Promise<T> {
    const headers = token ? new HttpHeaders({ Authorization: `Bearer ${token}` }) : undefined;
    return firstValueFrom(this.http.request<T>(method, `${api}${path}`, { body, headers }));
  }

  private requireSecureApi(): void {
    const url = new URL(USER_API, globalThis.location.origin);
    const localDevelopmentHost = ['localhost', '127.0.0.1', '[::1]'].includes(url.hostname);
    if (url.protocol !== 'https:' && !(url.protocol === 'http:' && localDevelopmentHost)) {
      throw new Error('The API must use HTTPS outside local development.');
    }
  }

  private saveSession(session: Session): void {
    try {
      sessionStorage.setItem(STORAGE_KEY, JSON.stringify(session));
    } catch {
      throw new Error('Your browser could not save the session. Please enable session storage.');
    }
  }

  private clearSession(): void {
    clearTimeout(this.expiryTimer);
    this.currentSession.set(null);
    sessionStorage.removeItem(STORAGE_KEY);
  }

  private invalidateSession(message: string): void {
    this.clearSession();
    this.currentSessionError.set(message);
  }

  private httpError(error: HttpErrorResponse): Error {
    if (error.status === 0) {
      return new Error('Cannot reach the API gateway. Check that it is running and allows requests from this frontend.');
    }
    if (error.status === 401) return new Error('Invalid email or password.');
    if (error.status === 403) return new Error('You do not have permission for this action.');
    return new Error(`The API request failed (HTTP ${error.status}).`);
  }

  private sessionFromTokens(tokens: TokenPair, email: string): Session {
    if (!tokens || typeof tokens.accessToken !== 'string' || !tokens.accessToken ||
      typeof tokens.expiresAtUtc !== 'string' || Date.parse(tokens.expiresAtUtc) <= Date.now() ||
      !Number.isFinite(Date.parse(tokens.expiresAtUtc)) ||
      typeof tokens.refreshToken !== 'string' || !tokens.refreshToken ||
      typeof tokens.refreshTokenExpiresAtUtc !== 'string' || Date.parse(tokens.refreshTokenExpiresAtUtc) <= Date.now() ||
      !Number.isFinite(Date.parse(tokens.refreshTokenExpiresAtUtc))) {
      throw new Error('The server returned an expired or invalid session.');
    }
    return { ...tokens, userId: this.userIdFromToken(tokens.accessToken), email };
  }

  private userIdFromToken(token: string): string {
    try {
      const payload = token.split('.')[1].replace(/-/g, '+').replace(/_/g, '/');
      const claims: Record<string, unknown> = JSON.parse(atob(payload));
      const userId = claims[USER_ID_CLAIM];
      if (typeof userId === 'string' && userId) return userId;
    } catch {
      throw new Error('The login token is invalid.');
    }
    throw new Error('The login token does not contain a user ID.');
  }

  private isValidSession(session: Session): boolean {
    return !!session && typeof session.accessToken === 'string' && !!session.accessToken &&
      typeof session.userId === 'string' && !!session.userId && typeof session.email === 'string' &&
      typeof session.expiresAtUtc === 'string' && Number.isFinite(Date.parse(session.expiresAtUtc)) &&
      typeof session.refreshToken === 'string' && !!session.refreshToken &&
      typeof session.refreshTokenExpiresAtUtc === 'string' && Date.parse(session.refreshTokenExpiresAtUtc) > Date.now();
  }

  private startSession(session: Session): void {
    this.currentSession.set(session);
    this.scheduleExpiry(session);
  }

  private scheduleExpiry(session: Session): void {
    clearTimeout(this.expiryTimer);
    const remaining = Date.parse(session.expiresAtUtc) - Date.now();
    this.expiryTimer = setTimeout(() => {
      if (this.currentSession() !== session) return;
      if (Date.parse(session.expiresAtUtc) > Date.now()) {
        this.scheduleExpiry(session);
      } else {
        void this.refresh().catch(() => {
          // Refresh errors are exposed through sessionError.
        });
      }
    }, Math.min(Math.max(remaining, 0), 2147483647));
  }
}
