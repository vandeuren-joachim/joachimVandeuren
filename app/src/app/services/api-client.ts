import { Service } from '@angular/core';
import { environment } from '../../environments/environment';
import { ApiRequestError } from './api-error';

interface ApiRequestOptions {
  method?: string;
  body?: unknown;
  csrfToken?: string;
}

@Service()
export class ApiClient {
  private readonly baseUrl = environment.apiUrl;

  get<T>(path: string): Promise<T> {
    return this.request<T>(path);
  }

  post<T>(path: string, body: unknown, csrfToken?: string): Promise<T> {
    return this.request<T>(path, { method: 'POST', body, csrfToken });
  }

  patch<T>(path: string, body: unknown, csrfToken?: string): Promise<T> {
    return this.request<T>(path, { method: 'PATCH', body, csrfToken });
  }

  put<T>(path: string, body: unknown, csrfToken?: string): Promise<T> {
    return this.request<T>(path, { method: 'PUT', body, csrfToken });
  }

  private async request<T>(path: string, options: ApiRequestOptions = {}): Promise<T> {
    if (!this.baseUrl.startsWith('/') || this.baseUrl.startsWith('//')) {
      throw new Error('The API base URL must be same-origin.');
    }
    if (!path.startsWith('/') || path.startsWith('//')) {
      throw new Error('API requests must use a same-origin path.');
    }

    const method = options.method ?? 'GET';
    const headers = new Headers({ Accept: 'application/json' });
    const body = options.body === undefined ? undefined : JSON.stringify(options.body);
    if (body !== undefined) {
      headers.set('Content-Type', 'application/json');
    }
    if (!['GET', 'HEAD', 'OPTIONS'].includes(method) && options.csrfToken) {
      headers.set('X-CSRF-Token', options.csrfToken);
    }

    let response: Response;
    try {
      response = await fetch(`${this.baseUrl}${path}`, {
        method,
        credentials: 'same-origin',
        headers,
        body
      });
    } catch (error) {
      if (error instanceof TypeError) {
        throw new ApiRequestError('The API is unavailable. Check that the backend is running.', 0);
      }
      throw error;
    }

    if (response.status === 204) {
      return undefined as T;
    }

    const payload = await this.readJson(response);
    if (!response.ok) {
      throw new ApiRequestError(this.errorMessage(payload), response.status);
    }
    if (payload === undefined) {
      throw new ApiRequestError('The API returned an invalid response.', response.status);
    }
    return payload as T;
  }

  private async readJson(response: Response): Promise<unknown> {
    try {
      return await response.json();
    } catch (error) {
      if (error instanceof SyntaxError) {
        return undefined;
      }
      throw error;
    }
  }

  private errorMessage(payload: unknown): string {
    if (typeof payload !== 'object' || payload === null || !('error' in payload)) {
      return 'The request could not be completed. Please try again.';
    }
    const apiError = payload.error;
    return typeof apiError === 'object'
      && apiError !== null
      && 'message' in apiError
      && typeof apiError.message === 'string'
      ? apiError.message
      : 'The request could not be completed. Please try again.';
  }
}
