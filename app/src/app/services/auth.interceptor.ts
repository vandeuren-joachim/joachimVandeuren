import { HttpInterceptorFn } from '@angular/common/http';
import { inject } from '@angular/core';
import { Auth } from './auth';

export const authInterceptor: HttpInterceptorFn = (request, next) => {
  if (!request.url.startsWith('/api/')) {
    return next(request);
  }

  const csrfToken = inject(Auth).csrfToken();
  const isSafeMethod = ['GET', 'HEAD', 'OPTIONS'].includes(request.method);
  return next(request.clone({
    withCredentials: true,
    setHeaders: csrfToken && !isSafeMethod ? { 'X-CSRF-Token': csrfToken } : {}
  }));
};
