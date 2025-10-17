import { Direction } from '@angular/cdk/bidi';
import { HttpEventType, HttpResponse } from '@angular/common/http';
import { Component, Inject, OnInit } from '@angular/core';
import { DocumentAuditTrail } from '@core/domain-classes/document-audit-trail';
import { DocumentOperation } from '@core/domain-classes/document-operation';
import { DocumentView } from '@core/domain-classes/document-view';
import { ClonerService } from '@core/services/clone.service';
import { CommonService } from '@core/services/common.service';
import { TranslationService } from '@core/services/translation.service';
import { environment } from '@environments/environment';
import { OVERLAY_PANEL_DATA } from '@shared/overlay-panel/overlay-panel-data';
import { OverlayPanelRef } from '@shared/overlay-panel/overlay-panel-ref';
import { OverlayPanel } from '@shared/overlay-panel/overlay-panel.service';
import { ToastrService } from 'ngx-toastr';
import { BaseComponent } from 'src/app/base.component';

interface BulkPreviewData {
  documents?: DocumentView[];
  isBulkMode?: boolean;
  [key: string]: any;
}

@Component({
  selector: 'app-base-preview',
  templateUrl: './base-preview.component.html',
  styleUrls: ['./base-preview.component.scss'],
})
export class BasePreviewComponent extends BaseComponent implements OnInit {
  type = '';
  currentDoc: DocumentView;
  isLoading = false;
  isDownloadFlag = false;
  direction: Direction;
  showFirstPageOnly = false;

  // Bulk mode properties
  isBulkMode = false;
  bulkDocuments: DocumentView[] = [];
  currentBulkIndex = 0;

  constructor(
    public overlay: OverlayPanel,
    private commonService: CommonService,
    @Inject(OVERLAY_PANEL_DATA) public data: DocumentView | BulkPreviewData,
    private clonerService: ClonerService,
    private overlayRef: OverlayPanelRef,
    private toastrService: ToastrService,
    private translationService: TranslationService
  ) {
    super();
  }

  ngOnInit(): void {
    // Handle both single document and bulk data
    if (this.isBulkData(this.data)) {
      this.initializeBulkMode(this.data);
    } else {
      this.onDocumentView(this.data as DocumentView);
    }
    this.getLangDir();
  }

  getLangDir() {
    this.sub$.sink = this.translationService.lanDir$.subscribe(
      (c: Direction) => {
        this.direction = c;
      }
    );
  }

  private isBulkData(data: DocumentView | BulkPreviewData): data is BulkPreviewData {
    return !!(data as BulkPreviewData).documents && !!(data as BulkPreviewData).isBulkMode;
  }

  private initializeBulkMode(data: BulkPreviewData) {
    this.isBulkMode = true;
    this.bulkDocuments = data.documents || [];
    if (this.bulkDocuments.length > 0) {
      this.currentDoc = this.bulkDocuments[0];
      this.onDocumentView(this.currentDoc);
    }
  }

  // Navigation methods for bulk mode
  nextDocument() {
    if (this.isBulkMode && this.currentBulkIndex < this.bulkDocuments.length - 1) {
      this.currentBulkIndex++;
      this.currentDoc = this.bulkDocuments[this.currentBulkIndex];
      this.onDocumentView(this.currentDoc);
    }
  }

  previousDocument() {
    if (this.isBulkMode && this.currentBulkIndex > 0) {
      this.currentBulkIndex--;
      this.currentDoc = this.bulkDocuments[this.currentBulkIndex];
      this.onDocumentView(this.currentDoc);
    }
  }

  get currentDocumentIndex(): number {
    return this.currentBulkIndex + 1;
  }

  get totalDocuments(): number {
    return this.bulkDocuments.length;
  }

  closeToolbar() {
    this.overlayRef.close();
  }

  onDocumentView(document: DocumentView) {
    this.currentDoc = this.clonerService.deepClone<DocumentView>(document);
    this.showFirstPageOnly = (document as any).showFirstPageOnly || false;
    
    // Handle metadata type specifically
    if (document.extension === 'metadata') {
      this.type = 'metadata';
    } else {
      const allowExtesions = environment.allowExtesions;
      const allowTypeExtenstion = allowExtesions.find((c) =>
        c.extentions.find(
          (ext) => ext.toLowerCase() === document.extension.toLowerCase()
        )
      );
      this.type = allowTypeExtenstion ? allowTypeExtenstion.type : '';
    }
    // For hover previews (first page only), skip permission lookup and audit trail
    if (!this.showFirstPageOnly) {
      this.getIsDownloadFlag(document);
      this.addDocumentTrail(
        document.isVersion ? document.id : document.documentId,
        DocumentOperation.Read.toString()
      );
    }
  }

  addDocumentTrail(documentId: string, operation: string) {
    const objDocumentAuditTrail: DocumentAuditTrail = {
      documentId: documentId,
      operationName: operation,
    };

    this.sub$.sink = this.commonService
      .addDocumentAuditTrail(objDocumentAuditTrail)
      // Swallow audit trail errors to avoid disrupting preview UX
      .subscribe(
        () => {},
        () => {}
      );
  }

  getIsDownloadFlag(document: DocumentView) {
    this.sub$.sink = this.commonService
      .isDownloadFlag(
        document.documentId,
        this.data.isFromPreview
      )
      .subscribe((c) => {
        this.isDownloadFlag = c;
      });
  }

  downloadDocument(documentView: DocumentView) {
    this.sub$.sink = this.commonService
      // For preview downloads: use the correct identifier based on isVersion
      .downloadDocument(documentView.isVersion ? documentView.id : this.currentDoc.documentId, documentView.isVersion, false)
      .subscribe(
        (event) => {
          if (event.type === HttpEventType.Response) {
            this.addDocumentTrail(
              // Always log against the parent document to satisfy FK
              this.currentDoc.documentId,
              DocumentOperation.Download.toString()
            );
            this.downloadFile(event, documentView);
          }
        },
        (error) => {
          console.error('Download error:', error);
          
          // Show user-friendly error message for rate limiting
          if (error.status === 429) {
            this.toastrService.warning(
              this.translationService.getValue('TOO_MANY_REQUESTS_PLEASE_WAIT') || 
              'Too many requests. Please wait a moment before trying again.'
            );
          } else {
            this.toastrService.error(
              this.translationService.getValue('ERROR_WHILE_DOWNLOADING_DOCUMENT') ||
              'Error while downloading document'
            );
          }
        }
      );
  }

  private downloadFile(data: HttpResponse<Blob>, documentView: DocumentView) {
    const downloadedFile = new Blob([data.body], { type: data.body.type });
    const urls = documentView.name.split('.');
    const a = document.createElement('a');
    a.setAttribute('style', 'display:none;');
    document.body.appendChild(a);
    a.download = `${urls[0]}.${documentView.extension}`;
    a.href = URL.createObjectURL(downloadedFile);
    a.target = '_blank';
    a.click();
    document.body.removeChild(a);
  }
}
