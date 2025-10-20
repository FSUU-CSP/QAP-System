import { CollectionViewer } from '@angular/cdk/collections';
import { DataSource } from '@angular/cdk/table';
import { HttpResponse } from '@angular/common/http';
import { ResponseHeader } from '@core/domain-classes/document-header';
import { DocumentInfo } from '@core/domain-classes/document-info';
import { DocumentResource } from '@core/domain-classes/document-resource';
import { BehaviorSubject, Observable, of } from 'rxjs';
import { catchError, finalize } from 'rxjs/operators';
import { DocumentService } from '../document.service';

export class DocumentDataSource implements DataSource<DocumentInfo> {
  private documentsSubject = new BehaviorSubject<DocumentInfo[]>([]);
  private responseHeaderSubject = new BehaviorSubject<ResponseHeader>(null);
  private loadingSubject = new BehaviorSubject<boolean>(false);

  public loading$ = this.loadingSubject.asObservable();
  private _count = 0;

  public get count(): number {
    return this._count;
  }

  public responseHeaderSubject$ = this.responseHeaderSubject.asObservable();

  private _data: DocumentInfo[];
  public get data(): DocumentInfo[] {
    return this._data;
  }
  public set data(v: DocumentInfo[]) {
    this._data = v;
  }

  // Optional client-side filter (e.g., by department-created users)
  private clientFilter?: (doc: DocumentInfo) => boolean;

  public setClientFilter(filter?: (doc: DocumentInfo) => boolean) {
    this.clientFilter = filter;
    this.applyClientFilter();
  }

  private applyClientFilter() {
    const source = this._data || [];
    const out = this.clientFilter ? source.filter(this.clientFilter) : source;
    this._count = out.length;
    this.documentsSubject.next(out);
  }

  constructor(private documentService: DocumentService) {}

  connect(collectionViewer: CollectionViewer): Observable<DocumentInfo[]> {
    return this.documentsSubject.asObservable();
  }

  disconnect(collectionViewer: CollectionViewer): void {
    this.documentsSubject.complete();
    this.loadingSubject.complete();
  }

  loadDocuments(documentResource: DocumentResource) {
    this.loadingSubject.next(true);

    this.documentService
      .getDocuments(documentResource)
      .pipe(
        catchError(() => of([])),
        finalize(() => this.loadingSubject.next(false))
      )
      .subscribe((resp: HttpResponse<DocumentInfo[]>) => {
        if (resp && resp.headers) {
          const paginationParam = new ResponseHeader();
          paginationParam.pageSize = parseInt(resp.headers.get('pageSize') || '10');
          paginationParam.totalCount = parseInt(resp.headers.get('totalCount') || '0');
          paginationParam.skip = parseInt(resp.headers.get('skip') || '0');
          this.responseHeaderSubject.next({ ...paginationParam });
          this._data = [...(resp.body || [])];
          this._data.forEach((doc) => (doc.location = doc.location ?? 'local'));
          
          // Check upload own version permissions for each document
          // No permission check needed - upload own version is always available
          
          this.applyClientFilter();
        } else {
          // Handle null response
          this._data = [];
          this._count = 0;
          this.documentsSubject.next([]);
          const paginationParam = new ResponseHeader();
          paginationParam.pageSize = 10;
          paginationParam.totalCount = 0;
          paginationParam.skip = 0;
          this.responseHeaderSubject.next({ ...paginationParam });
        }
      });
  }

}
