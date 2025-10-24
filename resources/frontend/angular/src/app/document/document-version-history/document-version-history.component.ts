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
import { MatDialog } from '@angular/material/dialog';
import { DocumentCommentComponent } from '../document-comment/document-comment.component';

@Component({
  selector: 'app-document-version-history',
  templateUrl: './document-version-history.component.html',
  styleUrls: ['./document-version-history.component.scss'],
})
export class DocumentVersionHistoryComponent extends BaseComponent implements OnInit {
  documentVersions: DocumentVersion[] = [];
  constructor(
    @Inject(MAT_DIALOG_DATA) public data: DocumentInfo,
    private overlay: OverlayPanel,
    public dialogRef: MatDialogRef<DocumentVersionHistoryComponent>,
    private toastrService: ToastrService,
    private documentService: DocumentService,
    private commonService: CommonService,
    private translationService: TranslationService,
    private commandDialogService: CommonDialogService,
    private dialog: MatDialog
  ) {
    super();
  }

  ngOnInit(): void {
    this.loadDocumentVersions(true);
    // Listen for live uploads and refresh
    this.sub$.sink = this.commonService.versionUploaded$.subscribe((docId) => {
      if (docId === this.data.id) {
        this.loadDocumentVersions(true);
      }
    });
  }

  closeDialog() {
    this.dialogRef.close();
  }

  private loadDocumentVersions(force: boolean = false): void {
    console.log('Loading document versions for document ID:', this.data.id);
    this.sub$.sink = this.commonService.getDocumentVersions(this.data.id, force).subscribe(
      (versions: DocumentVersion[]) => {
        console.log('Received document versions:', versions);
        // Show only submissions (exclude the current/original version)
        this.documentVersions = (versions || []).filter(v => !v.isCurrentVersion);
      },
      (error) => {
        console.error('Error loading document versions:', error);
        this.toastrService.error('Failed to load document versions');
      }
    );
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
      data: { id: this.data.id, versionId: version.id },
      width: '600px',
      maxHeight: '80vh'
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
    const urls = this.data.name.split('.');
    const extension = version.url.split('.');
    const a = document.createElement('a');
    a.setAttribute('style', 'display:none;');
    document.body.appendChild(a);
    a.download = `${urls[0]}.${extension[1]}`;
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
