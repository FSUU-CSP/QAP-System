import { Injectable } from '@angular/core';
import {
  HttpClient,
  HttpEvent,
  HttpParams,
  HttpResponse,
} from '@angular/common/http';
import { CommonError } from '@core/error-handler/common-error';
import { CommonHttpErrorService } from '@core/error-handler/common-http-error.service';
import { Observable, of, Subject } from 'rxjs';
import { User } from '@core/domain-classes/user';
import { catchError, shareReplay, tap } from 'rxjs/operators';
import { Role } from '@core/domain-classes/role';
import { DocumentAuditTrail } from '@core/domain-classes/document-audit-trail';
import {
  reminderFrequencies,
  ReminderFrequency,
} from '@core/domain-classes/reminder-frequency';
import { ReminderResourceParameter } from '@core/domain-classes/reminder-resource-parameter';
import { Reminder } from '@core/domain-classes/reminder';
import { DocumentVersion } from '@core/domain-classes/documentVersion';
import { DocumentDownloadService } from './document-download.service';

@Injectable({ providedIn: 'root' })
export class CommonService {
  constructor(
    private httpClient: HttpClient,
    private commonHttpErrorService: CommonHttpErrorService,
    private documentDownloadService: DocumentDownloadService
  ) {}

  // Cache for document versions to avoid refetching on quick revisits
  private documentVersionsCache = new Map<string, { expiry: number; observable$: Observable<DocumentVersion[]> }>();
  private readonly versionsCacheTtlMs = 2 * 60 * 1000; // 2 minutes

  // Broadcast when a new version is uploaded, payload: documentId
  private versionUploadedSubject = new Subject<string>();
  versionUploaded$ = this.versionUploadedSubject.asObservable();
  notifyVersionUploaded(documentId: string) {
    // Invalidate cache immediately and emit notification
    this.documentVersionsCache.delete(documentId);
    this.versionUploadedSubject.next(documentId);
  }

  getUsers(): Observable<User[] | CommonError> {
    const url = `user`;
    return this.httpClient
      .get<User[]>(url)
      .pipe(catchError(this.commonHttpErrorService.handleError));
  }

  getUsersPaged(params: {
    skip: number;
    pageSize: number;
    search?: string;
    departmentId?: string | null;
  }): Observable<{ items: User[]; total: number } | CommonError> {
    const url = `user-paged`;
    let httpParams = new HttpParams()
      .set('skip', String(params.skip ?? 0))
      .set('pageSize', String(params.pageSize ?? 10));
    if (params.search) httpParams = httpParams.set('search', params.search);
    if (params.departmentId) httpParams = httpParams.set('departmentId', params.departmentId);

    return this.httpClient
      .get<{ items: User[]; total: number }>(url, { params: httpParams })
      .pipe(catchError(this.commonHttpErrorService.handleError));
  }

  getUsersForDropdown(): Observable<User[] | CommonError> {
    const url = `user-dropdown`;
    return this.httpClient
      .get<User[]>(url)
      .pipe(catchError(this.commonHttpErrorService.handleError));
  }

  getRoles(): Observable<Role[] | CommonError> {
    const url = `role`;
    return this.httpClient
      .get<Role[]>(url)
      .pipe(catchError(this.commonHttpErrorService.handleError));
  }

  getRolesForDropdown(): Observable<Role[] | CommonError> {
    const url = 'role-dropdown';
    return this.httpClient
      .get<Role[]>(url)
      .pipe(catchError(this.commonHttpErrorService.handleError));
  }

  getMyReminder(id: string): Observable<Reminder | CommonError> {
    const url = `reminder/${id}/myreminder`;
    return this.httpClient
      .get<Reminder>(url)
      .pipe(catchError(this.commonHttpErrorService.handleError));
  }

  getReminder(id: string): Observable<Reminder | CommonError> {
    const url = `reminder/${id}`;
    return this.httpClient
      .get<Reminder>(url)
      .pipe(catchError(this.commonHttpErrorService.handleError));
  }

  addDocumentAuditTrail(
    documentAuditTrail: DocumentAuditTrail
  ): Observable<DocumentAuditTrail | CommonError> {
    const url = `documentAuditTrail`;
    return this.httpClient
      .post<DocumentAuditTrail>(url, documentAuditTrail)
      .pipe(catchError(this.commonHttpErrorService.handleError));
    //return this.httpClient.post<DocumentAuditTrail>('documentAuditTrail',documentAuditTrail);
  }

  // Throttle read audit submissions per document to avoid rate limiting
  private auditThrottle = new Map<string, number>();
  addDocumentReadAuditThrottled(
    documentId: string,
    minIntervalMs: number = 30000
  ): Observable<DocumentAuditTrail | CommonError | null> {
    const now = Date.now();
    const last = this.auditThrottle.get(documentId) || 0;
    if (now - last < minIntervalMs) {
      return of(null);
    }
    this.auditThrottle.set(documentId, now);
    const audit: DocumentAuditTrail = { documentId, operationName: 'Read' } as any;
    return this.addDocumentAuditTrail(audit);
  }

  downloadDocument(
    documentId: string,
    isVersion: boolean,
    useCache: boolean = false
  ): Observable<HttpEvent<Blob>> {
    // Use the new DocumentDownloadService for better rate limiting and caching
    return this.documentDownloadService.downloadDocument(documentId, isVersion, useCache);
  }

  isDownloadFlag(
    documentId: string,
    isPermission: boolean
  ): Observable<boolean> {
    const url = `document/${documentId}/isDownloadFlag/isPermission/${isPermission}`;
    return this.httpClient.get<boolean>(url).pipe(
      // For any error (403 or others), return false and don't surface a global toast
      catchError(() => of(false))
    );
  }

  getDocumentToken(documentId: string): Observable<{ [key: string]: string }> {
    const url = `documentToken/${documentId}/token`;
    return this.httpClient.get<{ [key: string]: string }>(url);
  }

  deleteDocumentToken(token: string): Observable<boolean> {
    const url = `documentToken/${token}`;
    return this.httpClient.delete<boolean>(url);
  }

  readDocument(
    documentId: string,
    isVersion: boolean
  ): Observable<{ [key: string]: string[] } | CommonError> {
    const url = `document/${documentId}/readText/${isVersion}`;
    return this.httpClient.get<{ [key: string]: string[] }>(url);
  }

  getReminderFrequency(): Observable<ReminderFrequency[]> {
    return of(reminderFrequencies);
  }

  getAllRemindersForCurrentUser(
    resourceParams: ReminderResourceParameter
  ): Observable<HttpResponse<Reminder[]>> {
    const url = 'reminder/all/currentuser';
    const customParams = new HttpParams()
      .set('fields', resourceParams.fields ? resourceParams.fields : '')
      .set('orderBy', resourceParams.orderBy ? resourceParams.orderBy : '')
      .set('pageSize', resourceParams.pageSize.toString())
      .set('skip', resourceParams.skip.toString())
      .set(
        'searchQuery',
        resourceParams.searchQuery ? resourceParams.searchQuery : ''
      )
      .set('subject', resourceParams.subject ? resourceParams.subject : '')
      .set('message', resourceParams.message ? resourceParams.message : '')
      .set(
        'frequency',
        resourceParams.frequency ? resourceParams.frequency : ''
      );

    return this.httpClient.get<Reminder[]>(url, {
      params: customParams,
      observe: 'response',
    });
  }

  deleteReminderCurrentUser(reminderId: string): Observable<boolean> {
    const url = `reminder/currentuser/${reminderId}`;
    return this.httpClient.delete<boolean>(url);
  }

  getDocumentVersions(
    documentId: string,
    forceRefresh: boolean = false,
    filters?: { certificateFrom?: string | null; certificateTo?: string | null }
  ): Observable<DocumentVersion[]> {
    const url = `documentversion/${documentId}`;

    // If filters are provided, bypass cache to ensure accurate results
    const hasFilters = !!(filters?.certificateFrom || filters?.certificateTo);

    if (!forceRefresh && !hasFilters) {
      const cached = this.documentVersionsCache.get(documentId);
      if (cached && cached.expiry > Date.now()) {
        return cached.observable$;
      }
    }

    let params = new HttpParams();
    if (filters?.certificateFrom) params = params.set('certificateFrom', filters.certificateFrom);
    if (filters?.certificateTo) params = params.set('certificateTo', filters.certificateTo);

    const request$ = this.httpClient
      .get<DocumentVersion[]>(url, { params })
      .pipe(
        tap({
          error: () => this.documentVersionsCache.delete(documentId),
        }),
        shareReplay(1)
      );

    if (!hasFilters) {
      this.documentVersionsCache.set(documentId, {
        expiry: Date.now() + this.versionsCacheTtlMs,
        observable$: request$,
      });
    }

    return request$;
  }

  // Mark all comment notifications for a document as read
  markNotificationsReadByDocument(documentId: string): Observable<boolean> {
    const url = `notifications/mark-read-by-document/${documentId}`;
    return this.httpClient.post<boolean>(url, {}).pipe(
      catchError(() => of(false))
    );
  }

  markNotificationsReadByVersion(documentId: string, versionId: string): Observable<boolean> {
    const url = `notifications/mark-read-by-version/${documentId}/${versionId}`;
    return this.httpClient.post<boolean>(url, {}).pipe(
      catchError(() => of(false))
    );
  }
}