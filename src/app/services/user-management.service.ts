import { Injectable, inject } from '@angular/core';
import { AuthService } from './auth.service';

export interface User {
  id: string;
  userName: string | null;
  email: string | null;
  fullName: string;
  roles: string[];
}

export interface UserPage {
  items: User[];
  pageNumber: number;
  pageSize: number;
  totalCount: number;
  totalPages: number;
}

export interface Role {
  id: string;
  name: string;
}

interface UserRoles {
  userId: string;
  roles: string[];
}

@Injectable({ providedIn: 'root' })
export class UserManagementService {
  private readonly auth = inject(AuthService);

  async getUsers(pageNumber = 1, pageSize = 25, search = ''): Promise<UserPage> {
    const normalizedSearch = search.trim();
    if (!Number.isInteger(pageNumber) || pageNumber < 1 ||
      !Number.isInteger(pageSize) || pageSize < 1 || pageSize > 100 ||
      normalizedSearch.length > 256) {
      throw new Error('Invalid user-list pagination or search parameters.');
    }

    const params = new URLSearchParams({ pageNumber: String(pageNumber), pageSize: String(pageSize) });
    if (normalizedSearch) params.set('search', normalizedSearch);
    const result = await this.auth.authorized<UserPage>('GET', `/Auth/users-with-roles?${params.toString()}`);
    if (!result || !Array.isArray(result.items) || !result.items.every(user =>
      user &&
      typeof user.id === 'string' &&
      (typeof user.userName === 'string' || user.userName === null) &&
      (typeof user.email === 'string' || user.email === null) &&
      typeof user.fullName === 'string' &&
      Array.isArray(user.roles) &&
      user.roles.every(role => typeof role === 'string')
    ) ||
      result.pageNumber !== pageNumber ||
      result.pageSize !== pageSize ||
      !Number.isInteger(result.totalCount) ||
      result.totalCount < 0 ||
      !Number.isInteger(result.totalPages) ||
      result.totalPages < 0 ||
      result.totalPages !== (result.totalCount === 0 ? 0 : Math.ceil(result.totalCount / pageSize))) {
      throw new Error('The server returned an invalid user list.');
    }
    return result;
  }

  async getRoles(): Promise<Role[]> {
    const roles = await this.auth.authorized<Role[]>('GET', '/Role/all');
    if (!Array.isArray(roles) || !roles.every(role => role && typeof role.id === 'string' && typeof role.name === 'string')) {
      throw new Error('The server returned an invalid role list.');
    }
    return roles;
  }

  async getUserRoles(userId: string): Promise<UserRoles> {
    const result = await this.auth.authorized<UserRoles>('GET', `/Role/user/${encodeURIComponent(userId)}`);
    if (!result || result.userId !== userId || !Array.isArray(result.roles) || !result.roles.every(role => typeof role === 'string')) {
      throw new Error('The server returned invalid user roles.');
    }
    return result;
  }

  createRole(roleName: string): Promise<unknown> {
    return this.auth.authorized('POST', '/Role/create', { roleName });
  }

  registerUser(email: string, fullName: string, password: string): Promise<unknown> {
    return this.auth.authorized('POST', '/Auth/register', { email, fullName, password });
  }

  changeRole(userId: string, roleName: string, assign: boolean): Promise<unknown> {
    return this.auth.authorized('POST', `/Role/${assign ? 'assign' : 'remove'}`, { userId, roleName });
  }
}
