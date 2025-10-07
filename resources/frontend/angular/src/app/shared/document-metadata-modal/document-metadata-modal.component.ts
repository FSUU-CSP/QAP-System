import { Component, Input, OnChanges, SimpleChanges, OnInit, Inject, Optional } from '@angular/core';
import { DocumentView } from '@core/domain-classes/document-view';
import { DocumentVersion } from '@core/domain-classes/documentVersion';
import { CommonService } from '@core/services/common.service';
import { DocumentDownloadService } from '@core/services/document-download.service';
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

  documentVersions: DocumentVersion[] = [];
  allDocumentVersions: { document: DocumentView; versions: DocumentVersion[] }[] = [];
  groupedDocumentVersions: { user: string; documents: DocumentVersion[] }[] = [];
  isLoading = false;
  hoveredVersion: DocumentVersion | null = null;
  previewUrl: SafeResourceUrl | null = null;
  isPreviewLoading = false;
  private hoverTimeout: any;

  constructor(
    private commonService: CommonService,
    private documentDownloadService: DocumentDownloadService,
    private sanitizer: DomSanitizer,
    private toastrService: ToastrService,
    private translationService: TranslationService,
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
  }

  loadDocumentVersions() {
    if (!this.document?.documentId) return;

    this.isLoading = true;
    this.sub$.sink = this.commonService.getDocumentVersions(this.document.documentId).subscribe(
      (versions: DocumentVersion[]) => {
        this.isLoading = false;
        console.log('All document versions received:', versions);
        // Filter out the parent/current version, keep only submitted versions
        this.documentVersions = versions.filter(v => !v.isCurrentVersion);
        console.log('Filtered document versions (submissions only):', this.documentVersions);
        this.groupDocumentsByUser();
        console.log('Grouped versions:', this.groupedDocumentVersions);
      },
      (error) => {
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

    // Load versions for all documents in bulk mode
    const versionPromises = this.documents.map(document => {
      return this.commonService.getDocumentVersions(document.documentId).toPromise()
        .then((versions: DocumentVersion[]) => {
          const submittedVersions = versions.filter(v => !v.isCurrentVersion);
          return { document, versions: submittedVersions };
        })
        .catch(error => {
          console.error(`Error loading versions for document ${document.name}:`, error);
          return { document, versions: [] };
        });
    });

    Promise.all(versionPromises).then(results => {
      this.isLoading = false;
      this.allDocumentVersions = results.filter(result => result.versions.length > 0);
      this.groupBulkDocumentsByUser();
      console.log('Bulk document versions loaded:', this.allDocumentVersions);
      console.log('Grouped bulk versions:', this.groupedDocumentVersions);
    });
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
