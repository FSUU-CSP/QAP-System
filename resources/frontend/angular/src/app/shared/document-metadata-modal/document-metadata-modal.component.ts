import { Component, Input, OnChanges, SimpleChanges, OnInit, Inject, Optional, HostBinding } from '@angular/core';
import { DocumentView } from '@core/domain-classes/document-view';
import { DocumentVersion } from '@core/domain-classes/documentVersion';
import { CommonService } from '@core/services/common.service';
import { DocumentDownloadService } from '@core/services/document-download.service';
import { OverlayPanel } from '@shared/overlay-panel/overlay-panel.service';
import { BasePreviewComponent } from '@shared/base-preview/base-preview.component';
import { BaseComponent } from 'src/app/base.component';
import { DomSanitizer, SafeResourceUrl } from '@angular/platform-browser';
import { HttpEventType } from '@angular/common/http';
import { ToastrService } from 'ngx-toastr';
import { TranslationService } from '@core/services/translation.service';
import { MAT_DIALOG_DATA } from '@angular/material/dialog';

@Component({
  selector: 'app-document-metadata-modal',
  templateUrl: './document-metadata-modal.component.html',
  styleUrls: ['./document-metadata-modal.component.scss']
})
export class DocumentMetadataModalComponent extends BaseComponent implements OnChanges, OnInit {
  @Input() document: DocumentView;
  @Input() documents?: DocumentView[]; // For bulk preview mode
  @Input() isBulkMode = false; // Flag to indicate bulk mode
  @Input() hideHeader = false; // Hide internal header when page provides its own
  @Input() allowedCreatorUserIds?: string[] | null; // Optional filter for creator user IDs

  // When used as embedded section (e.g., Document Submissions bulk view), reduce min-height
  @HostBinding('class.embedded') get embedded() { return this.hideHeader === true; }

  documentVersions: DocumentVersion[] = [];
  allDocumentVersions: { document: DocumentView; versions: DocumentVersion[] }[] = [];
  groupedDocumentVersions: { user: string; documents: DocumentVersion[] }[] = [];
  isLoading = false;
  // Determine layout (Seminars default, TOR, Creative)
  get isTorCategory(): boolean {
    // Bulk mode: all selected documents must be TOR
    if (this.isBulkMode && Array.isArray(this.documents) && this.documents.length > 0) {
      return this.documents.every((d: any) => (d?.categoryName || d?.category?.name || '').toLowerCase().includes('tor'));
    }
    const name = (this.document as any)?.categoryName || (this.document as any)?.category?.name || '';
    return typeof name === 'string' && name.toLowerCase().includes('tor');
  }
  get isCreativeCategory(): boolean {
    // Bulk mode: all selected documents must be Creative Efforts
    if (this.isBulkMode && Array.isArray(this.documents) && this.documents.length > 0) {
      return this.documents.every((d: any) => (d?.categoryName || d?.category?.name || '').toLowerCase().includes('creative'));
    }
    const name = (this.document as any)?.categoryName || (this.document as any)?.category?.name || '';
    return typeof name === 'string' && name.toLowerCase().includes('creative');
  }
  hoveredVersion: DocumentVersion | null = null;
  previewUrl: SafeResourceUrl | null = null;
  isPreviewLoading = false;
  private hoverTimeout: any;
  private singleLoadToken = 0;
  private bulkLoadToken = 0;

  constructor(
    private commonService: CommonService,
    private documentDownloadService: DocumentDownloadService,
    private sanitizer: DomSanitizer,
    private toastrService: ToastrService,
    private translationService: TranslationService,
    private overlay: OverlayPanel,
    @Optional() @Inject(MAT_DIALOG_DATA) private dialogData?: any
  ) {
    super();
  }

  ngOnInit(): void {
    // Handle initialization for both dialog and overlay usage
    if (this.dialogData && !this.document) {
      // Dialog usage - initialize from injected data
      this.document = this.dialogData.document;
      this.documents = this.dialogData.documents;
      this.isBulkMode = this.dialogData.isBulkMode || false;

      if (this.document && !this.isBulkMode) {
        this.loadDocumentVersions();
      } else if (this.documents && this.isBulkMode) {
        this.loadBulkDocumentVersions();
      }
    }
    // For overlay usage, initialization happens through @Input properties and ngOnChanges
  }

  ngOnChanges(changes: SimpleChanges): void {
    // Handle both single document and bulk mode
    if (changes['document'] && this.document && !this.isBulkMode) {
      this.loadDocumentVersions();
    }
    if (changes['documents'] && this.documents && this.isBulkMode) {
      this.loadBulkDocumentVersions();
    }

    // Re-apply filtering if allowedCreatorUserIds changes
    if (changes['allowedCreatorUserIds']) {
      if (this.isBulkMode && (this.documents && this.documents.length)) {
        this.loadBulkDocumentVersions();
      } else if (!this.isBulkMode && this.document) {
        this.loadDocumentVersions();
      }
    }

    // Also check if we have data from dialog injection and should initialize
    if (!changes['document'] && !changes['documents'] && this.dialogData && !this.document) {
      // Initialize from dialog data if @Input document is not set
      this.document = this.dialogData.document;
      this.documents = this.dialogData.documents;
      this.isBulkMode = this.dialogData.isBulkMode || false;
      if (this.document && !this.isBulkMode) {
        this.loadDocumentVersions();
      } else if (this.documents && this.isBulkMode) {
        this.loadBulkDocumentVersions();
      }
    }
    // Live refresh when a new version is uploaded elsewhere
    this.sub$.sink = this.commonService.versionUploaded$.subscribe((docId) => {
      if (!docId) return;
      if (!this.isBulkMode && this.document && this.document.documentId === docId) {
        this.loadDocumentVersions();
      }
      if (this.isBulkMode && this.documents && this.documents.some(d => d.documentId === docId)) {
        this.loadBulkDocumentVersions();
      }
    });
  }

  loadDocumentVersions() {
    if (!this.document?.documentId) return;

    this.isLoading = true;
    const token = ++this.singleLoadToken;
    this.sub$.sink = this.commonService.getDocumentVersions(this.document.documentId, true).subscribe(
      (versions: DocumentVersion[]) => {
        if (token !== this.singleLoadToken) return; // stale load
        this.isLoading = false;
        console.log('All document versions received:', versions);
        // Filter out the parent/current version; optionally filter by allowed creator IDs
        let submitted = versions.filter(v => !v.isCurrentVersion);
        if (this.allowedCreatorUserIds && this.allowedCreatorUserIds.length > 0) {
          const allowed = new Set(this.allowedCreatorUserIds);
          submitted = submitted.filter(v => !!v.createdBy && allowed.has(v.createdBy as string));
        }
        this.documentVersions = submitted;
        console.log('Filtered document versions (submissions only):', this.documentVersions);
        this.groupDocumentsByUser();
        console.log('Grouped versions:', this.groupedDocumentVersions);
      },
      (error) => {
        if (token !== this.singleLoadToken) return; // stale load
        this.isLoading = false;
        console.error('Error loading document versions:', error);
        this.toastrService.error('Failed to load document submissions');
      }
    );
  }

  loadBulkDocumentVersions() {
    if (!this.documents || this.documents.length === 0) return;

    this.isLoading = true;
    this.allDocumentVersions = [];
    const token = ++this.bulkLoadToken;

    // Limit concurrency to reduce rate-limiting on the API
    const loadWithLimit = async (concurrency = 3) => {
      const docs = [...this.documents!];
      const results: { document: DocumentView; versions: DocumentVersion[] }[] = [];
      let index = 0;

      const worker = async () => {
        while (true) {
          const currentIndex = index++;
          const document = docs[currentIndex];
          if (!document) break;
          try {
            const versions = await this.commonService.getDocumentVersions(document.documentId, true).toPromise();
            let submittedVersions = (versions || []).filter(v => !v.isCurrentVersion);
            if (this.allowedCreatorUserIds && this.allowedCreatorUserIds.length > 0) {
              const allowed = new Set(this.allowedCreatorUserIds);
              submittedVersions = submittedVersions.filter(v => !!v.createdBy && allowed.has(v.createdBy as string));
            }
            results.push({ document, versions: submittedVersions });
          } catch (error) {
            console.error(`Error loading versions for document ${document.name}:`, error);
            results.push({ document, versions: [] });
          }
        }
      };

      const workers = Array.from({ length: Math.min(concurrency, docs.length) }, () => worker());
      await Promise.all(workers);
      return results;
    };

    loadWithLimit(3).then(results => {
      if (token !== this.bulkLoadToken) return; // stale load
      this.isLoading = false;
      this.allDocumentVersions = results.filter(result => result.versions.length > 0);
      this.groupBulkDocumentsByUser();
      console.log('Bulk document versions loaded:', this.allDocumentVersions);
      console.log('Grouped bulk versions:', this.groupedDocumentVersions);
    });
  }

  // ===== Overlay-based preview behavior (match View Profile) =====
  private hoverOverlayRef: any = null;
  private hoverTimer: any = null;
  private hoverCloseTimer: any = null;
  private hoveredVersionId: string | null = null;
  private overlayEnterHandler = () => this.cancelHoverClose();
  private overlayLeaveHandler = () => this.queueHoverClose();

  onVersionClick(version: DocumentVersion, $event?: MouseEvent) {
    if ($event) { $event.preventDefault(); }
    if (!version?.id) { return; }
    // Close hover overlay if open
    if (this.hoverOverlayRef) {
      try { this.hoverOverlayRef.close(); } catch {}
      this.hoverOverlayRef = null;
    }
    this.overlay.open(BasePreviewComponent, {
      position: 'center',
      origin: 'global',
      data: {
        id: version.id,
        isVersion: true,
        isFromPreview: true,
        documentId: version.id,
        name: this.getDisplayName(version) || 'Preview',
        extension: 'pdf'
      },
      panelClass: ['file-preview-overlay-container', 'white-background']
    });
  }

  onVersionMouseEnter(version: DocumentVersion, $event: MouseEvent) {
    if (!version?.id) { return; }
    clearTimeout(this.hoverTimer);
    this.hoverTimer = setTimeout(() => {
      // If the same version is already open, just reposition
      if (this.hoverOverlayRef && this.hoveredVersionId === version.id) {
        this.onVersionMouseMove(version, $event);
        return;
      }

      // Compute constrained position near cursor
      const x = Math.max(10, Math.min(window.innerWidth - 360, $event.clientX + 16));
      const y = Math.max(10, Math.min(window.innerHeight - 260, $event.clientY + 16));

      // Close existing hover overlay first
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

      // Keep hover stable when cursor moves into the overlay
      try {
        const panelEl = this.hoverOverlayRef.getPanelEl();
        if (panelEl) {
          panelEl.addEventListener('mouseenter', this.overlayEnterHandler);
          panelEl.addEventListener('mouseleave', this.overlayLeaveHandler);
        }
      } catch { /* ignore */ }
    }, 250);
  }

  onVersionMouseMove(version: DocumentVersion, $event: MouseEvent) {
    if (!this.hoverOverlayRef) { return; }
    const x = Math.max(10, Math.min(window.innerWidth - 360, $event.clientX + 16));
    const y = Math.max(10, Math.min(window.innerHeight - 260, $event.clientY + 16));
    try {
      const el = this.hoverOverlayRef.getPanelEl();
      if (el) {
        el.style.left = `${x}px`;
        el.style.top = `${y}px`;
      }
    } catch { /* ignore */ }
  }

  onVersionMouseLeave() {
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
      } catch { /* ignore */ }
      try { this.hoverOverlayRef.close(); } catch {}
      this.hoverOverlayRef = null;
    }
    this.hoveredVersionId = null;
  }

  groupDocumentsByUser() {
    const grouped = this.documentVersions.reduce((groups, version) => {
      const user = version.createdByUser || 'Unknown User';
      if (!groups[user]) {
        groups[user] = [];
      }
      groups[user].push(version);
      return groups;
    }, {} as { [key: string]: DocumentVersion[] });

    this.groupedDocumentVersions = Object.keys(grouped)
      .sort()
      .map(user => ({
        user,
        documents: grouped[user].sort((a, b) =>
          new Date(b.modifiedDate || 0).getTime() - new Date(a.modifiedDate || 0).getTime()
        )
      }));
  }

  groupBulkDocumentsByUser() {
    // Flatten all versions from all documents
    const allVersions = this.allDocumentVersions.flatMap(item => item.versions);

    const grouped = allVersions.reduce((groups, version) => {
      const user = version.createdByUser || 'Unknown User';
      if (!groups[user]) {
        groups[user] = [];
      }
      groups[user].push(version);
      return groups;
    }, {} as { [key: string]: DocumentVersion[] });

    this.groupedDocumentVersions = Object.keys(grouped)
      .sort()
      .map(user => ({
        user,
        documents: grouped[user].sort((a, b) =>
          new Date(b.modifiedDate || 0).getTime() - new Date(a.modifiedDate || 0).getTime()
        )
      }));
  }

  get modalTitle(): string {
    if (this.isBulkMode) {
      const documentCount = this.documents?.length || 0;
      return `${documentCount} Document${documentCount > 1 ? 's' : ''} Submissions`;
    }
    return `${this.document?.name || 'Document'}'s Submissions`;
  }

  getDisplayName(version: DocumentVersion): string {
    if (this.isBulkMode) {
      // In bulk mode, try to find the document name from allDocumentVersions
      const documentItem = this.allDocumentVersions.find(item =>
        item.versions.some(v => v.id === version.id)
      );
      return version?.originalName || documentItem?.document?.name || '';
    }
    return version?.originalName || this.document?.name || '';
  }

  getDocumentNameForVersion(version: DocumentVersion): string {
    if (!this.isBulkMode) return '';

    const documentItem = this.allDocumentVersions.find(item =>
      item.versions.some(v => v.id === version.id)
    );

    return documentItem?.document?.name || '';
  }

  getFormattedDate(dateValue: any): string {
    if (!dateValue) return '-';
    const date = new Date(dateValue);
    return date.toLocaleDateString();
  }

  onVersionHover(version: DocumentVersion) {
    if (version) {
      // Clear any existing timeout
      if (this.hoverTimeout) {
        clearTimeout(this.hoverTimeout);
      }
      
      this.hoveredVersion = version;
      // Add a small delay to prevent rapid hover events
      this.hoverTimeout = setTimeout(() => {
        this.loadPreview(version);
        console.log('Hovered version:', this.hoveredVersion);
      }, 200);
    }
  }

  onVersionLeave() {
    // Add a small delay to prevent flickering
    this.hoverTimeout = setTimeout(() => {
      this.hoveredVersion = null;
      this.previewUrl = null;
      this.isPreviewLoading = false;
      console.log('Hovered version cleared. Preview URL cleared.');
    }, 100);
  }

  loadPreview(version: DocumentVersion) {
    if (!version?.id) return;
    
    console.log('Loading preview for version:', version);
    console.log('Version ID:', version.id);
    console.log('Version URL:', version.url);
    
    this.isPreviewLoading = true;
    this.previewUrl = null;
    
    const downloadObservable = this.documentDownloadService
      .downloadDocument(version.id, true, true); // Use cached version
    
    if (!downloadObservable) {
      console.error('Download service returned undefined observable');
      this.isPreviewLoading = false;
      this.toastrService.error('Failed to initialize download request');
      return;
    }
    
    this.sub$.sink = downloadObservable.subscribe(
      (data) => {
        console.log('Download response:', data);
        if (data.type === HttpEventType.Response) {
          console.log('Response body type:', data.body.type);
          console.log('Response body size:', data.body.size);
          const fileBlob = new Blob([data.body], { type: data.body.type });
          this.previewUrl = this.sanitizer.bypassSecurityTrustResourceUrl(
            URL.createObjectURL(fileBlob)
          );
          console.log('Preview URL created:', this.previewUrl);
          this.isPreviewLoading = false;
        }
      },
      (error) => {
        console.error('Error loading preview:', error);
        this.isPreviewLoading = false;
        
        // Show user-friendly error message for rate limiting
        if (error.status === 429) {
          this.toastrService.warning(
            this.translationService.getValue('TOO_MANY_REQUESTS_PLEASE_WAIT') || 
            'Too many requests. Please wait a moment before trying again.'
          );
        } else {
          this.toastrService.error(
            this.translationService.getValue('ERROR_LOADING_PREVIEW') || 
            'Error loading preview. Please try again.'
          );
        }
      }
    );
  }

  getPreviewUrl(version: DocumentVersion): string {
    return this.previewUrl ? this.previewUrl.toString() : '';
  }

  isImageFile(version: DocumentVersion): boolean {
    if (!version?.url) return false;
    const extension = version.url.split('.').pop()?.toLowerCase();
    return ['jpg', 'jpeg', 'png', 'gif', 'bmp', 'webp'].includes(extension || '');
  }

  isPdfFile(version: DocumentVersion): boolean {
    if (!version?.url) return false;
    const extension = version.url.split('.').pop()?.toLowerCase();
    return extension === 'pdf';
  }

  downloadDocument(version: DocumentVersion) {
    // Implement download functionality if needed
    console.log('Downloading:', version?.originalName);
  }
}
