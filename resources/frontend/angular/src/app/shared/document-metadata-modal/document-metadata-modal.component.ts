import { Component, Input, OnChanges, SimpleChanges } from '@angular/core';
import { DocumentView } from '@core/domain-classes/document-view';
import { DocumentVersion } from '@core/domain-classes/documentVersion';
import { CommonService } from '@core/services/common.service';
import { BaseComponent } from 'src/app/base.component';
import { DomSanitizer, SafeResourceUrl } from '@angular/platform-browser';
import { HttpEventType } from '@angular/common/http';

@Component({
  selector: 'app-document-metadata-modal',
  templateUrl: './document-metadata-modal.component.html',
  styleUrls: ['./document-metadata-modal.component.scss']
})
export class DocumentMetadataModalComponent extends BaseComponent implements OnChanges {
  @Input() document: DocumentView;
  documentVersions: DocumentVersion[] = [];
  isLoading = false;
  hoveredVersion: DocumentVersion | null = null;
  previewUrl: SafeResourceUrl | null = null;
  isPreviewLoading = false;
  private hoverTimeout: any;

  constructor(
    private commonService: CommonService,
    private sanitizer: DomSanitizer
  ) {
    super();
  }

  ngOnChanges(changes: SimpleChanges): void {
    if (changes['document'] && this.document) {
      this.loadDocumentVersions();
    }
  }

  loadDocumentVersions() {
    if (!this.document?.documentId) return;
    
    this.isLoading = true;
    this.sub$.sink = this.commonService.getDocumentVersions(this.document.documentId).subscribe(
      (versions: DocumentVersion[]) => {
        this.isLoading = false;
        // Filter out the parent/current version, keep only submitted versions
        this.documentVersions = versions.filter(v => !v.isCurrentVersion);
        console.log('Document versions loaded:', this.documentVersions);
      },
      (error) => {
        this.isLoading = false;
        console.error('Error loading document versions:', error);
      }
    );
  }

  getDisplayName(version: DocumentVersion): string {
    return version?.originalName || this.document?.name || '';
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
      this.loadPreview(version);
      console.log('Hovered version:', this.hoveredVersion);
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
    
    this.sub$.sink = this.commonService
      .downloadDocument(version.id, true) // Use version ID for version download
      .subscribe(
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
