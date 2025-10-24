import { Injectable } from '@angular/core';
import { HttpClient, HttpEvent, HttpEventType, HttpResponse, HttpHeaders } from '@angular/common/http';
import { Observable, BehaviorSubject, timer, throwError } from 'rxjs';
import { retry, catchError, debounceTime, distinctUntilChanged, switchMap, tap } from 'rxjs/operators';
import { CommonError } from '@core/error-handler/common-error';
import { CommonHttpErrorService } from '@core/error-handler/common-http-error.service';

interface DownloadRequest {
  documentId: string;
  isVersion: boolean;
  timestamp: number;
}

interface CachedDownload {
  blob: Blob;
  timestamp: number;
  expiresAt: number;
}

@Injectable({ providedIn: 'root' })
export class DocumentDownloadService {
  private downloadCache = new Map<string, CachedDownload>();
  private pendingRequests = new Map<string, Observable<HttpEvent<Blob>>>();
  private downloadQueue = new BehaviorSubject<DownloadRequest | null>(null);
  private readonly CACHE_DURATION = 5 * 60 * 1000; // 5 minutes
  private readonly MAX_RETRIES = 3;
  private readonly RETRY_DELAY = 1000; // 1 second

  constructor(
    private httpClient: HttpClient,
    private commonHttpErrorService: CommonHttpErrorService
  ) {
    // Process download queue with debouncing
    this.downloadQueue.pipe(
      debounceTime(300), // Wait 300ms before processing
      distinctUntilChanged((prev, curr) => 
        prev?.documentId === curr?.documentId && prev?.isVersion === curr?.isVersion
      ),
      switchMap(request => {
        if (!request) {
          // Return empty observable instead of throwing error
          return new Observable<HttpEvent<Blob>>(observer => {
            observer.complete();
          });
        }
        return this.processDownloadRequest(request);
      }),
      catchError(error => {
        console.error('Download queue error:', error);
        return throwError(error);
      })
    ).subscribe();
  }

  downloadDocument(
    documentId: string,
    isVersion: boolean,
    useCache: boolean = true
  ): Observable<HttpEvent<Blob>> {
    if (!documentId) {
      return new Observable<HttpEvent<Blob>>(observer => {
        observer.error(new Error('Document ID is required'));
      });
    }

    const cacheKey = `${documentId}_${isVersion}`;
    
    // Check cache first
    if (useCache && this.isCacheValid(cacheKey)) {
      const cached = this.downloadCache.get(cacheKey)!;
      return new Observable<HttpEvent<Blob>>(observer => {
        const response = new HttpResponse<Blob>({
          body: cached.blob,
          status: 200,
          statusText: 'OK',
          url: '',
          headers: new HttpHeaders()
        });
        observer.next(response);
        observer.complete();
      });
    }

    // Check if request is already pending
    if (this.pendingRequests.has(cacheKey)) {
      const pendingRequest = this.pendingRequests.get(cacheKey);
      if (pendingRequest) {
        return pendingRequest;
      }
    }

    // Create new request
    const request: DownloadRequest = {
      documentId,
      isVersion,
      timestamp: Date.now()
    };

    // Create the download observable first
    const downloadObservable = this.createDownloadObservable(request);
    
    // Store the pending request
    this.pendingRequests.set(cacheKey, downloadObservable);
    
    // Queue the request
    this.downloadQueue.next(request);
    
    return downloadObservable;
  }

  private createDownloadObservable(request: DownloadRequest): Observable<HttpEvent<Blob>> {
    const cacheKey = `${request.documentId}_${request.isVersion}`;
    // Use stream endpoint for inline viewer to avoid requiring download claims
    const url = `document/${request.documentId}/stream/${request.isVersion}`;

    return this.httpClient.get(url, {
      reportProgress: true,
      observe: 'events',
      responseType: 'blob',
    }).pipe(
      tap(event => {
        if (event.type === HttpEventType.Response) {
          // Cache the successful response
          this.cacheDownload(cacheKey, event.body!);
          // Remove from pending requests
          this.pendingRequests.delete(cacheKey);
        }
      }),
      retry({
        count: this.MAX_RETRIES,
        delay: (error, retryCount) => {
          if (error.status === 429) {
            // Exponential backoff for rate limiting
            const delay = this.RETRY_DELAY * Math.pow(2, retryCount - 1);
            console.warn(`Rate limited. Retrying in ${delay}ms (attempt ${retryCount}/${this.MAX_RETRIES})`);
            return timer(delay);
          }
          return throwError(error);
        }
      }),
      catchError(error => {
        // Remove from pending requests on error
        this.pendingRequests.delete(cacheKey);
        
        if (error.status === 429) {
          console.error('Too many requests. Please wait before trying again.');
          return throwError({
            ...error,
            message: 'Too many requests. Please wait before trying again.'
          });
        }
        
        // Convert CommonError to HttpEvent<Blob> error
        return throwError(error);
      })
    );
  }

  private processDownloadRequest(request: DownloadRequest): Observable<HttpEvent<Blob>> {
    const cacheKey = `${request.documentId}_${request.isVersion}`;
    
    // Get the existing observable from pending requests
    const existingObservable = this.pendingRequests.get(cacheKey);
    if (existingObservable) {
      return existingObservable;
    }
    
    // This shouldn't happen, but return empty observable as fallback
    return new Observable<HttpEvent<Blob>>(observer => {
      observer.complete();
    });
  }

  private cacheDownload(cacheKey: string, blob: Blob): void {
    const now = Date.now();
    this.downloadCache.set(cacheKey, {
      blob,
      timestamp: now,
      expiresAt: now + this.CACHE_DURATION
    });

    // Clean up expired cache entries
    this.cleanupExpiredCache();
  }

  private isCacheValid(cacheKey: string): boolean {
    const cached = this.downloadCache.get(cacheKey);
    if (!cached) return false;
    
    return Date.now() < cached.expiresAt;
  }

  private cleanupExpiredCache(): void {
    const now = Date.now();
    for (const [key, cached] of this.downloadCache.entries()) {
      if (now >= cached.expiresAt) {
        this.downloadCache.delete(key);
      }
    }
  }

  clearCache(): void {
    this.downloadCache.clear();
  }

  getCacheSize(): number {
    return this.downloadCache.size;
  }
}
