import { SelectionModel } from '@angular/cdk/collections';
import { HttpEventType, HttpResponse } from '@angular/common/http';
import {
  AfterViewInit,
  Component,
  ElementRef,
  Injector,
  OnInit,
  ViewChild,
} from '@angular/core';
import { MatDialog } from '@angular/material/dialog';
import { MatPaginator } from '@angular/material/paginator';
import { MatSort } from '@angular/material/sort';
import { CommonDialogService } from '@core/common-dialog/common-dialog.service';
import { Category } from '@core/domain-classes/category';
import { DocumentAuditTrail } from '@core/domain-classes/document-audit-trail';
import { DocumentCategory } from '@core/domain-classes/document-category';
import { ResponseHeader } from '@core/domain-classes/document-header';
import { DocumentInfo } from '@core/domain-classes/document-info';
import { DocumentOperation } from '@core/domain-classes/document-operation';
import { DocumentResource } from '@core/domain-classes/document-resource';
import { DocumentView } from '@core/domain-classes/document-view';
import { DocumentVersion } from '@core/domain-classes/documentVersion';
import { CategoryService } from '@core/services/category.service';
import { ClonerService } from '@core/services/clone.service';
import { CommonService } from '@core/services/common.service';
import { TranslationService } from '@core/services/translation.service';
import { SecurityService } from '@core/security/security.service';
import { BasePreviewComponent } from '@shared/base-preview/base-preview.component';
import { Router } from '@angular/router';
import { OverlayPanel } from '@shared/overlay-panel/overlay-panel.service';
import { ToastrService } from 'ngx-toastr';
import { fromEvent, merge, Observable } from 'rxjs';
import { debounceTime, distinctUntilChanged, tap } from 'rxjs/operators';
import { BaseComponent } from 'src/app/base.component';
import { DocumentCommentComponent } from '../document-comment/document-comment.component';
import { DocumentEditComponent } from '../document-edit/document-edit.component';
import { DocumentMetadataModalComponent } from '@shared/document-metadata-modal/document-metadata-modal.component';
import { DocumentPermissionListComponent } from '../document-permission/document-permission-list/document-permission-list.component';
import { DocumentPermissionMultipleComponent } from '../document-permission/document-permission-multiple/document-permission-multiple.component';
import { DocumentReminderComponent } from '../document-reminder/document-reminder.component';
import { DocumentUploadNewVersionComponent } from '../document-upload-new-version/document-upload-new-version.component';
import { DocumentUploadOwnVersionComponent } from '../document-upload-own-version/document-upload-own-version.component';
import { DocumentVersionHistoryComponent } from '../document-version-history/document-version-history.component';
import { DocumentService } from '../document.service';
import { SendEmailComponent } from '../send-email/send-email.component';
import { DocumentDataSource } from './document-datasource';
import { FormControl } from '@angular/forms';
import { DatePipe } from '@angular/common';
import { Direction } from '@angular/cdk/bidi';
import { DocumentDeleteDialogComponent } from 'src/app/document-delete-dialog/document-delete-dialog.component';
import { CommonError } from '@core/error-handler/common-error';
import { UserService } from 'src/app/user/user.service';
import { Department } from '@core/domain-classes/user';


@Component({
  selector: 'app-document-list',
  templateUrl: './document-list.component.html',
  styleUrls: ['./document-list.component.scss'],
  viewProviders: [DatePipe],
})
export class DocumentListComponent
  extends BaseComponent
  implements OnInit, AfterViewInit
{
  dataSource: DocumentDataSource;
  documents: DocumentInfo[] = [];
  displayedColumns: string[] = [
    'select',
    'action',
    'name',
    'categoryName',
    'documentsSubmitted',
    'createdDate',
    'createdBy',
  ];
  isLoadingResults = true;
  documentResource: DocumentResource;
  categories: Category[] = [];
  allCategories: Category[] = [];
  departments: Department[] = [];
  currentDepartmentId: string | null = null;
  canViewAllDocuments = false;
  loading$: Observable<boolean>;
  currentMetaTagValue = '';
  @ViewChild(MatPaginator) paginator: MatPaginator;
  @ViewChild(MatSort) sort: MatSort;
  @ViewChild('input') input: ElementRef;
  @ViewChild('metatag') metatag: ElementRef;
  @ViewChild('categorySelect') categorySelect: any;
  @ViewChild('departmentSelect') departmentSelect: any;
  selectedDepartmentIdForFilter: string | null = null;

  createdDate = new FormControl('');
  selection = new SelectionModel<DocumentInfo>(true, []);
  max = new Date();
  direction: Direction;
  isBulkProcessing = false;
  certificateFrom = new FormControl('');
  certificateTo = new FormControl('');
  
  // Hover preview properties (overlay first-page preview like View Profile)
  private hoverPreviewRef: any = null;
  private hoverTimeout: any = null;
  private hoverCloseTimeout: any = null;
  private hoveredDocumentId: string | null = null;
  mousePosition = { x: 0, y: 0 };
  private readonly overlayEnterHandler = () => this.cancelHoverClose();
  private readonly overlayLeaveHandler = () => this.queueHoverClose();
  // Disable hover previews on touch devices; allow only on true hover-capable pointers
  isHoverEnabled = false;

  constructor(
    private documentService: DocumentService,
    private commonDialogService: CommonDialogService,
    private categoryService: CategoryService,
    private dialog: MatDialog,
    public overlay: OverlayPanel,
    public clonerService: ClonerService,
    private translationService: TranslationService,
    private commonService: CommonService,
    private toastrService: ToastrService,
    private injector: Injector,
    private router: Router,
    private userService: UserService,
    private securityService: SecurityService  ) {
    super();
    this.documentResource = new DocumentResource();
    this.documentResource.pageSize = 10;
    this.documentResource.orderBy = 'createdDate desc';
  }

  ngOnInit(): void {
    // Detect hover capability (avoid emulated hover on touch)
    this.isHoverEnabled = this.detectHoverCapability();
    this.documentResource = new DocumentResource();
    this.documentResource.pageSize = 10;
    this.documentResource.orderBy = 'createdDate desc';
    // Identify current user's department and view-all capability
    try {
      const auth = this.securityService.getUserDetail();
      this.currentDepartmentId = auth?.user?.departmentId || null;
      try {
        this.canViewAllDocuments = this.securityService.hasClaim(['ALL_DOCUMENTS_VIEW_DOCUMENTS', 'DOCUMENT_SUBMISSIONS_VIEW_ALL']);
      } catch { this.canViewAllDocuments = false; }
    } catch { this.currentDepartmentId = null; this.canViewAllDocuments = false; }
    
    // Initialize dataSource first
    this.dataSource = new DocumentDataSource(this.documentService);
    
    this.getCategories();
    this.getDepartments();
    this.getDocuments();
    this.sub$.sink = this.translationService.lanDir$.subscribe(
      (c: Direction) => (this.direction = c)
    );

    // Listen for unread-clear events from comment dialog and refresh row badges
    window.addEventListener('doc-unread-cleared', this.onUnreadCleared as any);
    window.addEventListener('doc-decrement-unread', this.onDecrementUnread as any);
    window.addEventListener('notif-refresh', this.onNotifRefresh as any);
  }

  private detectHoverCapability(): boolean {
    try {
      const anyHover = typeof window !== 'undefined' && typeof window.matchMedia === 'function'
        ? (window.matchMedia('(any-hover: hover)').matches || window.matchMedia('(hover: hover)').matches)
        : false;
      const hasTouch = typeof navigator !== 'undefined'
        ? (('maxTouchPoints' in navigator && (navigator as any).maxTouchPoints > 0) ||
           ('msMaxTouchPoints' in navigator && (navigator as any).msMaxTouchPoints > 0) ||
           ('ontouchstart' in (window as any)))
        : false;
      return anyHover && !hasTouch;
    } catch {
      return false;
    }
  }

  async bulkArchiveSelected() {
    const selected = this.selection.selected || [];
    if (!selected.length || this.isBulkProcessing) { return; }
    const confirmed$ = this.commonDialogService.deleteConformationDialog('Are you sure you want to archive the selected documents?', `${selected.length} document(s)`);
    this.sub$.sink = confirmed$.subscribe(async (ok) => {
      if (!ok) { return; }
      this.isBulkProcessing = true;
      let success = 0; let failed = 0;
      for (const doc of selected) {
        try {
          await this.documentService.archiveDocument(doc.id).toPromise();
          this.addDocumentTrail(doc.id, DocumentOperation.Archived.toString());
          success++;
        } catch {
          failed++;
        }
        await new Promise(r => setTimeout(r, 120));
      }
      this.isBulkProcessing = false;
      this.toastrService.success(`Archived ${success} document(s)${failed ? `, ${failed} failed` : ''}.`);
      this.dataSource.loadDocuments(this.documentResource);
      this.selection.clear();
    });
  }

  async bulkDeleteSelected() {
    const selected = this.selection.selected || [];
    if (!selected.length || this.isBulkProcessing) { return; }
    const confirmed$ = this.commonDialogService.deleteConformationDialog('Are you sure you want to delete the selected documents?', `${selected.length} document(s)`);
    this.sub$.sink = confirmed$.subscribe(async (ok) => {
      if (!ok) { return; }
      this.isBulkProcessing = true;
      let success = 0; let failed = 0;
      for (const doc of selected) {
        try {
          await this.documentService.deleteDocument(doc.id).toPromise();
          this.addDocumentTrail(doc.id, DocumentOperation.Deleted.toString());
          success++;
        } catch {
          failed++;
        }
        await new Promise(r => setTimeout(r, 120));
      }
      this.isBulkProcessing = false;
      this.toastrService.success(`Deleted ${success} document(s)${failed ? `, ${failed} failed` : ''}.`);
      this.dataSource.loadDocuments(this.documentResource);
      this.selection.clear();
    });
  }

  private onUnreadCleared = (e: any) => {
    const docId = e?.detail?.documentId;
    if (!docId) { return; }
    const row = this.dataSource?.data?.find(d => d.id === docId);
    if (row) { (row as any).unreadComments = 0; }
  };

  private onDecrementUnread = (e: any) => {
    const docId = e?.detail?.documentId;
    const dec = e?.detail?.decrement || 1;
    if (!docId) { return; }
    const row = this.dataSource?.data?.find(d => d.id === docId);
    if (row) {
      const cur = (row as any).unreadComments || 0;
      (row as any).unreadComments = Math.max(0, cur - dec);
      // Notify header to decrement notification bell count
      try {
        window.dispatchEvent(new CustomEvent('notif-decrement', { detail: { decrement: dec } }));
      } catch {}
    }
  };

  private onNotifRefresh = () => {
    // Refresh current page to reflect any new unread comments (from other users)
    this.dataSource.loadDocuments(this.documentResource);
  };

  getLangDir() {
    this.sub$.sink = this.translationService.lanDir$.subscribe(
      (c: Direction) => (this.direction = c)
    );
  }

  ngAfterViewInit(): void {
    // Load documents after view is initialized
    this.dataSource.loadDocuments(this.documentResource);
    this.loading$ = this.dataSource.loading$;

    // Enhanced search with debouncing
    merge(
      fromEvent(this.input.nativeElement, 'keyup'),
      fromEvent(this.metatag.nativeElement, 'keyup')
    ).pipe(
      debounceTime(500),
      distinctUntilChanged(),
      tap(() => {
        this.paginator.pageIndex = 0;
        this.searchDocuments();
      })
    ).subscribe();

    // Created date filter with debouncing (kept for backward compat if used elsewhere)
    this.createdDate.valueChanges.pipe(
      debounceTime(500),
      distinctUntilChanged(),
      tap(() => {
        this.paginator.pageIndex = 0;
        this.searchDocuments();
      })
    ).subscribe();

    // Certificate date range filters with debouncing
    this.certificateFrom.valueChanges.pipe(
      debounceTime(300),
      distinctUntilChanged(),
      tap(() => {
        this.paginator.pageIndex = 0;
        this.searchDocuments();
      })
    ).subscribe();
    this.certificateTo.valueChanges.pipe(
      debounceTime(300),
      distinctUntilChanged(),
      tap(() => {
        this.paginator.pageIndex = 0;
        this.searchDocuments();
      })
    ).subscribe();

    // Enhanced pagination and sorting
    this.sort.sortChange.subscribe(() => (this.paginator.pageIndex = 0));

    merge(this.sort.sortChange, this.paginator.page).pipe(
      tap(() => {
        this.documentResource.skip = this.paginator.pageIndex * this.paginator.pageSize;
        this.documentResource.pageSize = this.paginator.pageSize;
        this.documentResource.orderBy = this.sort.active + ' ' + this.sort.direction;
        this.dataSource.loadDocuments(this.documentResource);
        this.selection.clear();
      })
    ).subscribe();
  }

  /** Whether the number of selected elements matches the total number of rows. */
  isAllSelected() {
    const numSelected = this.selection.selected.length;
    const numRows = this.dataSource.data.length;
    return numSelected === numRows;
  }
  /** Selects all rows if they are not all selected; otherwise clear selection. */
  masterToggle() {
    this.isAllSelected()
      ? this.selection.clear()
      : this.dataSource.data.forEach((row) => this.selection.select(row));
  }

  // Enhanced search method
  searchDocuments(): void {
    this.currentMetaTagValue = this.metatag.nativeElement.value;
    this.documentResource.skip = 0;
    this.documentResource.name = this.input.nativeElement.value;
    this.documentResource.metaTags = this.currentMetaTagValue;

    // Always include current category filter if one is selected
    if (this.categorySelect && this.categorySelect.value) {
      this.documentResource.categoryId = this.categorySelect.value;
    } else {
      this.documentResource.categoryId = '';
    }

    // Certificate date range (derived from version fields)
    this.documentResource.certificateFrom = this.certificateFrom.value
      ? new Date(this.certificateFrom.value).toISOString()
      : '';
    this.documentResource.certificateTo = this.certificateTo.value
      ? new Date(this.certificateTo.value).toISOString()
      : '';

    this.dataSource.loadDocuments(this.documentResource);
    this.selection.clear();
  }

  // Enhanced category change handler
  onCategoryChange(categoryId: string): void {
    this.documentResource.skip = 0;
    this.documentResource.categoryId = categoryId || '';

    // Always include current meta tag filter
    this.documentResource.metaTags = this.currentMetaTagValue;
    // Preserve current department filter
    this.documentResource.departmentId = this.selectedDepartmentIdForFilter || '';

    this.paginator.pageIndex = 0;
    this.dataSource.loadDocuments(this.documentResource);
    this.selection.clear();
  }

  // Enhanced storage change handler
  onStorageChange(location: string): void {
    this.documentResource.skip = 0;
    this.documentResource.location = location;
    this.paginator.pageIndex = 0;
    this.dataSource.loadDocuments(this.documentResource);
    this.selection.clear();
  }

  // Get documents with better error handling
  getDocuments(): void {
    this.isLoadingResults = true;
    this.sub$.sink = this.documentService.getDocuments(this.documentResource).subscribe(
      (result: HttpResponse<DocumentInfo[]> | CommonError) => {
        this.isLoadingResults = false;
        if (result && 'headers' in result && result.headers) {
          // Handle HttpResponse
          try {
            const paginationHeader = result.headers.get('X-Pagination');
            if (paginationHeader) {
              const paginationParam = JSON.parse(paginationHeader) as ResponseHeader;
              this.documentResource.totalCount = paginationParam.totalCount || 0;
              this.documentResource.pageSize = paginationParam.pageSize || 10;
              this.documentResource.skip = paginationParam.skip || 0;
            } else {
              // Fallback if X-Pagination header is missing
              this.documentResource.totalCount = parseInt(result.headers.get('totalCount') || '0');
              this.documentResource.pageSize = parseInt(result.headers.get('pageSize') || '10');
              this.documentResource.skip = parseInt(result.headers.get('skip') || '0');
            }
            this.documents = [...(result.body || [])];
            
            // Update dataSource if it exists
            if (this.dataSource) {
              this.dataSource.loadDocuments(this.documentResource);
            }
          } catch (parseError) {
            console.error('Error parsing pagination header:', parseError);
            this.documentResource.totalCount = 0;
            this.documentResource.pageSize = 10;
            this.documentResource.skip = 0;
            this.documents = [...(result.body || [])];
          }
        } else {
          // Handle CommonError or null response
          if (result && 'error' in result) {
            this.toastrService.error(result.error?.['message'] || 'Error loading documents');
          } else {
            this.toastrService.error('No response received from server');
          }
          this.documentResource.totalCount = 0;
          this.documents = [];
        }
      },
      (error) => {
        this.isLoadingResults = false;
        this.toastrService.error(this.translationService.getValue('ERROR_LOADING_DOCUMENTS'));
        console.error('Error loading documents:', error);
        this.documentResource.totalCount = 0;
        this.documents = [];
      }
    );
  }

  // Get categories with better error handling
  getCategories(): void {
    this.sub$.sink = this.categoryService.getAllCategoriesForDropDown().subscribe(
      (result: Category[]) => {
        this.categories = result;
        this.allCategories = []; // Clear the array before building hierarchy
        this.setDeafLevel();
        // Sort categories by index to ensure proper order
        this.allCategories.sort((a, b) => a.index - b.index);
      },
      (error) => {
        this.toastrService.error(this.translationService.getValue('ERROR_LOADING_CATEGORIES'));
        console.error('Error loading categories:', error);
      }
    );
  }

  getDepartments(): void {
    this.sub$.sink = this.userService.getPublicDepartments().subscribe(
      (result: Department[] | any) => {
        if (Array.isArray(result)) {
          const active = result.filter((dept: Department) => dept.isActive);
          // If user has their own department, disable other departments in the filter
          if (this.currentDepartmentId) {
            this.departments = active.map((d: Department) => ({
              ...d,
              disabled: d.id !== this.currentDepartmentId
            }));
          } else {
            this.departments = active;
          }
        }
      },
      (error) => {
        console.error('Error loading departments:', error);
      }
    );
  }

  setDeafLevel(parent?: Category, parentId?: string) {
    const children = this.categories.filter((c) => c.parentId == parentId);
    if (children.length > 0) {
      children.map((c, index) => {
        c.deafLevel = parent ? parent.deafLevel + 1 : 0;
        c.index =
          (parent ? parent.index : 0) + index * Math.pow(0.1, c.deafLevel);
        this.allCategories.push(c);
        this.setDeafLevel(c, c.id);
      });
    }
    return parent;
  }

  getResourceParameter() {
    this.sub$.sink = this.dataSource.responseHeaderSubject$.subscribe(
      (c: ResponseHeader) => {
        if (c) {
          this.documentResource.pageSize = c.pageSize;
          this.documentResource.skip = c.skip;
          this.documentResource.totalCount = c.totalCount;
        }
      }
    );
  }

  archiveDocument(document: DocumentInfo) {
    this.sub$.sink = this.commonDialogService
      .deleteConformationDialog(
        this.translationService.getValue('ARE_YOU_SURE_YOU_WANT_TO_ARCHIVE'),
        document.name
      )
      .subscribe((isTrue: boolean) => {
        if (isTrue) {
          this.sub$.sink = this.documentService
            .archiveDocument(document.id)
            .subscribe(() => {
              this.addDocumentTrail(
                document.id,
                DocumentOperation.Archived.toString()
              );
              this.toastrService.success(
                this.translationService.getValue(
                  'DOCUMENT_ARCHIVED_SUCCESSFULLY'
                )
              );
              this.dataSource.loadDocuments(this.documentResource);
            });
        }
      });
  }

  deleteDocument(document: DocumentInfo) {
    const dialogRef = this.dialog.open(DocumentDeleteDialogComponent, {
      width: '50vw',
      maxHeight: '70vh',
    });

    dialogRef.afterClosed().subscribe((isTrue: boolean) => {
      if (isTrue) {
        this.sub$.sink = this.documentService
          .deleteDocument(document.id)
          .subscribe(() => {
            this.addDocumentTrail(
              document.id,
              DocumentOperation.Deleted.toString()
            );
            this.toastrService.success(
              this.translationService.getValue('DOCUMENT_DELETED_SUCCESSFULLY')
            );
            this.dataSource.loadDocuments(this.documentResource);
          });
      }
    });
  }

  editDocument(documentInfo: DocumentInfo) {
    const documentCategories: DocumentCategory = {
      document: documentInfo,
      categories: this.categories,
    };
    const dialogRef = this.dialog.open(DocumentEditComponent, {
      width: '600px',
      data: Object.assign({}, documentCategories),
    });

    this.sub$.sink = dialogRef.afterClosed().subscribe((result: string) => {
      if (result === 'loaded') {
        this.dataSource.loadDocuments(this.documentResource);
      }
    });
  }

  addComment(document: Document) {
    const dialogRef = this.dialog.open(DocumentCommentComponent, {
      width: '800px',
      maxHeight: '70vh',
      data: Object.assign({}, document),
    });

    this.sub$.sink = dialogRef.afterClosed().subscribe((result: string) => {
      if (result === 'loaded') {
        this.dataSource.loadDocuments(this.documentResource);
      }
    });
  }

  manageDocumentPermission(documentInfo: DocumentInfo) {
    this.dialog.open(DocumentPermissionListComponent, {
      data: documentInfo,
      width: '80vw',
      height: '80vh',
    });
  }
  onSharedSelectDocument() {
    const dialogRef = this.dialog.open(DocumentPermissionMultipleComponent, {
      data: this.selection.selected,
      width: '80vw',
      height: '80vh',
    });
    this.sub$.sink = dialogRef.afterClosed().subscribe((result: boolean) => {
      this.selection.clear();
    });
  }

  onViewSelectedDocument() {
    const selectedDocuments = this.selection.selected;
    if (selectedDocuments.length === 0) { return; }

    // Preserve current list filters/sort/page via query params
    const query: any = {
      name: this.input?.nativeElement?.value || null,
      metaTags: this.metatag?.nativeElement?.value || null,
      categoryId: this.documentResource?.categoryId || null,
      departmentId: this.selectedDepartmentIdForFilter || null,
      storage: this.documentResource?.location || null,
      createdDate: this.createdDate?.value || null,
      certificateFrom: this.certificateFrom?.value ? new Date(this.certificateFrom.value).toISOString() : null,
      certificateTo: this.certificateTo?.value ? new Date(this.certificateTo.value).toISOString() : null,
      sort: this.sort?.active || null,
      dir: this.sort?.direction || null,
      pageIndex: this.paginator?.pageIndex ?? null,
      pageSize: this.paginator?.pageSize ?? null,
    };
    Object.keys(query).forEach(k => (query[k] === null || query[k] === undefined || query[k] === '') && delete query[k]);

    if (selectedDocuments.length === 1) {
      const id = selectedDocuments[0].id;
      this.router.navigate(['/documents/submissions'], { queryParams: { id, ...query } });
    } else {
      const ids = selectedDocuments.map(d => d.id).join(',');
      this.router.navigate(['/documents/submissions'], { queryParams: { ids, ...query } });
    }
  }


  uploadNewVersion(document: Document) {
    const dialogRef = this.dialog.open(DocumentUploadNewVersionComponent, {
      width: '800px',
      maxHeight: '70vh',
      data: Object.assign({}, document),
    });

    this.sub$.sink = dialogRef.afterClosed().subscribe((result: boolean) => {
      if (result) {
        this.dataSource.loadDocuments(this.documentResource);
      }
    });
  }

  uploadOwnVersion(document: Document) {
    const dialogRef = this.dialog.open(DocumentUploadOwnVersionComponent, {
      width: '800px',
      maxHeight: '70vh',
      data: Object.assign({}, document),
    });

    this.sub$.sink = dialogRef.afterClosed().subscribe((result: boolean) => {
      if (result) {
        this.dataSource.loadDocuments(this.documentResource);
      }
    });
  }

  downloadDocument(documentInfo: DocumentInfo) {
    this.sub$.sink = this.commonService
      .downloadDocument(documentInfo.id, false)
      .subscribe(
        (event) => {
          if (event.type === HttpEventType.Response) {
            this.addDocumentTrail(
              documentInfo.id,
              DocumentOperation.Download.toString()
            );
            this.downloadFile(event, documentInfo);
          }
        },
        () => {
          this.toastrService.error(
            this.translationService.getValue('ERROR_WHILE_DOWNLOADING_DOCUMENT')
          );
        }
      );
  }

  private downloadFile(data: HttpResponse<Blob>, documentInfo: DocumentInfo) {
    const downloadedFile = new Blob([data.body], { type: data.body.type });
    const a = document.createElement('a');
    a.setAttribute('style', 'display:none');
    document.body.appendChild(a);
    a.download = documentInfo.name;
    a.href = URL.createObjectURL(downloadedFile);
    a.target = '_blank';
    a.click();
    document.body.removeChild(a);
  }

  addDocumentTrail(id: string, operation: string) {
    const objDocumentAuditTrail: DocumentAuditTrail = {
      documentId: id,
      operationName: operation,
    };
    this.sub$.sink = this.commonService
      .addDocumentAuditTrail(objDocumentAuditTrail)
      .subscribe();
  }

  sendEmail(documentInfo: DocumentInfo) {
    this.dialog.open(SendEmailComponent, {
      data: documentInfo,
      width: '80vw',
      height: '80vh',
    });
  }

  addReminder(documentInfo: DocumentInfo) {
    this.dialog.open(DocumentReminderComponent, {
      data: documentInfo,
      width: '80vw',
      height: '80vh',
    });
  }

  onDocumentView(document: DocumentInfo) {
    const urls = document.url.split('.');
    const extension = urls[1];
    const documentView: DocumentView = {
      documentId: document.id,
      name: document.name,
      extension: extension,
      isRestricted: document.isAllowDownload,
      isVersion: false,
      isFromPreview: true,
    };
    this.overlay.open(BasePreviewComponent, {
      position: 'center',
      origin: 'global',
      panelClass: ['file-preview-overlay-container', 'white-background'],
      data: documentView,
    });
  }

  onDocumentHover(document: DocumentInfo, event: MouseEvent) {
    if (!this.isHoverEnabled) { return; }
    // Debounce hover enter
    if (this.hoverTimeout) {
      clearTimeout(this.hoverTimeout);
    }
    this.hoverTimeout = setTimeout(() => {
      const x = Math.max(10, Math.min(window.innerWidth - 360, event.clientX + 16));
      const y = Math.max(10, Math.min(window.innerHeight - 260, event.clientY + 16));

      // If same document already previewed, just reposition
      if (this.hoverPreviewRef && this.hoveredDocumentId === document.id) {
        try {
          const el = this.hoverPreviewRef.getPanelEl();
          if (el) {
            el.style.left = `${x}px`;
            el.style.top = `${y}px`;
          }
        } catch {}
        return;
      }

      // Close existing overlay first
      this.closeHover(true);

      // Resolve extension from url for viewer hint
      const parts = (document.url || '').split('.');
      const extension = parts.length > 1 ? parts[parts.length - 1] : '';

      // Open small first-page preview overlay
      this.hoverPreviewRef = this.overlay.open(BasePreviewComponent, {
        origin: 'global',
        position: { left: `${x}px`, top: `${y}px` },
        hasBackdrop: false,
        closeOnBackdropClick: false,
        panelClass: ['file-preview-overlay-container', 'hover-preview', 'white-background'],
        width: '360px',
        height: '240px',
        data: {
          id: document.id,
          isVersion: false,
          isFromPreview: true,
          documentId: document.id,
          name: document.name,
          extension,
          showFirstPageOnly: true
        }
      });

      this.hoveredDocumentId = document.id;

      // Keep overlay open if mouse moves into it
      try {
        const panelEl = this.hoverPreviewRef.getPanelEl();
        if (panelEl) {
          panelEl.addEventListener('mouseenter', this.overlayEnterHandler);
          panelEl.addEventListener('mouseleave', this.overlayLeaveHandler);
        }
      } catch {}
    }, 300);
  }

  onDocumentHoverMove(event: MouseEvent) {
    if (!this.isHoverEnabled) { return; }
    this.mousePosition = { x: event.clientX, y: event.clientY };
    if (!this.hoverPreviewRef) { return; }
    const x = Math.max(10, Math.min(window.innerWidth - 360, event.clientX + 16));
    const y = Math.max(10, Math.min(window.innerHeight - 260, event.clientY + 16));
    try {
      const el = this.hoverPreviewRef.getPanelEl();
      if (el) {
        el.style.left = `${x}px`;
        el.style.top = `${y}px`;
      }
    } catch {}
  }

  onDocumentHoverLeave() {
    if (!this.isHoverEnabled) { return; }
    // Clear pending open
    if (this.hoverTimeout) {
      clearTimeout(this.hoverTimeout);
      this.hoverTimeout = null;
    }

    // Queue close to allow entering overlay
    this.queueHoverClose();
  }

  private queueHoverClose() {
    if (this.hoverCloseTimeout) {
      clearTimeout(this.hoverCloseTimeout);
    }
    this.hoverCloseTimeout = setTimeout(() => this.closeHover(), 200);
  }

  private cancelHoverClose() {
    if (this.hoverCloseTimeout) {
      clearTimeout(this.hoverCloseTimeout);
      this.hoverCloseTimeout = null;
    }
  }

  private closeHover(skipNull = false) {
    if (this.hoverPreviewRef) {
      try {
        const el = this.hoverPreviewRef.getPanelEl();
        if (el) {
          el.removeEventListener('mouseenter', this.overlayEnterHandler);
          el.removeEventListener('mouseleave', this.overlayLeaveHandler);
        }
      } catch {}
      this.hoverPreviewRef.close();
      this.hoverPreviewRef = null;
    }
    if (!skipNull) {
      this.hoveredDocumentId = null;
    }
  }

  getDocumentDescription(document: DocumentInfo): string {
    // Use the document's description if available
    if (document.description && document.description.trim() !== '') {
      return document.description;
    }

    // If no description, fall back to generic description based on name
    return this.getGenericDescription(document);
  }


  private getGenericDescription(document: DocumentInfo): string {
    // Generate descriptions based on document name patterns
    const name = document.name?.toLowerCase() || '';
    
    if (name.includes('prelim') || name.includes('exam') || name.includes('test')) {
      return 'This document contains examination materials and test questions. It includes multiple choice questions covering fundamental concepts and may contain answer keys, grading rubrics, and assessment criteria.';
    }
    
    if (name.includes('degree') || name.includes('certificate') || name.includes('diploma')) {
      return 'Official degree certification document. This certificate validates the completion of academic program requirements and confirms the conferral of the degree. Contains official signatures, seals, and institutional verification.';
    }
    
    if (name.includes('tor') || name.includes('transcript') || name.includes('record')) {
      return 'Complete academic transcript containing detailed record of all courses taken, grades received, and academic standing throughout the program. Includes major subjects, credit hours, GPA calculations, and graduation requirements.';
    }
    
    if (name.includes('research') || name.includes('thesis') || name.includes('dissertation')) {
      return 'Research document containing original academic work, methodology, findings, and conclusions. Includes literature review, data analysis, research methodology, and scholarly contributions to the field of study.';
    }
    
    if (name.includes('proposal') || name.includes('project')) {
      return 'Project proposal or planning document outlining objectives, methodology, timeline, and expected outcomes. Contains detailed specifications, resource requirements, and implementation strategies for academic or professional projects.';
    }
    
    if (name.includes('report') || name.includes('analysis')) {
      return 'Analytical report containing data analysis, findings, and recommendations. Includes charts, graphs, statistical analysis, and comprehensive evaluation of research data or project outcomes.';
    }
    
    if (name.includes('manual') || name.includes('guide') || name.includes('handbook')) {
      return 'Instructional manual or guide providing step-by-step procedures, guidelines, and best practices. Contains detailed instructions, troubleshooting tips, and reference materials for users.';
    }
    
    if (name.includes('policy') || name.includes('procedure') || name.includes('regulation')) {
      return 'Official policy document outlining institutional rules, procedures, and guidelines. Contains regulatory information, compliance requirements, and standard operating procedures for organizational governance.';
    }
    
    // Default description for unknown document types
    return 'Document containing important information and data. This file may include text, images, charts, or other content relevant to academic, administrative, or professional purposes.';
  }

  onVersionHistoryClick(document: DocumentInfo) {
    const dialogRef = this.dialog.open(DocumentVersionHistoryComponent, {
      width: '80vw',
      height: '80vh',
      data: document,
    });

    this.sub$.sink = dialogRef.afterClosed().subscribe((result: boolean) => {
      if (result) {
        this.dataSource.loadDocuments(this.documentResource);
      }
    });
  }

  onDepartmentFilterChange(departmentId: string) {
    // Server-side filter: set departmentId and reload list (pagination-aware)
    this.selectedDepartmentIdForFilter = departmentId || null;
    this.documentResource.departmentId = this.selectedDepartmentIdForFilter || '';
    // Preserve current category and meta-tags filters
    if (this.categorySelect && this.categorySelect.value) {
      this.documentResource.categoryId = this.categorySelect.value;
    }
    this.documentResource.metaTags = this.currentMetaTagValue;
    this.documentResource.skip = 0;
    if (this.paginator) this.paginator.pageIndex = 0;
    this.dataSource.setClientFilter(undefined);
    this.dataSource.loadDocuments(this.documentResource);
  }
}