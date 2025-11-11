import { HttpEventType, HttpResponse } from '@angular/common/http';
import {
  AfterViewInit,
  Component,
  ElementRef,
  OnInit,
  ViewChild,
} from '@angular/core';
import { MatSort } from '@angular/material/sort';
import { Category } from '@core/domain-classes/category';
import { ResponseHeader } from '@core/domain-classes/document-header';
import { DocumentInfo } from '@core/domain-classes/document-info';
import { DocumentResource } from '@core/domain-classes/document-resource';
import { CategoryService } from '@core/services/category.service';
import { OverlayPanel } from '@shared/overlay-panel/overlay-panel.service';
import { fromEvent, merge, Observable } from 'rxjs';
import { debounceTime, distinctUntilChanged, tap } from 'rxjs/operators';
import { BaseComponent } from 'src/app/base.component';
import { DocumentLibraryService } from '../document-library.service';
import { DocumentLibraryDataSource } from './document-library-datasource';
import { SelectionModel } from '@angular/cdk/collections';
import { BasePreviewComponent } from '@shared/base-preview/base-preview.component';
import { DocumentView } from '@core/domain-classes/document-view';
import { DocumentReminderComponent } from '../document-reminder/document-reminder.component';
import { AddDocumentComponent } from '../add-document/add-document.component';
import { ReminderListComponent } from '../reminder-list/reminder-list.component';
import { DocumentCommentComponent } from 'src/app/document/document-comment/document-comment.component';
import { ClonerService } from '@core/services/clone.service';
import { DocumentVersion } from '@core/domain-classes/documentVersion';
import { DocumentVersionHistoryComponent } from 'src/app/document/document-version-history/document-version-history.component';
import { DocumentService } from 'src/app/document/document.service';
import { DocumentAuditTrail } from '@core/domain-classes/document-audit-trail';
import { DocumentOperation } from '@core/domain-classes/document-operation';
import { TranslationService } from '@core/services/translation.service';
import { CommonService } from '@core/services/common.service';
import { ToastrService } from 'ngx-toastr';
import { MatDialog } from '@angular/material/dialog';
import { MatPaginator } from '@angular/material/paginator';
import { DocumentEditComponent } from 'src/app/document/document-edit/document-edit.component';
import { DocumentCategory } from '@core/domain-classes/document-category';
import { DocumentPermissionListComponent } from 'src/app/document/document-permission/document-permission-list/document-permission-list.component';
import { DocumentUploadNewVersionComponent } from 'src/app/document/document-upload-new-version/document-upload-new-version.component';
import { DocumentUploadOwnVersionComponent } from 'src/app/document/document-upload-own-version/document-upload-own-version.component';
import { SendEmailComponent } from 'src/app/document/send-email/send-email.component';
import { CommonDialogService } from '@core/common-dialog/common-dialog.service';
import { Direction } from '@angular/cdk/bidi';
import { DocumentDeleteDialogComponent } from 'src/app/document-delete-dialog/document-delete-dialog.component';

@Component({
  selector: 'app-document-library-list',
  templateUrl: './document-library-list.component.html',
  styleUrls: ['./document-library-list.component.scss'],
})
export class DocumentLibraryListComponent
  extends BaseComponent
  implements OnInit, AfterViewInit
{
  dataSource: DocumentLibraryDataSource;
  documents: DocumentInfo[] = [];
  displayedColumns: string[] = [
    'action',
    'name',
    'categoryName',
    'documentsSubmitted',
    'location',
    'createdDate',
    'expiredDate',
    'createdBy',
  ];
  isLoadingResults = true;
  documentResource: DocumentResource;
  currentMetaTagValue = '';
  categories: Category[] = [];
  allCategories: Category[] = [];
  loading$: Observable<boolean>;
  @ViewChild(MatPaginator) paginator: MatPaginator;
  @ViewChild(MatSort) sort: MatSort;
  @ViewChild('input') input: ElementRef;
  @ViewChild('metatag') metatag: ElementRef;
  @ViewChild('categorySelect') categorySelect: any;
  selection = new SelectionModel<DocumentInfo>(true, []);
  direction: Direction;
  
  // Hover preview properties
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
    private documentLibraryService: DocumentLibraryService,
    private categoryService: CategoryService,
    public overlay: OverlayPanel,
    public clonerService: ClonerService,
    private documentService: DocumentService,
    private translationService: TranslationService,
    private commonService: CommonService,
    private toastrService: ToastrService,
    private dialog: MatDialog,
    private commonDialogService: CommonDialogService
  ) {
    super();
    this.documentResource = new DocumentResource();
    this.documentResource.pageSize = 10;
    this.documentResource.orderBy = 'createdDate desc';
  }

  ngOnInit(): void {
    // Detect hover capability (avoid emulated hover on touch)
    this.isHoverEnabled = this.detectHoverCapability();
    this.dataSource = new DocumentLibraryDataSource(
      this.documentLibraryService
    );
    this.dataSource.loadDocuments(this.documentResource);
    this.getCategories();
    this.getResourceParameter();
    this.getLangDir();

    // Listen for unread-clear events from comment dialog and refresh row badges
    window.addEventListener('doc-unread-cleared', this.onUnreadCleared as any);
    // Live refresh when notifications update (other users comment)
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

  private onUnreadCleared = (e: any) => {
    const docId = e?.detail?.documentId;
    if (!docId) { return; }
    const row = this.dataSource?.data?.find(d => d.id === docId);
    if (row) { (row as any).unreadComments = 0; }
  };

  private onNotifRefresh = () => {
    this.dataSource.loadDocuments(this.documentResource);
  };

  getLangDir() {
    this.sub$.sink = this.translationService.lanDir$.subscribe(
      (c: Direction) => (this.direction = c)
    );
  }

  ngAfterViewInit() {
    this.sub$.sink = this.sort.sortChange.subscribe(
      () => (this.paginator.pageIndex = 0)
    );

    this.sub$.sink = merge(this.sort.sortChange, this.paginator.page)
      .pipe(
        tap(() => {
          this.documentResource.skip =
            this.paginator.pageIndex * this.paginator.pageSize;
          this.documentResource.pageSize = this.paginator.pageSize;
          this.documentResource.orderBy =
            this.sort.active + ' ' + this.sort.direction;
          this.dataSource.loadDocuments(this.documentResource);
        })
      )
      .subscribe();

    this.sub$.sink = fromEvent(this.input.nativeElement, 'keyup')
      .pipe(
        debounceTime(1000),
        distinctUntilChanged(),
        tap(() => {
          this.paginator.pageIndex = 0;
          this.documentResource.skip = 0;
          this.documentResource.name = this.input.nativeElement.value;
          this.dataSource.loadDocuments(this.documentResource);
        })
      )
      .subscribe();

    this.sub$.sink = fromEvent(this.metatag.nativeElement, 'keyup')
      .pipe(
        debounceTime(1000),
        distinctUntilChanged(),
        tap(() => {
          this.currentMetaTagValue = this.metatag.nativeElement.value;
          this.paginator.pageIndex = 0;
          this.documentResource.skip = 0;
          this.documentResource.metaTags = this.currentMetaTagValue;
          // Always include current category filter if one is selected
          if (this.categorySelect && this.categorySelect.value) {
            this.documentResource.categoryId = this.categorySelect.value;
          } else {
            this.documentResource.categoryId = '';
          }
          this.dataSource.loadDocuments(this.documentResource);
        })
      )
      .subscribe();
  }

  onCategoryChange(filtervalue: string) {
    this.documentResource.skip = 0;
    this.paginator.pageIndex = 0;
    this.documentResource.categoryId = filtervalue || '';

    // Always include current meta tag filter
    this.documentResource.metaTags = this.currentMetaTagValue;
    this.dataSource.loadDocuments(this.documentResource);
  }

  onStorageChange(filtervalue: string) {
    if (filtervalue) {
      this.documentResource.location = filtervalue;
    } else {
      this.documentResource.location = '';
    }
    this.documentResource.skip = 0;
    this.paginator.pageIndex = 0;
    this.dataSource.loadDocuments(this.documentResource);
  }

  getCategories(): void {
    this.categoryService.getAllCategoriesForDropDown().subscribe((c) => {
      this.categories = c;
      this.allCategories = []; // Clear the array before building hierarchy
      this.setDeafLevel();
      // Sort categories by index to ensure proper order
      this.allCategories.sort((a, b) => a.index - b.index);
    });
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

  getDocuments(): void {
    this.isLoadingResults = true;
    this.sub$.sink = this.documentLibraryService
      .getDocuments(this.documentResource)
      .subscribe(
        (resp: HttpResponse<DocumentInfo[]>) => {
          const paginationParam = JSON.parse(
            resp.headers.get('X-Pagination')
          ) as ResponseHeader;
          this.documentResource.pageSize = paginationParam.pageSize;
          this.documentResource.skip = paginationParam.skip;
          this.documents = [...resp.body];
          this.isLoadingResults = false;
        },
        () => (this.isLoadingResults = false)
      );
  }

  getExpiryDate(
    maxRolePermissionEndDate: Date,
    maxUserPermissionEndDate: Date
  ) {
    if (maxRolePermissionEndDate && maxUserPermissionEndDate) {
      return maxRolePermissionEndDate > maxUserPermissionEndDate
        ? maxRolePermissionEndDate
        : maxUserPermissionEndDate;
    } else if (maxRolePermissionEndDate) {
      return maxRolePermissionEndDate;
    } else if (maxUserPermissionEndDate) {
      return maxUserPermissionEndDate;
    } else {
      return null;
    }
  }

  addReminder(documentInfo: DocumentInfo) {
    this.dialog.open(DocumentReminderComponent, {
      data: documentInfo,
      width: '80vw',
      height: '80vh',
    });
  }

  onReminderList() {
    this.dialog.open(ReminderListComponent, {
      data: null,
      width: '80vw',
      maxHeight: '80vh',
    });
  }

  onAddDocument() {
    const dialogRef = this.dialog.open(AddDocumentComponent, {
      data: null,
      width: '80vw',
      maxHeight: '80vh',
    });

    this.sub$.sink = dialogRef.afterClosed().subscribe((result: boolean) => {
      if (result) {
        this.dataSource.loadDocuments(this.documentResource);
      }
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
      isFromPreview: false,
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
    if (this.hoverTimeout) {
      clearTimeout(this.hoverTimeout);
    }
    this.hoverTimeout = setTimeout(() => {
      const x = Math.max(10, Math.min(window.innerWidth - 360, event.clientX + 16));
      const y = Math.max(10, Math.min(window.innerHeight - 260, event.clientY + 16));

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

      this.closeHover(true);

      const parts = (document.url || '').split('.');
      const extension = parts.length > 1 ? parts[parts.length - 1] : '';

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

      try {
        const el = this.hoverPreviewRef.getPanelEl();
        if (el) {
          el.addEventListener('mouseenter', this.overlayEnterHandler);
          el.addEventListener('mouseleave', this.overlayLeaveHandler);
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
    if (this.hoverTimeout) {
      clearTimeout(this.hoverTimeout);
      this.hoverTimeout = null;
    }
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

  manageDocumentPermission(documentInfo: DocumentInfo) {
    this.dialog.open(DocumentPermissionListComponent, {
      data: documentInfo,
      width: '80vw',
      height: '80vh',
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

  uploadNewVersion(document: DocumentInfo) {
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

  uploadOwnVersion(document: DocumentInfo) {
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

  addComment(document: DocumentInfo) {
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

  sendEmail(documentInfo: DocumentInfo) {
    this.dialog.open(SendEmailComponent, {
      data: documentInfo,
      width: '80vw',
      height: '80vh',
    });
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

  addDocumentTrail(id: string, operation: string) {
    const objDocumentAuditTrail: DocumentAuditTrail = {
      documentId: id,
      operationName: operation,
    };
    this.sub$.sink = this.commonService
      .addDocumentAuditTrail(objDocumentAuditTrail)
      .subscribe();
  }
}