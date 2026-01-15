import { HttpEventType, HttpResponse } from '@angular/common/http';
import { Component, Inject, OnInit } from '@angular/core';
import { MAT_DIALOG_DATA, MatDialogRef } from '@angular/material/dialog';
import { CommonDialogService } from '@core/common-dialog/common-dialog.service';
import { DocumentAuditTrail } from '@core/domain-classes/document-audit-trail';
import { DocumentInfo } from '@core/domain-classes/document-info';
import { DocumentOperation } from '@core/domain-classes/document-operation';
import { DocumentView } from '@core/domain-classes/document-view';
import { DocumentVersion } from '@core/domain-classes/documentVersion';
import { CommonService } from '@core/services/common.service';
import { TranslationService } from '@core/services/translation.service';
import { BasePreviewComponent } from '@shared/base-preview/base-preview.component';
import { OverlayPanel } from '@shared/overlay-panel/overlay-panel.service';
import { ToastrService } from 'ngx-toastr';
import { BaseComponent } from 'src/app/base.component';
import { DocumentService } from '../document.service';
import { CategoryService } from '@core/services/category.service';
import { SecurityService } from '@core/security/security.service';
import { MatDialog } from '@angular/material/dialog';
import { DocumentCommentComponent } from '../document-comment/document-comment.component';
import { DocumentVersionEditComponent } from '../document-version-edit/document-version-edit.component';
import { PageEvent } from '@angular/material/paginator';

@Component({
  selector: 'app-document-version-history',
  templateUrl: './document-version-history.component.html',
  styleUrls: ['./document-version-history.component.scss'],
})
export class DocumentVersionHistoryComponent extends BaseComponent implements OnInit {
  documentVersions: DocumentVersion[] = [];
  currentUserId: string | null = null;
  // Simple client-side pagination
  pageSize = 10;
  pageIndex = 0;
  get pagedVersions(): DocumentVersion[] {
    const start = this.pageIndex * this.pageSize;
    return (this.documentVersions || []).slice(start, start + this.pageSize);
  }
  // Cached document metatags (key -> value) for categories stored as metadata
  private metaMap: { [key: string]: string } = {};
  // Dynamic category fields
  dynamicLabels: string[] = [];
  dynamicKeys: string[] = [];
  // Determine table layout based on category
  get isTorCategory(): boolean {
    const name = (this.data as any)?.categoryName || (this.data as any)?.category?.name || '';
    return typeof name === 'string' && name.toLowerCase().includes('tor');
  }
  get isCreativeCategory(): boolean {
    const name = (this.data as any)?.categoryName || (this.data as any)?.category?.name || '';
    return typeof name === 'string' && name.toLowerCase().includes('creative');
  }
  get isProfessionalCategory(): boolean {
    const name = (this.data as any)?.categoryName || (this.data as any)?.category?.name || '';
    return typeof name === 'string' && name.toLowerCase().includes('professional experience');
  }
  get isOtherCredentialsCategory(): boolean {
    const name = (this.data as any)?.categoryName || (this.data as any)?.category?.name || '';
    const n = typeof name === 'string' ? name.toLowerCase() : '';
    return n.includes('other credentials') || n.includes('other qualifications');
  }
  get isOnCampusCategory(): boolean {
    const name = (this.data as any)?.categoryName || (this.data as any)?.category?.name || '';
    return typeof name === 'string' && name.toLowerCase().includes('on campus');
  }
  get isOffCampusCategory(): boolean {
    const name = (this.data as any)?.categoryName || (this.data as any)?.category?.name || '';
    return typeof name === 'string' && name.toLowerCase().includes('off campus');
  }
  get isResearchCategory(): boolean {
    const name = (this.data as any)?.categoryName || (this.data as any)?.category?.name || '';
    return typeof name === 'string' && name.toLowerCase().includes('research');
  }

  // Helper to safely read dynamic fields on version without template type errors
  getVersionProp(version: DocumentVersion, prop: string): any {
    try {
      return (version as any)?.[prop];
    } catch {
      return undefined;
    }
  }
  // Hover preview state
  private hoverOverlayRef: any = null;
  private hoverTimer: any = null;
  private hoveredVersionId: string | null = null;
  private hoverCloseTimer: any = null;
  private overlayEnterHandler = () => this.cancelHoverClose();
  private overlayLeaveHandler = () => this.queueHoverClose();
  // Disable hover previews on touch devices; allow only on true hover-capable pointers
  isHoverEnabled = false;
  constructor(
    @Inject(MAT_DIALOG_DATA) public data: DocumentInfo,
    private overlay: OverlayPanel,
    public dialogRef: MatDialogRef<DocumentVersionHistoryComponent>,
    private toastrService: ToastrService,
    private documentService: DocumentService,
    private commonService: CommonService,
    private translationService: TranslationService,
    private commandDialogService: CommonDialogService,
    private dialog: MatDialog,
    private securityService: SecurityService,
    private categoryService: CategoryService
  ) {
    super();
    try {
      this.currentUserId = this.securityService.getUserDetail()?.user?.id || null;
    } catch { this.currentUserId = null; }
  }

  ngOnInit(): void {
    // Detect hover capability (avoid emulated hover on touch)
    this.isHoverEnabled = this.detectHoverCapability();
    // Load dynamic field definitions immediately
    this.initDynamicFields();
    if (this.data && (this.data as any).documentId && !(this.data as any).id) {
      // Normalize incoming data that might use documentId
      try { (this.data as any).id = (this.data as any).documentId; } catch {}
    }
    if (this.data?.id) {
      // Ensure title has a name even if the caller didn't pass it
      if (!(this.data as any)?.name) {
        this.documentService.getDocument(this.data.id as string).subscribe((doc: any) => {
          try { (this.data as any).name = doc?.name || (this.data as any).name; } catch {}
        });
      }
    this.loadDocumentVersions(true);
    this.loadDocumentMetadata();
    } else {
      try { this.toastrService.error('Document id is missing.'); } catch {}
      return;
    }
    // Listen for live uploads and refresh
    this.sub$.sink = this.commonService.versionUploaded$.subscribe((docId) => {
      if (docId === this.data.id) {
        this.loadDocumentVersions(true);
        this.loadDocumentMetadata();
        this.initDynamicFields();
      }
    });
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

  private slugify(label: string): string {
    return (label || '').toLowerCase().replace(/[^a-z0-9]+/g, '_').replace(/^_|_$/g, '');
  }

  private applyFallbackFieldsByCategoryName(name: string) {
    const n = (name || '').toLowerCase();
    // Clear first; we'll always show Original Name as first column separately
    const labels: string[] = [];
    const keys: string[] = [];
    if (!n) {
      this.dynamicLabels = labels;
      this.dynamicKeys = keys;  
      return;
    }
    // Seminar and trainings (default)
    if (
      !n.includes('tor') &&
      !n.includes('creative') &&
      !n.includes('other credential') &&
      !n.includes('other qualification') &&
      !n.includes('professional') &&
      !n.includes('on campus') &&
      !n.includes('off campus') &&
      !n.includes('research')
    ) {
      labels.push('Title of Seminar/Training/Workshop', 'Host/Organizer', 'Date/s', 'Venue');
      keys.push('#originalName', '#hostOrganizer', '#eventDates', '#venue');
      this.dynamicLabels = labels;
      this.dynamicKeys = keys;
      return;
    }
    if (n.includes('creative')) {
      labels.push('Title', 'Designation/Role', 'Inclusive Dates', 'Venue');
      keys.push('#originalName', '#creDesignation', '#creInclusiveDates', '#creVenue');
    } else if (n.includes('professional')) {
      labels.push('Institution', 'Date/s', 'Years');
      keys.push('#peInstitution', '#peDates', '#peYears');
    } else if (n.includes('other credentials') || n.includes('other qualifications')) {
      labels.push('School Attended', 'Year/Date');
      keys.push('#ocSchoolAttended', '#ocYearDate');
    } else if (n.includes('on campus')) {
      labels.push('Role', 'Inclusive Dates');
      keys.push('#ciOnRole', '#ciOnInclusiveDates');
    } else if (n.includes('off campus')) {
      labels.push('Agency/Organization', 'Nature of Activity', 'Inclusive Dates');
      keys.push('#ciOffAgencyOrganization', '#ciOffNatureOfActivity', '#ciOffInclusiveDates');
    } else if (n.includes('research')) {
      labels.push('Conference/Organizer', 'Venue/Date');
      keys.push('#resConferenceOrganizer', '#resVenueDate');
    } else if (n.includes('tor')) {
      labels.push('Degree', 'School Attended', 'Year Graduated');
      keys.push('#torDegree', '#torSchoolAttended', '#torYearGraduated');
    }
    this.dynamicLabels = labels;
    this.dynamicKeys = keys;
  }

  private initDynamicFields() {
    const categoryId = (this.data as any)?.categoryId || (this.data as any)?.categoryID || (this.data as any)?.category_id;
    if (categoryId) {
      this.categoryService.getCategoryFields(categoryId).subscribe((fields: any[]) => {
        const defs = (fields || []).map((f: any) => ({ label: f?.label || '', key: f?.field_key || f?.key || this.slugify(f?.label || '') }));
        this.dynamicLabels = defs.map(d => d.label);
        this.dynamicKeys = defs.map(d => d.key);
      }, () => {
        // Fallback by category name if API returns nothing
        const cname = ((this.data as any)?.categoryName || (this.data as any)?.category?.name || '').trim();
        this.applyFallbackFieldsByCategoryName(cname);
      });
      return;
    }
    // Fallback: fetch document to read categoryId
    if (!this.data?.id) { this.dynamicLabels = []; this.dynamicKeys = []; return; }
    this.documentService.getDocument(this.data.id as string).subscribe((doc: any) => {
      const cid = doc?.categoryId || doc?.categoryID || doc?.category_id;
      if (cid) {
        this.categoryService.getCategoryFields(cid).subscribe((fields: any[]) => {
          const defs = (fields || []).map((f: any) => ({ label: f?.label || '', key: f?.field_key || f?.key || this.slugify(f?.label || '') }));
          this.dynamicLabels = defs.map(d => d.label);
          this.dynamicKeys = defs.map(d => d.key);
        }, () => {
          const cname = ((doc?.categoryName || doc?.category?.name || (this.data as any)?.categoryName || (this.data as any)?.category?.name) || '').trim();
          this.applyFallbackFieldsByCategoryName(cname);
        });
      } else {
        // Last resort: lookup by category name
        const cname = ((this.data as any)?.categoryName || (this.data as any)?.category?.name || '').trim();
        if (!cname) { this.dynamicLabels = []; this.dynamicKeys = []; return; }
        this.categoryService.getAllCategoriesForDropDown().subscribe((cats: any[]) => {
          const match = (cats || []).find((c: any) => ((c?.name || '') + '').toLowerCase() === cname.toLowerCase());
          const id = match?.id;
          if (!id) { this.applyFallbackFieldsByCategoryName(cname); return; }
          this.categoryService.getCategoryFields(id).subscribe((fields: any[]) => {
            const defs = (fields || []).map((f: any) => ({ label: f?.label || '', key: f?.field_key || f?.key || this.slugify(f?.label || '') }));
            this.dynamicLabels = defs.map(d => d.label);
            this.dynamicKeys = defs.map(d => d.key);
          }, () => { this.applyFallbackFieldsByCategoryName(cname); });
        });
      }
    }, () => {
      const cname = ((this.data as any)?.categoryName || (this.data as any)?.category?.name || '').trim();
      this.applyFallbackFieldsByCategoryName(cname);
    });
  }

  getDynamicValue(version: DocumentVersion, index: number): string {
    if (index === 0) { return (version as any)?.originalName || '-'; }
    try {
      const key = this.dynamicKeys[index] || '';
      // If key starts with '#', read from version property directly
      if (key.startsWith('#')) {
        const prop = key.substring(1);
        const val = (version as any)?.[prop];
        return (val && ('' + val).trim()) ? String(val) : '-';
      }
      const raw = (version as any)?.extraData;
      const obj = typeof raw === 'string' ? JSON.parse(raw || '{}') : (raw || {});
      const val = obj ? obj[key] : undefined;
      return (val !== undefined && val !== null && ('' + val).trim()) ? String(val) : '-';
    } catch { return '-'; }
  }

  closeDialog() {
    this.dialogRef.close();
  }

  private loadDocumentVersions(force: boolean = false): void {
    if (!this.data?.id) { return; }
    console.log('Loading document versions for document ID:', this.data.id);
    this.sub$.sink = this.commonService.getDocumentVersions(this.data.id, force).subscribe(
      (versions: DocumentVersion[]) => {
        console.log('Received document versions:', versions);
        // Show only submissions (exclude the current/original version)
        this.documentVersions = (versions || []).filter(v => !v.isCurrentVersion);
        // Reset pagination when data changes
        this.pageIndex = 0;
        // If invoked from a notification with a specific version, open its comment dialog
        try {
          const targetVersionId = (this.data as any)?.openCommentForVersionId;
          if (targetVersionId) {
            const v = this.documentVersions.find(x => (x as any)?.id === targetVersionId);
            if (v) {
              setTimeout(() => this.addComment(v), 100);
              // Prevent repeated auto-open on subsequent refreshes
              try { (this.data as any).openCommentForVersionId = null; } catch {}
            }
          }
          // Fallback: open comment for the most recent submission if requested
          const openFirst = (this.data as any)?.openCommentOnFirst === true;
          if (!targetVersionId && openFirst && this.documentVersions.length > 0) {
            setTimeout(() => this.addComment(this.documentVersions[0]), 100);
            try { (this.data as any).openCommentOnFirst = false; } catch {}
          }
        } catch {}
      },
      (error) => {
        console.error('Error loading document versions:', error);
        this.toastrService.error('Failed to load document versions');
      }
    );
  }

  // Load document metatags for categories that use metadata (e.g., Professional, On/Off Campus, Other Credentials)
  private loadDocumentMetadata(): void {
    try {
      if (!this.data?.id) { return; }
      this.sub$.sink = this.documentService
        .getdocumentMetadataById(this.data.id)
        .subscribe((res: any) => {
          const next: { [key: string]: string } = {};
          const items = Array.isArray(res) ? res : (res?.data || res?.result || []);
          (items || []).forEach((item: any) => {
            const raw: string = item?.metatag || item;
            if (typeof raw === 'string') {
              const idx = raw.indexOf(':');
              if (idx > 0) {
                const key = raw.substring(0, idx).trim();
                const val = raw.substring(idx + 1).trim();
                if (key) next[key] = val;
              }
            }
          });
          this.metaMap = next;
        }, () => {});
    } catch {}
  }

  // Pagination handler
  onPage(e: PageEvent) {
    this.pageIndex = e.pageIndex;
    this.pageSize = e.pageSize;
  }

  getMeta(key: string): string {
    const val = this.metaMap ? this.metaMap[key] : undefined;
    return (val !== undefined && val !== null && String(val).trim() !== '') ? String(val) : '-';
  }

  onVersionMouseEnter(version: DocumentVersion, $event: MouseEvent) {
    if (!this.isHoverEnabled) { return; }
    if (!version?.id) { return; }
    clearTimeout(this.hoverTimer);
    this.hoverTimer = setTimeout(() => {
      if (this.hoverOverlayRef && this.hoveredVersionId === version.id) {
        this.onVersionMouseMove(version, $event);
        return;
      }

      const x = Math.max(10, Math.min(window.innerWidth - 360, $event.clientX + 16));
      const y = Math.max(10, Math.min(window.innerHeight - 260, $event.clientY + 16));

      if (this.hoverOverlayRef) {
        try { this.hoverOverlayRef.close(); } catch {}
        this.hoverOverlayRef = null;
      }

      this.hoverOverlayRef = this.overlay.open(BasePreviewComponent, {
        origin: 'global',
        position: { left: `${x}px`, top: `${y}px` },
        hasBackdrop: false,
        closeOnBackdropClick: false,
        panelClass: ['file-preview-overlay-container', 'hover-preview', 'white-background'],
        width: '360px',
        height: '240px',
        data: {
          id: version.id,
          isVersion: true,
          isFromPreview: true,
          documentId: version.id,
          name: this.getDisplayName(version) || 'Preview',
          extension: 'pdf',
          showFirstPageOnly: true
        }
      });
      this.hoveredVersionId = version.id;

      try {
        const panelEl = this.hoverOverlayRef.getPanelEl();
        if (panelEl) {
          panelEl.addEventListener('mouseenter', this.overlayEnterHandler);
          panelEl.addEventListener('mouseleave', this.overlayLeaveHandler);
        }
      } catch {}
    }, 250);
  }

  onVersionMouseMove(version: DocumentVersion, $event: MouseEvent) {
    if (!this.isHoverEnabled) { return; }
    if (!this.hoverOverlayRef) { return; }
    const x = Math.max(10, Math.min(window.innerWidth - 360, $event.clientX + 16));
    const y = Math.max(10, Math.min(window.innerHeight - 260, $event.clientY + 16));
    try {
      const el = this.hoverOverlayRef.getPanelEl();
      if (el) {
        el.style.left = `${x}px`;
        el.style.top = `${y}px`;
      }
    } catch {}
  }

  onVersionMouseLeave() {
    if (!this.isHoverEnabled) { return; }
    this.queueHoverClose();
  }

  private queueHoverClose() {
    clearTimeout(this.hoverTimer);
    clearTimeout(this.hoverCloseTimer);
    this.hoverCloseTimer = setTimeout(() => this.closeHover(), 200);
  }

  private cancelHoverClose() {
    clearTimeout(this.hoverCloseTimer);
  }

  private closeHover() {
    clearTimeout(this.hoverTimer);
    this.hoverTimer = null;
    clearTimeout(this.hoverCloseTimer);
    this.hoverCloseTimer = null;
    if (this.hoverOverlayRef) {
      try {
        const panelEl = this.hoverOverlayRef.getPanelEl();
        if (panelEl) {
          panelEl.removeEventListener('mouseenter', this.overlayEnterHandler);
          panelEl.removeEventListener('mouseleave', this.overlayLeaveHandler);
        }
      } catch {}
      this.hoverOverlayRef.close();
      this.hoverOverlayRef = null;
    }
    this.hoveredVersionId = null;
  }

  onDocumentView(document: DocumentInfo) {
    const urls = document.url.split('.');
    const extension = urls[1];
    const documentView: DocumentView = {
      documentId: document.id,
      name: this.data.name,
      extension: extension,
      isRestricted: document.isAllowDownload,
      isVersion: true,
      id: this.data.id,
      isFromPreview: false,
    };
    this.overlay.open(BasePreviewComponent, {
      position: 'center',
      origin: 'global',
      panelClass: ['file-preview-overlay-container', 'white-background'],
      data: documentView,
    });
  }

  restoreDocumentVersion(version: DocumentVersion) {
    // deprecated: replaced by addComment action
  }

  addComment(version: DocumentVersion) {
    this.dialog.open(DocumentCommentComponent, {
      data: { id: this.data.id, versionId: version.id, name: this.getDisplayName(version) },
      width: '600px',
      maxHeight: '80vh'
    });
    // Persist per-version read state immediately for this version only
    if (version?.id) {
      this.commonService.markNotificationsReadByVersion(this.data.id, version.id as string).subscribe(() => {
        // Optimistically clear just this row's unread count
        (version as any).unreadCount = 0;
        // Also notify outer list to decrement its unread count badge
        try {
          window.dispatchEvent(new CustomEvent('doc-decrement-unread', { detail: { documentId: this.data.id, decrement: 1 } }));
        } catch {}
      });
    }
  }

  archiveDocument() {
    this.commandDialogService
      .deleteConformationDialog(
        this.translationService.getValue('ARE_YOU_SURE_YOU_WANT_TO_ARCHIVE') || 'Are you sure you want to archive this document?'
      )
      .subscribe((confirm: boolean) => {
        if (!confirm) return;
        this.sub$.sink = this.documentService.archiveDocument(this.data.id as string).subscribe(() => {
          this.toastrService.success('Document archived');
          this.dialogRef.close(true);
        });
      });
  }

  archiveVersion(version: DocumentVersion) {
    this.commandDialogService
      .deleteConformationDialog(
        this.translationService.getValue('ARE_YOU_SURE_YOU_WANT_TO_ARCHIVE') || 'Are you sure you want to archive this submission?'
      )
      .subscribe((confirm: boolean) => {
        if (!confirm || !version?.id) return;
        this.sub$.sink = this.documentService.archiveVersion(version.id as string).subscribe(
          () => {
            this.toastrService.success('Submission archived');
            // Reload versions to reflect change
            this.loadDocumentVersions(true);
          }
        );
      });
  }

  hasUnreadForVersion(version: DocumentVersion): boolean {
    return ((version as any)?.unreadCount || 0) > 0;
  }

  canEditVersion(version: DocumentVersion): boolean {
    try {
      if (this.currentUserId && version?.createdBy && this.currentUserId === (version.createdBy as any)) {
        return true;
      }
    } catch {}
    try {
      return this.securityService.hasClaim(['DOCUMENT_SUBMISSIONS_VIEW_ALL', 'ALL_DOCUMENTS_EDIT_DOCUMENT']);
    } catch { return false; }
  }

  editVersion(version: DocumentVersion) {
    if (!version?.id) { return; }
    const dlg = this.dialog.open(DocumentVersionEditComponent, {
      width: '640px',
      maxHeight: '85vh',
      data: {
        version,
        documentId: this.data.id,
        dynamicLabels: this.dynamicLabels,
        dynamicKeys: this.dynamicKeys
      }
    });
    this.sub$.sink = dlg.afterClosed().subscribe((updated: any) => {
      if (!updated) { return; }
      if (updated.uploadedNew === true) {
        this.loadDocumentVersions(true);
        return;
      }
      if (updated.extraData) {
        try { (version as any).extraData = updated.extraData; } catch {}
      }
      if (typeof updated.originalName === 'string') {
        try { (version as any).originalName = updated.originalName; } catch {}
      }
    });
  }

  downloadDocument(version: DocumentVersion) {
    this.sub$.sink = this.commonService
      .downloadDocument(version.id, true)
      .subscribe(
        (event) => {
          if (event.type === HttpEventType.Response) {
            this.addDocumentTrail(
              this.data.id,
              DocumentOperation.Download.toString()
            );
            this.downloadFile(event, version);
          }
        },
        () => {
          this.toastrService.error(
            this.translationService.getValue('ERROR_WHILE_DOWNLOADING_DOCUMENT')
          );
        }
      );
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

  private downloadFile(data: HttpResponse<Blob>, version: DocumentVersion) {
    const downloadedFile = new Blob([data.body], { type: data.body.type });
    // Prefer server-provided filename when available
    const contentDisposition = data.headers?.get('Content-Disposition') || '';
    const cdMatch = /filename\*=UTF-8''([^;]+)|filename=\"?([^\";]+)\"?/i.exec(contentDisposition || '');
    let resolvedName = '';
    if (cdMatch) {
      resolvedName = decodeURIComponent(cdMatch[1] || cdMatch[2] || '').trim();
    }
    // Fallback to version's own original name (what the user uploaded)
    if (!resolvedName) {
      const candidate = (version as any)?.originalName || '';
      if (typeof candidate === 'string' && candidate.trim() !== '') {
        resolvedName = candidate.trim();
      }
    }
    // If still not resolved, build from parent document name + version extension
    if (!resolvedName) {
      const parentBase = (this.data?.name || 'document').split('.').slice(0, -1).join('.') || (this.data?.name || 'document');
      const ext = ((version?.url || '').split('.').pop() || 'pdf').split('?')[0];
      resolvedName = ext ? `${parentBase}.${ext}` : parentBase;
    }
    // Ensure we have an extension if originalName lacked one
    if (resolvedName && resolvedName.indexOf('.') === -1) {
      const ext = ((version?.url || '').split('.').pop() || '').split('?')[0];
      if (ext) {
        resolvedName = `${resolvedName}.${ext}`;
      }
    }
    const a = document.createElement('a');
    a.setAttribute('style', 'display:none;');
    document.body.appendChild(a);
    a.download = resolvedName;
    a.href = URL.createObjectURL(downloadedFile);
    a.target = '_blank';
    a.click();
    document.body.removeChild(a);
  }

  getDisplayName(version: DocumentVersion): string {
    // Prefer stored original name; fallback to base document name
    if (version && (version as any).originalName) {
      return (version as any).originalName;
    }
    const base = (this.data?.name || '').split('.').slice(0, -1).join('.') || this.data?.name || '';
    const ext = version?.url?.split('.').pop() || '';
    return ext ? `${base}.${ext}` : base;
  }
}
