import { Injectable, NgModule } from '@angular/core';
import { Observable } from 'rxjs';
import {
  HttpEvent,
  HttpInterceptor,
  HttpHandler,
  HttpRequest,
  HttpErrorResponse,
} from '@angular/common/http';
import { HTTP_INTERCEPTORS } from '@angular/common/http';
import { environment } from '@environments/environment';
import { tap } from 'rxjs/operators';
import { Router } from '@angular/router';
import { ToastrService } from 'ngx-toastr';
import { SecurityService } from '@core/security/security.service';

@Injectable()
export class HttpRequestInterceptor implements HttpInterceptor {
  /**
   *
   */
  constructor(
    private router: Router,
    private toastrService: ToastrService,
    private securityService: SecurityService
  ) {}
  intercept(
    req: HttpRequest<any>,
    next: HttpHandler
  ): Observable<HttpEvent<any>> {
    const token = localStorage.getItem('bearerToken');
    const baseUrl = environment.apiUrl;
    if (req.url.lastIndexOf('i18n') > -1) {
      return next.handle(req);
    }
    let url = req.url.lastIndexOf('api') > -1 ? req.url : 'api/' + req.url;
    const lastChar = url.substring(url.length - 1);
    if (lastChar == '/') {
      url = url.substring(0, url.length - 1);
    }
    if (token) {
      const newReq = req.clone({
        headers: req.headers.set('Authorization', 'Bearer ' + token),
        url: `${baseUrl}${url}`,
      });
      return next.handle(newReq).pipe(
        tap(
          // eslint-disable-next-line @typescript-eslint/no-empty-function
          () => {},
          (err: any) => {
            if (err instanceof HttpErrorResponse) {
              if (err.status === 401) {
                this.securityService.logout();
                this.router.navigate(['login']);
              } else if (err.status === 403) {
                // Suppress 403 toast for inline stream permission checks
                const isInlineStream = newReq.url.indexOf('/document/') > -1 && newReq.url.indexOf('/stream/') > -1;
                const isAuthLogin = newReq.url.indexOf('/auth/login') > -1;
                if (isInlineStream || isAuthLogin) {
                  // no toast; preview will handle by hiding actions
                } else {
                  this.toastrService.error(
                    `you don't have permission to perform this access.`
                  );
                }
              } else if (err.status === 429) {
                this.toastrService.warning(
                  'Too many requests. Please wait a moment before trying again.'
                );
              } else if (
                err.error &&
                Array.isArray(err.error) &&
                err.error.length >= 0
              ) {
                this.toastrService.error(err.error[0]);
              } else if (err.error && Object.entries(err.error)?.length > 0) {
                const errors = [];
                for (const [key, value] of Object.entries(err.error)) {
                  if (value) {
                    errors.push(value);
                  }
                }
                this.toastrService.error(errors.join('\n'));
              } else if (err.message) {
                this.toastrService.error(err.message);
              }
            }
          }
        )
      );
    } else {
      const newReq = req.clone({
        url: `${baseUrl}${url}`,
      });
      return next.handle(newReq).pipe(
        tap(
          // eslint-disable-next-line @typescript-eslint/no-empty-function
          () => {},
          (err: any) => {
              if (err instanceof HttpErrorResponse) {
                if (err.status === 401) {
                  this.securityService.logout();
                  this.router.navigate(['login']);
                } else if (err.status === 403) {
                  const isInlineStream = newReq.url.indexOf('/document/') > -1 && newReq.url.indexOf('/stream/') > -1;
                  const isAuthLogin = newReq.url.indexOf('/auth/login') > -1;
                  if (isInlineStream || isAuthLogin) {
                    // suppress toast for inline stream
                  } else {
                    this.toastrService.error(
                      `you don't have permission to perform this access.`
                    );
                  }
                } else if (err.status === 429) {
                  this.toastrService.warning(
                    'Too many requests. Please wait a moment before trying again.'
                  );
                } else if (err.status === 409) {
                  this.toastrService.error(err.error.messages[0]);
                }
              }
          }
        )
      );
    }
  }
}

@NgModule({
  providers: [
    {
      provide: HTTP_INTERCEPTORS,
      useClass: HttpRequestInterceptor,
      multi: true,
    },
  ],
})
export class HttpInterceptorModule {}
